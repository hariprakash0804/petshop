import { OrderStatus, Prisma, ReviewStatus } from '@prisma/client';
import {
  PermissionKey,
  createReviewSchema,
  updateReviewSchema,
} from '@petshop/shared';
import { prisma } from '../../database/prisma';
import { AppError } from '../../common/errors';
import { AuthUser, requirePermission } from '../../common/rbac';
import { sanitizePlainText } from '../../utils/sanitize';

export class ReviewService {
  private async recalculateProductRatingTx(tx: Prisma.TransactionClient, productId: string) {
    const approved = await tx.review.findMany({
      where: {
        productId,
        status: ReviewStatus.APPROVED,
        isHidden: false,
      },
      select: { rating: true },
    });

    const count = approved.length;
    const avg =
      count === 0
        ? 0
        : Number(
            (approved.reduce((sum, r) => sum + r.rating, 0) / count).toFixed(2),
          );

    await tx.product.update({
      where: { id: productId },
      data: { ratingAvg: avg, reviewCount: count },
    });
  }

  async listProductReviews(
    productId: string,
    args: { rating?: number; sort?: 'NEWEST' | 'HIGHEST' | 'LOWEST' },
  ) {
    const where: Prisma.ReviewWhereInput = {
      productId,
      status: ReviewStatus.APPROVED,
      isHidden: false,
      ...(args.rating ? { rating: args.rating } : {}),
    };

    const orderBy: Prisma.ReviewOrderByWithRelationInput =
      args.sort === 'HIGHEST'
        ? { rating: 'desc' }
        : args.sort === 'LOWEST'
          ? { rating: 'asc' }
          : { createdAt: 'desc' };

    const [items, allApproved] = await Promise.all([
      prisma.review.findMany({
        where,
        include: { user: { select: { firstName: true, lastName: true } } },
        orderBy,
      }),
      prisma.review.findMany({
        where: { productId, status: ReviewStatus.APPROVED, isHidden: false },
        select: { rating: true, isVerifiedPurchase: true },
      }),
    ]);

    const dist = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
    let verifiedCount = 0;
    let sum = 0;

    for (const r of allApproved) {
      if (r.rating >= 1 && r.rating <= 5) {
        dist[r.rating as 1 | 2 | 3 | 4 | 5] += 1;
      }
      if (r.isVerifiedPurchase) verifiedCount += 1;
      sum += r.rating;
    }

    const totalCount = allApproved.length;

    return {
      items: items.map((r) => ({
        ...r,
        authorName: `${r.user.firstName} ${r.user.lastName}`,
        imageUrls: Array.isArray(r.imageUrls) ? (r.imageUrls as string[]) : [],
        createdAt: r.createdAt.toISOString(),
      })),
      summary: {
        averageRating: totalCount === 0 ? 0 : Number((sum / totalCount).toFixed(2)),
        totalCount,
        verifiedCount,
        fiveStar: dist[5],
        fourStar: dist[4],
        threeStar: dist[3],
        twoStar: dist[2],
        oneStar: dist[1],
      },
    };
  }

  async getMyReviews(userId: string) {
    const rows = await prisma.review.findMany({
      where: { userId },
      include: { product: { select: { name: true, slug: true } } },
      orderBy: { createdAt: 'desc' },
    });
    return rows.map((r) => ({
      ...r,
      productName: r.product.name,
      productSlug: r.product.slug,
      imageUrls: Array.isArray(r.imageUrls) ? (r.imageUrls as string[]) : [],
      createdAt: r.createdAt.toISOString(),
    }));
  }

  async createReview(userId: string, input: unknown) {
    const parsed = createReviewSchema.safeParse(input);
    if (!parsed.success) {
      throw new AppError('Invalid review input', 'BAD_USER_INPUT', {
        fields: parsed.error.flatten().fieldErrors,
      });
    }

    const data = parsed.data;
    const product = await prisma.product.findFirst({
      where: { id: data.productId, deletedAt: null },
    });
    if (!product) {
      throw new AppError('Product not found', 'NOT_FOUND');
    }

    const existing = await prisma.review.findUnique({
      where: { productId_userId: { productId: data.productId, userId } },
    });
    if (existing) {
      throw new AppError('You have already reviewed this product', 'CONFLICT');
    }

    // Verified purchase check: user must have a DELIVERED order containing a variant of this product
    const deliveredOrderCount = await prisma.orderItem.count({
      where: {
        variant: { productId: data.productId },
        order: { userId, status: OrderStatus.DELIVERED },
      },
    });
    const isVerifiedPurchase = deliveredOrderCount > 0;

    return prisma.$transaction(async (tx) => {
      const created = await tx.review.create({
        data: {
          productId: data.productId,
          userId,
          rating: data.rating,
          title: data.title ? sanitizePlainText(data.title) : null,
          comment: sanitizePlainText(data.comment),
          imageUrls: (data.imageUrls ?? []) as Prisma.InputJsonValue,
          isVerifiedPurchase,
          status: isVerifiedPurchase ? ReviewStatus.APPROVED : ReviewStatus.PENDING,
        },
        include: { user: { select: { firstName: true, lastName: true } } },
      });

      await this.recalculateProductRatingTx(tx, data.productId);

      return {
        ...created,
        authorName: `${created.user.firstName} ${created.user.lastName}`,
        imageUrls: Array.isArray(created.imageUrls) ? (created.imageUrls as string[]) : [],
        createdAt: created.createdAt.toISOString(),
      };
    });
  }

  async updateReview(userId: string, reviewId: string, input: unknown) {
    const parsed = updateReviewSchema.safeParse(input);
    if (!parsed.success) {
      throw new AppError('Invalid review update input', 'BAD_USER_INPUT');
    }

    const existing = await prisma.review.findUnique({ where: { id: reviewId } });
    if (!existing || existing.userId !== userId) {
      throw new AppError('Review not found', 'NOT_FOUND');
    }

    return prisma.$transaction(async (tx) => {
      const updated = await tx.review.update({
        where: { id: reviewId },
        data: {
          ...(parsed.data.rating !== undefined ? { rating: parsed.data.rating } : {}),
          ...(parsed.data.title !== undefined ? { title: parsed.data.title } : {}),
          ...(parsed.data.comment !== undefined ? { comment: parsed.data.comment } : {}),
        },
        include: { user: { select: { firstName: true, lastName: true } } },
      });

      await this.recalculateProductRatingTx(tx, existing.productId);

      return {
        ...updated,
        authorName: `${updated.user.firstName} ${updated.user.lastName}`,
        imageUrls: Array.isArray(updated.imageUrls) ? (updated.imageUrls as string[]) : [],
        createdAt: updated.createdAt.toISOString(),
      };
    });
  }

  async deleteReview(userId: string, reviewId: string) {
    const existing = await prisma.review.findUnique({ where: { id: reviewId } });
    if (!existing || existing.userId !== userId) {
      throw new AppError('Review not found', 'NOT_FOUND');
    }

    await prisma.$transaction(async (tx) => {
      await tx.review.delete({ where: { id: reviewId } });
      await this.recalculateProductRatingTx(tx, existing.productId);
    });

    return true;
  }

  async reportReview(userId: string, reviewId: string, reason: string) {
    const review = await prisma.review.findUnique({ where: { id: reviewId } });
    if (!review) {
      throw new AppError('Review not found', 'NOT_FOUND');
    }

    return prisma.reviewReport.upsert({
      where: { reviewId_reporterId: { reviewId, reporterId: userId } },
      update: { reason },
      create: { reviewId, reporterId: userId, reason, status: 'OPEN' },
    });
  }

  async moderateReview(
    actor: AuthUser,
    reviewId: string,
    status: ReviewStatus,
    reason?: string,
    isHidden = false,
  ) {
    requirePermission(actor, PermissionKey.REVIEW_MANAGE);
    const existing = await prisma.review.findUnique({ where: { id: reviewId } });
    if (!existing) {
      throw new AppError('Review not found', 'NOT_FOUND');
    }

    return prisma.$transaction(async (tx) => {
      const updated = await tx.review.update({
        where: { id: reviewId },
        data: {
          status,
          isHidden,
          ...(reason ? { moderationReason: reason } : {}),
        },
      });

      await this.recalculateProductRatingTx(tx, existing.productId);

      await tx.auditLog.create({
        data: {
          actorId: actor.id,
          action: 'REVIEW_MODERATED',
          entityType: 'Review',
          entityId: reviewId,
          metadata: { status, isHidden, reason: reason ?? null },
        },
      });

      return updated;
    });
  }
}

export const reviewService = new ReviewService();
