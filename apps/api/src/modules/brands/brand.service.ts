import { PermissionKey, createBrandSchema, updateBrandSchema } from '@petshop/shared';
import { prisma } from '../../database/prisma';
import { AppError } from '../../common/errors';
import { AuthUser, requirePermission } from '../../common/rbac';
import { toSlug } from '../../utils/slug';

export class BrandService {
  async listBrands(includeInactive = false) {
    return prisma.brand.findMany({
      where: {
        deletedAt: null,
        ...(includeInactive ? {} : { isActive: true }),
      },
      orderBy: { name: 'asc' },
    });
  }

  async getBrand(idOrSlug: { id?: string; slug?: string }, includeInactive = false) {
    const where = idOrSlug.id
      ? { id: idOrSlug.id, deletedAt: null }
      : { slug: idOrSlug.slug, deletedAt: null };

    const brand = await prisma.brand.findFirst({
      where: {
        ...where,
        ...(includeInactive ? {} : { isActive: true }),
      },
    });

    if (!brand) {
      throw new AppError('Brand not found', 'NOT_FOUND');
    }
    return brand;
  }

  async createBrand(actor: AuthUser, input: unknown) {
    requirePermission(actor, PermissionKey.BRAND_MANAGE);
    const parsed = createBrandSchema.safeParse(input);
    if (!parsed.success) {
      throw new AppError('Invalid brand input', 'BAD_USER_INPUT', {
        fields: parsed.error.flatten().fieldErrors,
      });
    }

    const data = parsed.data;
    const slug = data.slug ?? toSlug(data.name);

    const existing = await prisma.brand.findUnique({ where: { slug } });
    if (existing) {
      throw new AppError('A brand with this slug already exists', 'CONFLICT');
    }

    return prisma.$transaction(async (tx) => {
      const created = await tx.brand.create({
        data: {
          name: data.name,
          slug,
          description: data.description ?? null,
          logoUrl: data.logoUrl ?? null,
          isActive: data.isActive,
        },
      });

      await tx.auditLog.create({
        data: {
          actorId: actor.id,
          action: 'BRAND_CREATED',
          entityType: 'Brand',
          entityId: created.id,
          metadata: { name: created.name, slug: created.slug },
        },
      });

      return created;
    });
  }

  async updateBrand(actor: AuthUser, id: string, input: unknown) {
    requirePermission(actor, PermissionKey.BRAND_MANAGE);
    const parsed = updateBrandSchema.safeParse(input);
    if (!parsed.success) {
      throw new AppError('Invalid brand update input', 'BAD_USER_INPUT', {
        fields: parsed.error.flatten().fieldErrors,
      });
    }

    const existing = await prisma.brand.findFirst({ where: { id, deletedAt: null } });
    if (!existing) {
      throw new AppError('Brand not found', 'NOT_FOUND');
    }

    const data = parsed.data;
    if (data.slug && data.slug !== existing.slug) {
      const conflict = await prisma.brand.findUnique({ where: { slug: data.slug } });
      if (conflict) {
        throw new AppError('Brand slug is already in use', 'CONFLICT');
      }
    }

    return prisma.brand.update({
      where: { id },
      data: {
        ...(data.name !== undefined ? { name: data.name } : {}),
        ...(data.slug !== undefined ? { slug: data.slug } : {}),
        ...(data.description !== undefined ? { description: data.description } : {}),
        ...(data.logoUrl !== undefined ? { logoUrl: data.logoUrl } : {}),
        ...(data.isActive !== undefined ? { isActive: data.isActive } : {}),
      },
    });
  }

  async archiveBrand(actor: AuthUser, id: string) {
    requirePermission(actor, PermissionKey.BRAND_MANAGE);

    const existing = await prisma.brand.findFirst({ where: { id, deletedAt: null } });
    if (!existing) {
      throw new AppError('Brand not found', 'NOT_FOUND');
    }

    const activeProducts = await prisma.product.count({
      where: { brandId: id, deletedAt: null, isActive: true },
    });

    if (activeProducts > 0) {
      throw new AppError(
        `Cannot archive brand with ${activeProducts} active product(s). Deactivate products first.`,
        'CONFLICT',
      );
    }

    return prisma.brand.update({
      where: { id },
      data: { isActive: false, deletedAt: new Date() },
    });
  }
}

export const brandService = new BrandService();
