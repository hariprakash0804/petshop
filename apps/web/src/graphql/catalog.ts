export const PRODUCT_FIELDS = /* GraphQL */ `
  fragment ProductFields on Product {
    id
    name
    slug
    sku
    shortDescription
    description
    categoryId
    brandId
    basePrice
    discountPrice
    isFeatured
    isActive
    specsJson
    ratingAvg
    reviewCount
    soldCount
    inStock
    category {
      id
      name
      slug
    }
    brand {
      id
      name
      slug
    }
    images {
      id
      url
      altText
      isPrimary
      sortOrder
    }
    variants {
      id
      productId
      sku
      name
      price
      discountPrice
      weightGrams
      attributesJson
      stock
      lowStockThreshold
      isActive
    }
  }
`;

export const GET_CATEGORIES = /* GraphQL */ `
  query GetCategories($includeInactive: Boolean = false) {
    categories(includeInactive: $includeInactive) {
      id
      name
      slug
      description
      imageUrl
      parentId
      sortOrder
      isActive
      productCount
    }
  }
`;

export const GET_BRANDS = /* GraphQL */ `
  query GetBrands($includeInactive: Boolean = false) {
    brands(includeInactive: $includeInactive) {
      id
      name
      slug
      description
      logoUrl
      isActive
      productCount
    }
  }
`;

export const GET_PRODUCTS = /* GraphQL */ `
  ${PRODUCT_FIELDS}
  query GetProducts(
    $filter: ProductFilterInput
    $sort: ProductSort = NEWEST
    $page: Int = 1
    $pageSize: Int = 12
  ) {
    products(filter: $filter, sort: $sort, page: $page, pageSize: $pageSize) {
      total
      page
      pageSize
      totalPages
      items {
        ...ProductFields
      }
    }
  }
`;

export const GET_FEATURED_PRODUCTS = /* GraphQL */ `
  ${PRODUCT_FIELDS}
  query GetFeaturedProducts($limit: Int = 8) {
    featuredProducts(limit: $limit) {
      ...ProductFields
    }
  }
`;

export const GET_PRODUCT_BY_SLUG = /* GraphQL */ `
  ${PRODUCT_FIELDS}
  query GetProductBySlug($slug: String!) {
    productBySlug(slug: $slug) {
      ...ProductFields
    }
  }
`;

export const SEARCH_PRODUCTS = /* GraphQL */ `
  query SearchProducts($query: String!, $limit: Int = 6) {
    searchProducts(query: $query, limit: $limit) {
      products {
        id
        name
        slug
        basePrice
        discountPrice
        images {
          url
          isPrimary
        }
      }
      categories {
        id
        name
        slug
      }
      brands {
        id
        name
        slug
      }
    }
  }
`;

export const CREATE_PRODUCT = /* GraphQL */ `
  mutation CreateProduct($input: CreateProductInput!) {
    createProduct(input: $input) {
      id
      name
      slug
      sku
    }
  }
`;

export const UPDATE_PRODUCT = /* GraphQL */ `
  mutation UpdateProduct($id: ID!, $input: UpdateProductInput!) {
    updateProduct(id: $id, input: $input) {
      id
      name
      isActive
      isFeatured
    }
  }
`;

export const ARCHIVE_PRODUCT = /* GraphQL */ `
  mutation ArchiveProduct($id: ID!) {
    archiveProduct(id: $id) {
      id
      isActive
    }
  }
`;

export const CREATE_CATEGORY = /* GraphQL */ `
  mutation CreateCategory($input: CreateCategoryInput!) {
    createCategory(input: $input) {
      id
      name
      slug
    }
  }
`;

export const ARCHIVE_CATEGORY = /* GraphQL */ `
  mutation ArchiveCategory($id: ID!, $reassignToCategoryId: ID) {
    archiveCategory(id: $id, reassignToCategoryId: $reassignToCategoryId) {
      id
      isActive
    }
  }
`;

export const CREATE_BRAND = /* GraphQL */ `
  mutation CreateBrand($input: CreateBrandInput!) {
    createBrand(input: $input) {
      id
      name
      slug
    }
  }
`;

export const ARCHIVE_BRAND = /* GraphQL */ `
  mutation ArchiveBrand($id: ID!) {
    archiveBrand(id: $id) {
      id
      isActive
    }
  }
`;

export const CREATE_VARIANT = /* GraphQL */ `
  mutation CreateProductVariant($input: CreateProductVariantInput!) {
    createProductVariant(input: $input) {
      id
      sku
      name
      price
      stock
    }
  }
`;

export const ADD_PRODUCT_IMAGE = /* GraphQL */ `
  mutation AddProductImage($input: AddProductImageInput!) {
    addProductImage(input: $input) {
      id
      url
      isPrimary
    }
  }
`;
