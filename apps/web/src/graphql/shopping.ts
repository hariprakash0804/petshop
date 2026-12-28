import { PRODUCT_FIELDS } from './catalog';

export const CART_FIELDS = /* GraphQL */ `
  fragment CartFields on Cart {
    id
    itemCount
    subtotal
    discountTotal
    shippingTotal
    grandTotal
    warnings
    items {
      id
      variantId
      quantity
      unitPrice
      originalUnitPrice
      lineTotal
      availableStock
      variantName
      variantSku
      product {
        id
        name
        slug
        brandName
        categoryName
        imageUrl
      }
    }
  }
`;

export const GET_CART = /* GraphQL */ `
  ${CART_FIELDS}
  query GetCart {
    cart {
      ...CartFields
    }
  }
`;

export const ADD_TO_CART = /* GraphQL */ `
  ${CART_FIELDS}
  mutation AddToCart($variantId: ID!, $quantity: Int = 1) {
    addToCart(variantId: $variantId, quantity: $quantity) {
      ...CartFields
    }
  }
`;

export const UPDATE_CART_ITEM = /* GraphQL */ `
  ${CART_FIELDS}
  mutation UpdateCartItem($itemId: ID!, $quantity: Int!) {
    updateCartItem(itemId: $itemId, quantity: $quantity) {
      ...CartFields
    }
  }
`;

export const REMOVE_CART_ITEM = /* GraphQL */ `
  ${CART_FIELDS}
  mutation RemoveCartItem($itemId: ID!) {
    removeCartItem(itemId: $itemId) {
      ...CartFields
    }
  }
`;

export const CLEAR_CART = /* GraphQL */ `
  ${CART_FIELDS}
  mutation ClearCart {
    clearCart {
      ...CartFields
    }
  }
`;

export const MERGE_GUEST_CART = /* GraphQL */ `
  ${CART_FIELDS}
  mutation MergeGuestCart($items: [GuestCartItemInput!]) {
    mergeGuestCart(items: $items) {
      ...CartFields
    }
  }
`;

export const GET_WISHLIST = /* GraphQL */ `
  ${PRODUCT_FIELDS}
  query GetWishlist {
    wishlist {
      id
      productId
      createdAt
      product {
        ...ProductFields
      }
    }
  }
`;

export const ADD_TO_WISHLIST = /* GraphQL */ `
  mutation AddToWishlist($productId: ID!) {
    addToWishlist(productId: $productId) {
      id
      productId
    }
  }
`;

export const REMOVE_FROM_WISHLIST = /* GraphQL */ `
  mutation RemoveFromWishlist($productId: ID!) {
    removeFromWishlist(productId: $productId) {
      id
      productId
    }
  }
`;

export const MOVE_WISHLIST_TO_CART = /* GraphQL */ `
  mutation MoveWishlistItemToCart($productId: ID!, $variantId: ID) {
    moveWishlistItemToCart(productId: $productId, variantId: $variantId) {
      id
      productId
    }
  }
`;

export const MERGE_GUEST_WISHLIST = /* GraphQL */ `
  mutation MergeGuestWishlist($productIds: [ID!]!) {
    mergeGuestWishlist(productIds: $productIds) {
      id
      productId
    }
  }
`;

export const GET_MY_PROFILE = /* GraphQL */ `
  query GetMyProfile {
    myProfile {
      id
      email
      firstName
      lastName
      phone
      avatarUrl
      emailVerified
      createdAt
    }
  }
`;

export const UPDATE_PROFILE = /* GraphQL */ `
  mutation UpdateProfile($input: UpdateProfileInput!) {
    updateProfile(input: $input) {
      id
      firstName
      lastName
      phone
      avatarUrl
    }
  }
`;

export const CHANGE_PASSWORD = /* GraphQL */ `
  mutation ChangePassword($input: ChangePasswordInput!) {
    changePassword(input: $input)
  }
`;

export const GET_MY_ADDRESSES = /* GraphQL */ `
  query GetMyAddresses {
    myAddresses {
      id
      label
      addressType
      recipient
      phone
      streetLine1
      streetLine2
      city
      state
      postalCode
      country
      isDefault
    }
  }
`;

export const CREATE_ADDRESS = /* GraphQL */ `
  mutation CreateAddress($input: AddressInput!) {
    createAddress(input: $input) {
      id
    }
  }
`;

export const UPDATE_ADDRESS = /* GraphQL */ `
  mutation UpdateAddress($id: ID!, $input: UpdateAddressInput!) {
    updateAddress(id: $id, input: $input) {
      id
    }
  }
`;

export const DELETE_ADDRESS = /* GraphQL */ `
  mutation DeleteAddress($id: ID!) {
    deleteAddress(id: $id)
  }
`;

export const SET_DEFAULT_ADDRESS = /* GraphQL */ `
  mutation SetDefaultAddress($id: ID!) {
    setDefaultAddress(id: $id) {
      id
      isDefault
    }
  }
`;

export const GET_MY_ORDERS = /* GraphQL */ `
  query GetMyOrders {
    myOrders {
      id
      orderNumber
      status
      grandTotal
      createdAt
    }
  }
`;

export const GET_MY_SESSIONS = /* GraphQL */ `
  query GetMySessions {
    mySessions {
      id
      userAgent
      ipAddress
      createdAt
      expiresAt
    }
  }
`;

export const SUBSCRIBE_NEWSLETTER = /* GraphQL */ `
  mutation SubscribeNewsletter($email: String!) {
    subscribeNewsletter(email: $email)
  }
`;
