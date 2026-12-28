export interface CategoryDTO {
  id: string;
  name: string;
  slug: string;
  description?: string | null;
  imageUrl?: string | null;
  parentId?: string | null;
  sortOrder: number;
  isActive: boolean;
  productCount: number;
}

export interface BrandDTO {
  id: string;
  name: string;
  slug: string;
  description?: string | null;
  logoUrl?: string | null;
  isActive: boolean;
  productCount: number;
}

export interface ProductImageDTO {
  id: string;
  url: string;
  altText?: string | null;
  isPrimary: boolean;
  sortOrder: number;
}

export interface ProductVariantDTO {
  id: string;
  productId: string;
  sku: string;
  name: string;
  price: number;
  discountPrice?: number | null;
  weightGrams?: number | null;
  attributesJson?: string | null;
  stock: number;
  lowStockThreshold: number;
  isActive: boolean;
}

export interface ProductDTO {
  id: string;
  name: string;
  slug: string;
  sku: string;
  shortDescription?: string | null;
  description: string;
  categoryId: string;
  brandId: string;
  basePrice: number;
  discountPrice?: number | null;
  isFeatured: boolean;
  isActive: boolean;
  specsJson?: string | null;
  ratingAvg: number;
  reviewCount: number;
  soldCount: number;
  inStock: boolean;
  category: CategoryDTO;
  brand: BrandDTO;
  images: ProductImageDTO[];
  variants: ProductVariantDTO[];
}

export interface PaginatedProductsDTO {
  items: ProductDTO[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}
