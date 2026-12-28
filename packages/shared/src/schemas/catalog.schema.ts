import { z } from 'zod';

export const ALLOWED_IMAGE_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
export const MAX_IMAGE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB

export const slugRegex = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export const createCategorySchema = z.object({
  name: z.string().trim().min(2, 'Category name must be at least 2 characters').max(80),
  slug: z.string().trim().regex(slugRegex, 'Slug must be lowercase kebab-case').optional(),
  description: z.string().trim().max(500).optional().nullable(),
  imageUrl: z.string().trim().max(500).optional().nullable(),
  parentId: z.string().uuid().optional().nullable(),
  sortOrder: z.number().int().min(0).default(0),
  isActive: z.boolean().default(true),
});

export const updateCategorySchema = createCategorySchema.partial();

export const createBrandSchema = z.object({
  name: z.string().trim().min(2, 'Brand name must be at least 2 characters').max(80),
  slug: z.string().trim().regex(slugRegex, 'Slug must be lowercase kebab-case').optional(),
  description: z.string().trim().max(500).optional().nullable(),
  logoUrl: z.string().trim().max(500).optional().nullable(),
  isActive: z.boolean().default(true),
});

export const updateBrandSchema = createBrandSchema.partial();

export const createProductSchema = z.object({
  name: z.string().trim().min(2, 'Product name must be at least 2 characters').max(150),
  slug: z.string().trim().regex(slugRegex, 'Slug must be lowercase kebab-case').optional(),
  sku: z.string().trim().min(2, 'SKU is required').max(64),
  shortDescription: z.string().trim().max(300).optional().nullable(),
  description: z.string().trim().min(10, 'Description must be at least 10 characters').max(5000),
  categoryId: z.string().uuid('Valid category is required'),
  brandId: z.string().uuid('Valid brand is required'),
  basePrice: z.coerce.number().positive('Price must be greater than 0'),
  discountPrice: z.coerce.number().positive().optional().nullable(),
  isFeatured: z.boolean().default(false),
  isActive: z.boolean().default(true),
  specs: z.record(z.unknown()).optional().nullable(),
});

export const updateProductSchema = createProductSchema.partial();

export const createVariantSchema = z.object({
  productId: z.string().uuid('Valid product is required'),
  sku: z.string().trim().min(2, 'Variant SKU is required').max(64),
  name: z.string().trim().min(1, 'Variant name is required').max(80),
  price: z.coerce.number().positive('Variant price must be greater than 0'),
  discountPrice: z.coerce.number().positive().optional().nullable(),
  weightGrams: z.coerce.number().int().nonnegative().optional().nullable(),
  attributes: z.record(z.unknown()).optional().nullable(),
  stock: z.coerce.number().int().nonnegative().default(0),
  lowStockThreshold: z.coerce.number().int().nonnegative().default(5),
  isActive: z.boolean().default(true),
});

export const updateVariantSchema = createVariantSchema.omit({ productId: true }).partial();

export type CreateCategoryInput = z.infer<typeof createCategorySchema>;
export type UpdateCategoryInput = z.infer<typeof updateCategorySchema>;
export type CreateBrandInput = z.infer<typeof createBrandSchema>;
export type UpdateBrandInput = z.infer<typeof updateBrandSchema>;
export type CreateProductInput = z.infer<typeof createProductSchema>;
export type UpdateProductInput = z.infer<typeof updateProductSchema>;
export type CreateVariantInput = z.infer<typeof createVariantSchema>;
export type UpdateVariantInput = z.infer<typeof updateVariantSchema>;
