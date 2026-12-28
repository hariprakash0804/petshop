import { InventoryTransactionType, Prisma } from '@prisma/client';
import {
  PermissionKey,
  createProductSchema,
  createVariantSchema,
  updateProductSchema,
  updateVariantSchema,
} from '@petshop/shared';
import { prisma } from '../../database/prisma';
import { AppError } from '../../common/errors';
import { AuthUser, requirePermission } from '../../common/rbac';
import { toSlug } from '../../utils/slug';

export type ProductSortOption =
  | 'PRICE_ASC'
  | 'PRICE_DESC'
  | 'NEWEST'
  | 'POPULARITY'
  | 'HIGHEST_RATED';

export interface ProductFilterInput {
  categoryId?: string;
  categorySlug?: string;
  brandId?: string;
  brandSlug?: string;
  minPrice?: number;
  maxPrice?: number;
  minRating?: number;
  inStockOnly?: boolean;
  onSaleOnly?: boolean;
  isFeatured?: boolean;
  isActive?: boolean;
  search?: string;
}

export interface ProductListArgs {
  filter?: ProductFilterInput;
  sort?: ProductSortOption;
  page?: number;
  pageSize?: number;
  includeInactive?: boolean;
}

export class ProductService {
  async listProducts(args: ProductListArgs) {
    const page = Math.max(1, args.page ?? 1);
    const pageSize = Math.min(48, Math.max(1, args.pageSize ?? 12));
    const filter = args.filter ?? {};
    const includeInactive = args.includeInactive ?? false;

    const where: Prisma.ProductWhereInput = {
      deletedAt: null,
      ...(includeInactive
        ? filter.isActive !== undefined
          ? { isActive: filter.isActive }
          : {}
        : {
            isActive: true,
            category: { isActive: true, deletedAt: null },
            brand: { isActive: true, deletedAt: null },
          }),
    };

    if (filter.categoryId) {
      where.categoryId = filter.categoryId;
    }
    if (filter.categorySlug) {
      where.category = { slug: filter.categorySlug, deletedAt: null, ...(includeInactive ? {} : { isActive: true }) };
    }
    if (filter.brandId) {
      where.brandId = filter.brandId;
    }
    if (filter.brandSlug) {
      where.brand = { slug: filter.brandSlug, deletedAt: null, ...(includeInactive ? {} : { isActive: true }) };
    }
    if (filter.isFeatured !== undefined) {
      where.isFeatured = filter.isFeatured;
    }
    if (filter.minPrice !== undefined || filter.maxPrice !== undefined) {
      where.basePrice = {
        ...(filter.minPrice !== undefined ? { gte: filter.minPrice } : {}),
        ...(filter.maxPrice !== undefined ? { lte: filter.maxPrice } : {}),
      };
    }
    if (filter.minRating !== undefined) {
      where.ratingAvg = { gte: filter.minRating };
    }
    if (filter.onSaleOnly) {
      where.discountPrice = { not: null };
    }
    if (filter.inStockOnly) {
      where.variants = {
        some: {
          isActive: true,
          inventory: { quantity: { gt: 0 } },
        },
      };
    }
    if (filter.search && filter.search.trim().length > 0) {
      const q = filter.search.trim();
      where.OR = [
        { name: { contains: q, mode: 'insensitive' } },
        { shortDescription: { contains: q, mode: 'insensitive' } },
        { description: { contains: q, mode: 'insensitive' } },
        { sku: { contains: q, mode: 'insensitive' } },
        { brand: { name: { contains: q, mode: 'insensitive' } } },
        { category: { name: { contains: q, mode: 'insensitive' } } },
      ];
    }

    let orderBy: Prisma.ProductOrderByWithRelationInput[];
    switch (args.sort) {
      case 'PRICE_ASC':
        orderBy = [{ basePrice: 'asc' }, { createdAt: 'desc' }];
        break;
      case 'PRICE_DESC':
        orderBy = [{ basePrice: 'desc' }, { createdAt: 'desc' }];
        break;
      case 'POPULARITY':
        orderBy = [{ soldCount: 'desc' }, { createdAt: 'desc' }];
        break;
      case 'HIGHEST_RATED':
        orderBy = [{ ratingAvg: 'desc' }, { reviewCount: 'desc' }];
        break;
      case 'NEWEST':
      default:
        orderBy = [{ createdAt: 'desc' }];
        break;
    }

    const [items, total] = await Promise.all([
      prisma.product.findMany({
        where,
        orderBy,
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      prisma.product.count({ where }),
    ]);

    return {
      items,
      total,
      page,
      pageSize,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
    };
  }

  async getProductById(id: string, includeInactive = false) {
    const product = await prisma.product.findFirst({
      where: {
        id,
        deletedAt: null,
        ...(includeInactive ? {} : { isActive: true }),
      },
    });
    if (!product) {
      throw new AppError('Product not found', 'NOT_FOUND');
    }
    return product;
  }

  async getProductBySlug(slug: string, includeInactive = false) {
    const product = await prisma.product.findFirst({
      where: {
        slug,
        deletedAt: null,
        ...(includeInactive ? {} : { isActive: true }),
      },
    });
    if (!product) {
      throw new AppError('Product not found', 'NOT_FOUND');
    }
    return product;
  }

  async getFeaturedProducts(limit = 8, includeInactive = false) {
    return prisma.product.findMany({
      where: {
        deletedAt: null,
        isFeatured: true,
        ...(includeInactive ? {} : { isActive: true }),
      },
      orderBy: { soldCount: 'desc' },
      take: Math.min(24, Math.max(1, limit)),
    });
  }

  async searchProducts(query: string, limit = 8) {
    const q = query.trim();
    if (!q) {
      return { products: [], categories: [], brands: [] };
    }

    const take = Math.min(20, Math.max(1, limit));

    const [products, categories, brands] = await Promise.all([
      prisma.product.findMany({
        where: {
          deletedAt: null,
          isActive: true,
          OR: [
            { name: { contains: q, mode: 'insensitive' } },
            { sku: { contains: q, mode: 'insensitive' } },
            { brand: { name: { contains: q, mode: 'insensitive' } } },
            { category: { name: { contains: q, mode: 'insensitive' } } },
          ],
        },
        orderBy: { soldCount: 'desc' },
        take,
      }),
      prisma.category.findMany({
        where: {
          deletedAt: null,
          isActive: true,
          name: { contains: q, mode: 'insensitive' },
        },
        take: 5,
      }),
      prisma.brand.findMany({
        where: {
          deletedAt: null,
          isActive: true,
          name: { contains: q, mode: 'insensitive' },
        },
        take: 5,
      }),
    ]);

    return { products, categories, brands };
  }

  async createProduct(actor: AuthUser, input: unknown) {
    requirePermission(actor, PermissionKey.PRODUCT_MANAGE);
    const parsed = createProductSchema.safeParse(input);
    if (!parsed.success) {
      throw new AppError('Invalid product input', 'BAD_USER_INPUT', {
        fields: parsed.error.flatten().fieldErrors,
      });
    }

    const data = parsed.data;
    if (data.discountPrice !== null && data.discountPrice !== undefined && data.discountPrice >= data.basePrice) {
      throw new AppError('Discount price must be less than base price', 'BAD_USER_INPUT');
    }

    const slug = data.slug ?? toSlug(data.name);

    const [existingSlug, existingSku, category, brand] = await Promise.all([
      prisma.product.findUnique({ where: { slug } }),
      prisma.product.findUnique({ where: { sku: data.sku } }),
      prisma.category.findFirst({ where: { id: data.categoryId, deletedAt: null } }),
      prisma.brand.findFirst({ where: { id: data.brandId, deletedAt: null } }),
    ]);

    if (existingSlug) {
      throw new AppError('A product with this slug already exists', 'CONFLICT');
    }
    if (existingSku) {
      throw new AppError('A product with this SKU already exists', 'CONFLICT');
    }
    if (!category) {
      throw new AppError('Selected category does not exist', 'NOT_FOUND');
    }
    if (!brand) {
      throw new AppError('Selected brand does not exist', 'NOT_FOUND');
    }

    return prisma.$transaction(async (tx) => {
      const product = await tx.product.create({
        data: {
          name: data.name,
          slug,
          sku: data.sku,
          shortDescription: data.shortDescription ?? null,
          description: data.description,
          categoryId: data.categoryId,
          brandId: data.brandId,
          basePrice: data.basePrice,
          discountPrice: data.discountPrice ?? null,
          isFeatured: data.isFeatured,
          isActive: data.isActive,
          specs: (data.specs as Prisma.InputJsonValue | undefined) ?? Prisma.JsonNull,
        },
      });

      const defaultVariant = await tx.productVariant.create({
        data: {
          productId: product.id,
          sku: `${data.sku}-STD`,
          name: 'Standard',
          price: data.basePrice,
          discountPrice: data.discountPrice ?? null,
          isActive: true,
        },
      });

      await tx.inventory.create({
        data: {
          variantId: defaultVariant.id,
          quantity: 0,
          lowStockThreshold: 5,
        },
      });

      await tx.auditLog.create({
        data: {
          actorId: actor.id,
          action: 'PRODUCT_CREATED',
          entityType: 'Product',
          entityId: product.id,
          metadata: { sku: product.sku, name: product.name },
        },
      });

      return product;
    });
  }

  async updateProduct(actor: AuthUser, id: string, input: unknown) {
    requirePermission(actor, PermissionKey.PRODUCT_MANAGE);
    const parsed = updateProductSchema.safeParse(input);
    if (!parsed.success) {
      throw new AppError('Invalid product update input', 'BAD_USER_INPUT', {
        fields: parsed.error.flatten().fieldErrors,
      });
    }

    const existing = await prisma.product.findFirst({ where: { id, deletedAt: null } });
    if (!existing) {
      throw new AppError('Product not found', 'NOT_FOUND');
    }

    const data = parsed.data;
    const effectiveBase = data.basePrice ?? Number(existing.basePrice);
    if (
      data.discountPrice !== null &&
      data.discountPrice !== undefined &&
      data.discountPrice >= effectiveBase
    ) {
      throw new AppError('Discount price must be less than base price', 'BAD_USER_INPUT');
    }

    return prisma.product.update({
      where: { id },
      data: {
        ...(data.name !== undefined ? { name: data.name } : {}),
        ...(data.slug !== undefined ? { slug: data.slug } : {}),
        ...(data.sku !== undefined ? { sku: data.sku } : {}),
        ...(data.shortDescription !== undefined ? { shortDescription: data.shortDescription } : {}),
        ...(data.description !== undefined ? { description: data.description } : {}),
        ...(data.categoryId !== undefined ? { categoryId: data.categoryId } : {}),
        ...(data.brandId !== undefined ? { brandId: data.brandId } : {}),
        ...(data.basePrice !== undefined ? { basePrice: data.basePrice } : {}),
        ...(data.discountPrice !== undefined ? { discountPrice: data.discountPrice } : {}),
        ...(data.isFeatured !== undefined ? { isFeatured: data.isFeatured } : {}),
        ...(data.isActive !== undefined ? { isActive: data.isActive } : {}),
        ...(data.specs !== undefined
          ? { specs: (data.specs as Prisma.InputJsonValue | null) ?? Prisma.JsonNull }
          : {}),
      },
    });
  }

  async archiveProduct(actor: AuthUser, id: string) {
    requirePermission(actor, PermissionKey.PRODUCT_MANAGE);

    const existing = await prisma.product.findFirst({ where: { id, deletedAt: null } });
    if (!existing) {
      throw new AppError('Product not found', 'NOT_FOUND');
    }

    return prisma.$transaction(async (tx) => {
      const archived = await tx.product.update({
        where: { id },
        data: { isActive: false, deletedAt: new Date() },
      });

      await tx.auditLog.create({
        data: {
          actorId: actor.id,
          action: 'PRODUCT_ARCHIVED',
          entityType: 'Product',
          entityId: id,
        },
      });

      return archived;
    });
  }

  async createProductVariant(actor: AuthUser, input: unknown) {
    requirePermission(actor, PermissionKey.PRODUCT_MANAGE);
    const parsed = createVariantSchema.safeParse(input);
    if (!parsed.success) {
      throw new AppError('Invalid variant input', 'BAD_USER_INPUT', {
        fields: parsed.error.flatten().fieldErrors,
      });
    }

    const data = parsed.data;
    const [product, existingSku] = await Promise.all([
      prisma.product.findFirst({ where: { id: data.productId, deletedAt: null } }),
      prisma.productVariant.findUnique({ where: { sku: data.sku } }),
    ]);

    if (!product) {
      throw new AppError('Product not found', 'NOT_FOUND');
    }
    if (existingSku) {
      throw new AppError('Variant SKU already exists', 'CONFLICT');
    }

    return prisma.$transaction(async (tx) => {
      const variant = await tx.productVariant.create({
        data: {
          productId: data.productId,
          sku: data.sku,
          name: data.name,
          price: data.price,
          discountPrice: data.discountPrice ?? null,
          weightGrams: data.weightGrams ?? null,
          attributes: (data.attributes as Prisma.InputJsonValue | undefined) ?? Prisma.JsonNull,
          isActive: data.isActive,
        },
      });

      const inventory = await tx.inventory.create({
        data: {
          variantId: variant.id,
          quantity: data.stock,
          lowStockThreshold: data.lowStockThreshold,
        },
      });

      if (data.stock > 0) {
        await tx.inventoryTransaction.create({
          data: {
            inventoryId: inventory.id,
            type: InventoryTransactionType.RESTOCK,
            quantityDelta: data.stock,
            note: 'Initial variant stock',
            createdById: actor.id,
          },
        });
      }

      return variant;
    });
  }

  async updateProductVariant(actor: AuthUser, id: string, input: unknown) {
    requirePermission(actor, PermissionKey.PRODUCT_MANAGE);
    const parsed = updateVariantSchema.safeParse(input);
    if (!parsed.success) {
      throw new AppError('Invalid variant update input', 'BAD_USER_INPUT', {
        fields: parsed.error.flatten().fieldErrors,
      });
    }

    const existing = await prisma.productVariant.findUnique({
      where: { id },
      include: { inventory: true },
    });
    if (!existing) {
      throw new AppError('Product variant not found', 'NOT_FOUND');
    }

    const data = parsed.data;

    return prisma.$transaction(async (tx) => {
      const updated = await tx.productVariant.update({
        where: { id },
        data: {
          ...(data.sku !== undefined ? { sku: data.sku } : {}),
          ...(data.name !== undefined ? { name: data.name } : {}),
          ...(data.price !== undefined ? { price: data.price } : {}),
          ...(data.discountPrice !== undefined ? { discountPrice: data.discountPrice } : {}),
          ...(data.weightGrams !== undefined ? { weightGrams: data.weightGrams } : {}),
          ...(data.attributes !== undefined
            ? { attributes: (data.attributes as Prisma.InputJsonValue | null) ?? Prisma.JsonNull }
            : {}),
          ...(data.isActive !== undefined ? { isActive: data.isActive } : {}),
        },
      });

      if (data.stock !== undefined && existing.inventory) {
        const delta = data.stock - existing.inventory.quantity;
        await tx.inventory.update({
          where: { id: existing.inventory.id },
          data: {
            quantity: data.stock,
            ...(data.lowStockThreshold !== undefined
              ? { lowStockThreshold: data.lowStockThreshold }
              : {}),
          },
        });
        if (delta !== 0) {
          await tx.inventoryTransaction.create({
            data: {
              inventoryId: existing.inventory.id,
              type: InventoryTransactionType.ADJUSTMENT,
              quantityDelta: delta,
              note: 'Admin variant stock update',
              createdById: actor.id,
            },
          });
        }
      }

      return updated;
    });
  }

  async archiveProductVariant(actor: AuthUser, id: string) {
    requirePermission(actor, PermissionKey.PRODUCT_MANAGE);
    const existing = await prisma.productVariant.findUnique({ where: { id } });
    if (!existing) {
      throw new AppError('Product variant not found', 'NOT_FOUND');
    }
    return prisma.productVariant.update({
      where: { id },
      data: { isActive: false },
    });
  }

  async addProductImage(
    actor: AuthUser,
    productId: string,
    url: string,
    altText?: string | null,
    isPrimary = false,
  ) {
    requirePermission(actor, PermissionKey.PRODUCT_MANAGE);
    const product = await prisma.product.findFirst({ where: { id: productId, deletedAt: null } });
    if (!product) {
      throw new AppError('Product not found', 'NOT_FOUND');
    }

    return prisma.$transaction(async (tx) => {
      if (isPrimary) {
        await tx.productImage.updateMany({
          where: { productId },
          data: { isPrimary: false },
        });
      }

      const maxSort = await tx.productImage.aggregate({
        where: { productId },
        _max: { sortOrder: true },
      });

      return tx.productImage.create({
        data: {
          productId,
          url,
          altText: altText ?? product.name,
          isPrimary,
          sortOrder: (maxSort._max.sortOrder ?? -1) + 1,
        },
      });
    });
  }

  async deleteProductImage(actor: AuthUser, imageId: string) {
    requirePermission(actor, PermissionKey.PRODUCT_MANAGE);
    const img = await prisma.productImage.findUnique({ where: { id: imageId } });
    if (!img) {
      throw new AppError('Product image not found', 'NOT_FOUND');
    }
    await prisma.productImage.delete({ where: { id: imageId } });
    return img;
  }
}

export const productService = new ProductService();
