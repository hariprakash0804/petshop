import { PermissionKey } from '@petshop/shared';
import { requireAuth } from '../../common/rbac';
import { productService, ProductFilterInput, ProductSortOption } from './product.service';
import type { GraphQLContext } from '../../app';

export const productTypeDefs = /* GraphQL */ `
  enum ProductSort {
    PRICE_ASC
    PRICE_DESC
    NEWEST
    POPULARITY
    HIGHEST_RATED
  }

  type ProductImage {
    id: ID!
    url: String!
    altText: String
    isPrimary: Boolean!
    sortOrder: Int!
  }

  type ProductVariant {
    id: ID!
    productId: ID!
    sku: String!
    name: String!
    price: Float!
    discountPrice: Float
    weightGrams: Int
    attributesJson: String
    stock: Int!
    lowStockThreshold: Int!
    isActive: Boolean!
  }

  type Product {
    id: ID!
    name: String!
    slug: String!
    sku: String!
    shortDescription: String
    description: String!
    categoryId: ID!
    brandId: ID!
    basePrice: Float!
    discountPrice: Float
    isFeatured: Boolean!
    isActive: Boolean!
    specsJson: String
    ratingAvg: Float!
    reviewCount: Int!
    soldCount: Int!
    category: Category!
    brand: Brand!
    images: [ProductImage!]!
    variants: [ProductVariant!]!
    inStock: Boolean!
    createdAt: String!
  }

  type PaginatedProducts {
    items: [Product!]!
    total: Int!
    page: Int!
    pageSize: Int!
    totalPages: Int!
  }

  type SearchSuggestions {
    products: [Product!]!
    categories: [Category!]!
    brands: [Brand!]!
  }

  input ProductFilterInput {
    categoryId: ID
    categorySlug: String
    brandId: ID
    brandSlug: String
    minPrice: Float
    maxPrice: Float
    minRating: Float
    inStockOnly: Boolean
    onSaleOnly: Boolean
    isFeatured: Boolean
    isActive: Boolean
    search: String
  }

  input CreateProductInput {
    name: String!
    slug: String
    sku: String!
    shortDescription: String
    description: String!
    categoryId: ID!
    brandId: ID!
    basePrice: Float!
    discountPrice: Float
    isFeatured: Boolean
    isActive: Boolean
    specsJson: String
  }

  input UpdateProductInput {
    name: String
    slug: String
    sku: String
    shortDescription: String
    description: String
    categoryId: ID
    brandId: ID
    basePrice: Float
    discountPrice: Float
    isFeatured: Boolean
    isActive: Boolean
    specsJson: String
  }

  input CreateProductVariantInput {
    productId: ID!
    sku: String!
    name: String!
    price: Float!
    discountPrice: Float
    weightGrams: Int
    attributesJson: String
    stock: Int
    lowStockThreshold: Int
    isActive: Boolean
  }

  input UpdateProductVariantInput {
    sku: String
    name: String
    price: Float
    discountPrice: Float
    weightGrams: Int
    attributesJson: String
    stock: Int
    lowStockThreshold: Int
    isActive: Boolean
  }

  input AddProductImageInput {
    productId: ID!
    url: String!
    altText: String
    isPrimary: Boolean
  }

  extend type Query {
    products(
      filter: ProductFilterInput
      sort: ProductSort = NEWEST
      page: Int = 1
      pageSize: Int = 12
    ): PaginatedProducts!
    product(id: ID!): Product!
    productBySlug(slug: String!): Product!
    featuredProducts(limit: Int = 8): [Product!]!
    searchProducts(query: String!, limit: Int = 8): SearchSuggestions!
  }

  extend type Mutation {
    createProduct(input: CreateProductInput!): Product!
    updateProduct(id: ID!, input: UpdateProductInput!): Product!
    archiveProduct(id: ID!): Product!
    createProductVariant(input: CreateProductVariantInput!): ProductVariant!
    updateProductVariant(id: ID!, input: UpdateProductVariantInput!): ProductVariant!
    archiveProductVariant(id: ID!): ProductVariant!
    addProductImage(input: AddProductImageInput!): ProductImage!
    deleteProductImage(imageId: ID!): Boolean!
  }
`;

function parseOptionalJson(raw?: string | null): Record<string, unknown> | undefined {
  if (!raw) return undefined;
  return JSON.parse(raw) as Record<string, unknown>;
}

export const productResolvers = {
  Product: {
    basePrice: (parent: { basePrice: unknown }) => Number(parent.basePrice),
    discountPrice: (parent: { discountPrice: unknown }) =>
      parent.discountPrice !== null && parent.discountPrice !== undefined
        ? Number(parent.discountPrice)
        : null,
    ratingAvg: (parent: { ratingAvg: unknown }) => Number(parent.ratingAvg),
    specsJson: (parent: { specs: unknown }) => (parent.specs ? JSON.stringify(parent.specs) : null),
    createdAt: (parent: { createdAt: Date | string }) =>
      parent.createdAt instanceof Date ? parent.createdAt.toISOString() : parent.createdAt,
    category: (parent: { categoryId: string }, _args: unknown, ctx: GraphQLContext) =>
      ctx.loaders.categoryById.load(parent.categoryId),
    brand: (parent: { brandId: string }, _args: unknown, ctx: GraphQLContext) =>
      ctx.loaders.brandById.load(parent.brandId),
    images: (parent: { id: string }, _args: unknown, ctx: GraphQLContext) =>
      ctx.loaders.imagesByProductId.load(parent.id),
    variants: (parent: { id: string }, _args: unknown, ctx: GraphQLContext) =>
      ctx.loaders.variantsByProductId.load(parent.id),
    inStock: async (parent: { id: string }, _args: unknown, ctx: GraphQLContext) => {
      const variants = await ctx.loaders.variantsByProductId.load(parent.id);
      const inventories = await Promise.all(
        variants.filter((v) => v.isActive).map((v) => ctx.loaders.inventoryByVariantId.load(v.id)),
      );
      return inventories.some((inv) => (inv?.quantity ?? 0) > 0);
    },
  },

  ProductVariant: {
    price: (parent: { price: unknown }) => Number(parent.price),
    discountPrice: (parent: { discountPrice: unknown }) =>
      parent.discountPrice !== null && parent.discountPrice !== undefined
        ? Number(parent.discountPrice)
        : null,
    attributesJson: (parent: { attributes: unknown }) =>
      parent.attributes ? JSON.stringify(parent.attributes) : null,
    stock: async (parent: { id: string }, _args: unknown, ctx: GraphQLContext) => {
      const inv = await ctx.loaders.inventoryByVariantId.load(parent.id);
      return inv?.quantity ?? 0;
    },
    lowStockThreshold: async (parent: { id: string }, _args: unknown, ctx: GraphQLContext) => {
      const inv = await ctx.loaders.inventoryByVariantId.load(parent.id);
      return inv?.lowStockThreshold ?? 5;
    },
  },

  Query: {
    products: async (
      _parent: unknown,
      args: {
        filter?: ProductFilterInput;
        sort?: ProductSortOption;
        page?: number;
        pageSize?: number;
      },
      ctx: GraphQLContext,
    ) => {
      const includeInactive = Boolean(
        ctx.user?.permissions.includes(PermissionKey.PRODUCT_MANAGE),
      );
      return productService.listProducts({
        filter: args.filter,
        sort: args.sort,
        page: args.page,
        pageSize: args.pageSize,
        includeInactive,
      });
    },

    product: async (_parent: unknown, args: { id: string }, ctx: GraphQLContext) => {
      const includeInactive = Boolean(
        ctx.user?.permissions.includes(PermissionKey.PRODUCT_MANAGE),
      );
      return productService.getProductById(args.id, includeInactive);
    },

    productBySlug: async (_parent: unknown, args: { slug: string }, ctx: GraphQLContext) => {
      const includeInactive = Boolean(
        ctx.user?.permissions.includes(PermissionKey.PRODUCT_MANAGE),
      );
      return productService.getProductBySlug(args.slug, includeInactive);
    },

    featuredProducts: async (_parent: unknown, args: { limit?: number }, ctx: GraphQLContext) => {
      const includeInactive = Boolean(
        ctx.user?.permissions.includes(PermissionKey.PRODUCT_MANAGE),
      );
      return productService.getFeaturedProducts(args.limit, includeInactive);
    },

    searchProducts: async (_parent: unknown, args: { query: string; limit?: number }) => {
      return productService.searchProducts(args.query, args.limit);
    },
  },

  Mutation: {
    createProduct: async (
      _parent: unknown,
      args: { input: Record<string, unknown> },
      ctx: GraphQLContext,
    ) => {
      const actor = requireAuth(ctx.user);
      const { specsJson, ...rest } = args.input;
      return productService.createProduct(actor, {
        ...rest,
        specs: parseOptionalJson(specsJson as string | undefined),
      });
    },

    updateProduct: async (
      _parent: unknown,
      args: { id: string; input: Record<string, unknown> },
      ctx: GraphQLContext,
    ) => {
      const actor = requireAuth(ctx.user);
      const { specsJson, ...rest } = args.input;
      return productService.updateProduct(actor, args.id, {
        ...rest,
        ...(specsJson !== undefined ? { specs: parseOptionalJson(specsJson as string) } : {}),
      });
    },

    archiveProduct: async (_parent: unknown, args: { id: string }, ctx: GraphQLContext) => {
      const actor = requireAuth(ctx.user);
      return productService.archiveProduct(actor, args.id);
    },

    createProductVariant: async (
      _parent: unknown,
      args: { input: Record<string, unknown> },
      ctx: GraphQLContext,
    ) => {
      const actor = requireAuth(ctx.user);
      const { attributesJson, ...rest } = args.input;
      return productService.createProductVariant(actor, {
        ...rest,
        attributes: parseOptionalJson(attributesJson as string | undefined),
      });
    },

    updateProductVariant: async (
      _parent: unknown,
      args: { id: string; input: Record<string, unknown> },
      ctx: GraphQLContext,
    ) => {
      const actor = requireAuth(ctx.user);
      const { attributesJson, ...rest } = args.input;
      return productService.updateProductVariant(actor, args.id, {
        ...rest,
        ...(attributesJson !== undefined
          ? { attributes: parseOptionalJson(attributesJson as string) }
          : {}),
      });
    },

    archiveProductVariant: async (_parent: unknown, args: { id: string }, ctx: GraphQLContext) => {
      const actor = requireAuth(ctx.user);
      return productService.archiveProductVariant(actor, args.id);
    },

    addProductImage: async (
      _parent: unknown,
      args: { input: { productId: string; url: string; altText?: string; isPrimary?: boolean } },
      ctx: GraphQLContext,
    ) => {
      const actor = requireAuth(ctx.user);
      return productService.addProductImage(
        actor,
        args.input.productId,
        args.input.url,
        args.input.altText,
        args.input.isPrimary ?? false,
      );
    },

    deleteProductImage: async (_parent: unknown, args: { imageId: string }, ctx: GraphQLContext) => {
      const actor = requireAuth(ctx.user);
      await productService.deleteProductImage(actor, args.imageId);
      return true;
    },
  },
};
