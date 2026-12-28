import DataLoader from 'dataloader';
import { Brand, Category, Inventory, ProductImage, ProductVariant } from '@prisma/client';
import { prisma } from '../database/prisma';

export interface AppLoaders {
  categoryById: DataLoader<string, Category | null>;
  brandById: DataLoader<string, Brand | null>;
  imagesByProductId: DataLoader<string, ProductImage[]>;
  variantsByProductId: DataLoader<string, ProductVariant[]>;
  inventoryByVariantId: DataLoader<string, Inventory | null>;
  productCountByCategoryId: DataLoader<string, number>;
  productCountByBrandId: DataLoader<string, number>;
}

export function createLoaders(): AppLoaders {
  return {
    categoryById: new DataLoader(async (ids) => {
      const rows = await prisma.category.findMany({
        where: { id: { in: [...ids] } },
      });
      const map = new Map(rows.map((r) => [r.id, r]));
      return ids.map((id) => map.get(id) ?? null);
    }),

    brandById: new DataLoader(async (ids) => {
      const rows = await prisma.brand.findMany({
        where: { id: { in: [...ids] } },
      });
      const map = new Map(rows.map((r) => [r.id, r]));
      return ids.map((id) => map.get(id) ?? null);
    }),

    imagesByProductId: new DataLoader(async (productIds) => {
      const rows = await prisma.productImage.findMany({
        where: { productId: { in: [...productIds] } },
        orderBy: [{ isPrimary: 'desc' }, { sortOrder: 'asc' }],
      });
      const grouped = new Map<string, ProductImage[]>();
      for (const row of rows) {
        const list = grouped.get(row.productId) ?? [];
        list.push(row);
        grouped.set(row.productId, list);
      }
      return productIds.map((id) => grouped.get(id) ?? []);
    }),

    variantsByProductId: new DataLoader(async (productIds) => {
      const rows = await prisma.productVariant.findMany({
        where: { productId: { in: [...productIds] } },
        orderBy: { price: 'asc' },
      });
      const grouped = new Map<string, ProductVariant[]>();
      for (const row of rows) {
        const list = grouped.get(row.productId) ?? [];
        list.push(row);
        grouped.set(row.productId, list);
      }
      return productIds.map((id) => grouped.get(id) ?? []);
    }),

    inventoryByVariantId: new DataLoader(async (variantIds) => {
      const rows = await prisma.inventory.findMany({
        where: { variantId: { in: [...variantIds] } },
      });
      const map = new Map(rows.map((r) => [r.variantId, r]));
      return variantIds.map((id) => map.get(id) ?? null);
    }),

    productCountByCategoryId: new DataLoader(async (categoryIds) => {
      const grouped = await prisma.product.groupBy({
        by: ['categoryId'],
        where: { categoryId: { in: [...categoryIds] }, deletedAt: null, isActive: true },
        _count: { _all: true },
      });
      const map = new Map(grouped.map((g) => [g.categoryId, g._count._all]));
      return categoryIds.map((id) => map.get(id) ?? 0);
    }),

    productCountByBrandId: new DataLoader(async (brandIds) => {
      const grouped = await prisma.product.groupBy({
        by: ['brandId'],
        where: { brandId: { in: [...brandIds] }, deletedAt: null, isActive: true },
        _count: { _all: true },
      });
      const map = new Map(grouped.map((g) => [g.brandId, g._count._all]));
      return brandIds.map((id) => map.get(id) ?? 0);
    }),
  };
}
