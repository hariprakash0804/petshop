import {
  PermissionKey,
  createCategorySchema,
  updateCategorySchema,
} from '@petshop/shared';
import { prisma } from '../../database/prisma';
import { AppError } from '../../common/errors';
import { AuthUser, requirePermission } from '../../common/rbac';
import { toSlug } from '../../utils/slug';

export class CategoryService {
  async listCategories(includeInactive = false) {
    return prisma.category.findMany({
      where: {
        deletedAt: null,
        ...(includeInactive ? {} : { isActive: true }),
      },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
    });
  }

  async getCategory(idOrSlug: { id?: string; slug?: string }, includeInactive = false) {
    const where = idOrSlug.id
      ? { id: idOrSlug.id, deletedAt: null }
      : { slug: idOrSlug.slug, deletedAt: null };

    const category = await prisma.category.findFirst({
      where: {
        ...where,
        ...(includeInactive ? {} : { isActive: true }),
      },
    });

    if (!category) {
      throw new AppError('Category not found', 'NOT_FOUND');
    }
    return category;
  }

  async createCategory(actor: AuthUser, input: unknown) {
    requirePermission(actor, PermissionKey.CATEGORY_MANAGE);
    const parsed = createCategorySchema.safeParse(input);
    if (!parsed.success) {
      throw new AppError('Invalid category input', 'BAD_USER_INPUT', {
        fields: parsed.error.flatten().fieldErrors,
      });
    }

    const data = parsed.data;
    const slug = data.slug ?? toSlug(data.name);

    const existing = await prisma.category.findUnique({ where: { slug } });
    if (existing) {
      throw new AppError('A category with this slug already exists', 'CONFLICT');
    }

    if (data.parentId) {
      const parent = await prisma.category.findFirst({
        where: { id: data.parentId, deletedAt: null },
      });
      if (!parent) {
        throw new AppError('Parent category not found', 'NOT_FOUND');
      }
    }

    return prisma.$transaction(async (tx) => {
      const created = await tx.category.create({
        data: {
          name: data.name,
          slug,
          description: data.description ?? null,
          imageUrl: data.imageUrl ?? null,
          parentId: data.parentId ?? null,
          sortOrder: data.sortOrder,
          isActive: data.isActive,
        },
      });

      await tx.auditLog.create({
        data: {
          actorId: actor.id,
          action: 'CATEGORY_CREATED',
          entityType: 'Category',
          entityId: created.id,
          metadata: { name: created.name, slug: created.slug },
        },
      });

      return created;
    });
  }

  async updateCategory(actor: AuthUser, id: string, input: unknown) {
    requirePermission(actor, PermissionKey.CATEGORY_MANAGE);
    const parsed = updateCategorySchema.safeParse(input);
    if (!parsed.success) {
      throw new AppError('Invalid category update input', 'BAD_USER_INPUT', {
        fields: parsed.error.flatten().fieldErrors,
      });
    }

    const existing = await prisma.category.findFirst({ where: { id, deletedAt: null } });
    if (!existing) {
      throw new AppError('Category not found', 'NOT_FOUND');
    }

    const data = parsed.data;
    if (data.parentId === id) {
      throw new AppError('A category cannot be its own parent', 'BAD_USER_INPUT');
    }

    if (data.slug && data.slug !== existing.slug) {
      const slugConflict = await prisma.category.findUnique({ where: { slug: data.slug } });
      if (slugConflict) {
        throw new AppError('Slug is already in use', 'CONFLICT');
      }
    }

    return prisma.category.update({
      where: { id },
      data: {
        ...(data.name !== undefined ? { name: data.name } : {}),
        ...(data.slug !== undefined ? { slug: data.slug } : {}),
        ...(data.description !== undefined ? { description: data.description } : {}),
        ...(data.imageUrl !== undefined ? { imageUrl: data.imageUrl } : {}),
        ...(data.parentId !== undefined ? { parentId: data.parentId } : {}),
        ...(data.sortOrder !== undefined ? { sortOrder: data.sortOrder } : {}),
        ...(data.isActive !== undefined ? { isActive: data.isActive } : {}),
      },
    });
  }

  async archiveCategory(actor: AuthUser, id: string, reassignToCategoryId?: string) {
    requirePermission(actor, PermissionKey.CATEGORY_MANAGE);

    const existing = await prisma.category.findFirst({ where: { id, deletedAt: null } });
    if (!existing) {
      throw new AppError('Category not found', 'NOT_FOUND');
    }

    const activeProductsCount = await prisma.product.count({
      where: { categoryId: id, deletedAt: null },
    });

    if (activeProductsCount > 0 && !reassignToCategoryId) {
      throw new AppError(
        `Cannot archive category with ${activeProductsCount} active product(s) without reassignment`,
        'CONFLICT',
      );
    }

    if (reassignToCategoryId) {
      if (reassignToCategoryId === id) {
        throw new AppError('Cannot reassign products to the same category', 'BAD_USER_INPUT');
      }
      const target = await prisma.category.findFirst({
        where: { id: reassignToCategoryId, deletedAt: null },
      });
      if (!target) {
        throw new AppError('Reassignment target category not found', 'NOT_FOUND');
      }
    }

    return prisma.$transaction(async (tx) => {
      if (reassignToCategoryId && activeProductsCount > 0) {
        await tx.product.updateMany({
          where: { categoryId: id, deletedAt: null },
          data: { categoryId: reassignToCategoryId },
        });
      }

      const archived = await tx.category.update({
        where: { id },
        data: { isActive: false, deletedAt: new Date() },
      });

      await tx.auditLog.create({
        data: {
          actorId: actor.id,
          action: 'CATEGORY_ARCHIVED',
          entityType: 'Category',
          entityId: id,
          metadata: { reassignedTo: reassignToCategoryId ?? null },
        },
      });

      return archived;
    });
  }
}

export const categoryService = new CategoryService();
