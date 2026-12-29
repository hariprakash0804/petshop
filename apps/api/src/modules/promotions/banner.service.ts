import { PermissionKey, createBannerSchema } from '@petshop/shared';
import { prisma } from '../../database/prisma';
import { AppError } from '../../common/errors';
import { AuthUser, requirePermission } from '../../common/rbac';
import { sanitizePlainText, sanitizeSafeUrl } from '../../utils/sanitize';

export class BannerService {
  async listActiveBanners(placement?: string) {
    const now = new Date();
    return prisma.promotionalBanner.findMany({
      where: {
        deletedAt: null,
        isActive: true,
        ...(placement ? { placement } : {}),
        OR: [{ startsAt: null }, { startsAt: { lte: now } }],
        AND: [{ OR: [{ endsAt: null }, { endsAt: { gt: now } }] }],
      },
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'desc' }],
    });
  }

  async adminListBanners(actor: AuthUser) {
    requirePermission(actor, PermissionKey.COUPON_MANAGE);
    return prisma.promotionalBanner.findMany({
      where: { deletedAt: null },
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'desc' }],
    });
  }

  async createBanner(actor: AuthUser, input: unknown) {
    requirePermission(actor, PermissionKey.COUPON_MANAGE);
    const parsed = createBannerSchema.safeParse(input);
    if (!parsed.success) {
      throw new AppError('Invalid banner input', 'BAD_USER_INPUT', {
        fields: parsed.error.flatten().fieldErrors,
      });
    }

    const d = parsed.data;
    const safeImageUrl = sanitizeSafeUrl(d.imageUrl);
    if (!safeImageUrl) {
      throw new AppError('Invalid banner image URL', 'BAD_USER_INPUT');
    }
    return prisma.promotionalBanner.create({
      data: {
        title: sanitizePlainText(d.title),
        subtitle: d.subtitle ? sanitizePlainText(d.subtitle) : null,
        imageUrl: safeImageUrl,
        mobileImageUrl: sanitizeSafeUrl(d.mobileImageUrl),
        ctaText: d.ctaText ? sanitizePlainText(d.ctaText) : null,
        linkUrl: sanitizeSafeUrl(d.linkUrl),
        placement: d.placement,
        sortOrder: d.sortOrder,
        isActive: d.isActive,
        startsAt: d.startsAt ? new Date(d.startsAt) : null,
        endsAt: d.endsAt ? new Date(d.endsAt) : null,
      },
    });
  }

  async updateBanner(actor: AuthUser, id: string, input: unknown) {
    requirePermission(actor, PermissionKey.COUPON_MANAGE);
    const parsed = createBannerSchema.partial().safeParse(input);
    if (!parsed.success) {
      throw new AppError('Invalid banner update input', 'BAD_USER_INPUT');
    }

    const d = parsed.data;
    return prisma.promotionalBanner.update({
      where: { id },
      data: {
        ...(d.title !== undefined ? { title: sanitizePlainText(d.title) } : {}),
        ...(d.subtitle !== undefined ? { subtitle: d.subtitle ? sanitizePlainText(d.subtitle) : null } : {}),
        ...(d.imageUrl !== undefined ? { imageUrl: sanitizeSafeUrl(d.imageUrl) ?? undefined } : {}),
        ...(d.mobileImageUrl !== undefined ? { mobileImageUrl: sanitizeSafeUrl(d.mobileImageUrl) } : {}),
        ...(d.ctaText !== undefined ? { ctaText: d.ctaText ? sanitizePlainText(d.ctaText) : null } : {}),
        ...(d.linkUrl !== undefined ? { linkUrl: sanitizeSafeUrl(d.linkUrl) } : {}),
        ...(d.placement !== undefined ? { placement: d.placement } : {}),
        ...(d.sortOrder !== undefined ? { sortOrder: d.sortOrder } : {}),
        ...(d.isActive !== undefined ? { isActive: d.isActive } : {}),
        ...(d.startsAt !== undefined ? { startsAt: d.startsAt ? new Date(d.startsAt) : null } : {}),
        ...(d.endsAt !== undefined ? { endsAt: d.endsAt ? new Date(d.endsAt) : null } : {}),
      },
    });
  }

  async archiveBanner(actor: AuthUser, id: string) {
    requirePermission(actor, PermissionKey.COUPON_MANAGE);
    return prisma.promotionalBanner.update({
      where: { id },
      data: { isActive: false, deletedAt: new Date() },
    });
  }

  async recordEvent(
    bannerId: string,
    eventType: 'IMPRESSION' | 'CLICK',
    dedupeKey?: string,
  ): Promise<boolean> {
    if (dedupeKey) {
      const existing = await prisma.bannerAnalyticsEvent.findUnique({ where: { dedupeKey } });
      if (existing) return true;
    }

    await prisma.bannerAnalyticsEvent.create({
      data: {
        bannerId,
        eventType,
        dedupeKey: dedupeKey ?? null,
      },
    });
    return true;
  }

  async getBannerStats(actor: AuthUser, bannerId: string) {
    requirePermission(actor, PermissionKey.COUPON_MANAGE);
    const [impressions, clicks] = await Promise.all([
      prisma.bannerAnalyticsEvent.count({ where: { bannerId, eventType: 'IMPRESSION' } }),
      prisma.bannerAnalyticsEvent.count({ where: { bannerId, eventType: 'CLICK' } }),
    ]);
    return {
      bannerId,
      impressions,
      clicks,
      ctr: impressions === 0 ? 0 : Number(((clicks / impressions) * 100).toFixed(2)),
    };
  }
}

export const bannerService = new BannerService();
