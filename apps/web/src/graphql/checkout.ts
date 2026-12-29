export const PREVIEW_CHECKOUT = /* GraphQL */ `
  query PreviewCheckout($shippingMethod: ShippingMethod = STANDARD, $couponCode: String) {
    previewCheckout(shippingMethod: $shippingMethod, couponCode: $couponCode) {
      subtotal
      itemDiscountTotal
      couponDiscountTotal
      discountTotal
      taxTotal
      shippingTotal
      grandTotal
      appliedCouponCode
      shippingQuote {
        method
        label
        fee
        estimatedDays
      }
    }
  }
`;

export const AVAILABLE_COUPONS = /* GraphQL */ `
  query AvailableCoupons {
    availableCoupons {
      id
      code
      description
      discountType
      discountValue
      minOrderValue
      maxDiscount
      expiresAt
      isActive
    }
  }
`;

export const ORDER_FIELDS = /* GraphQL */ `
  fragment OrderFields on Order {
    id
    orderNumber
    status
    subtotal
    discountTotal
    shippingTotal
    taxTotal
    grandTotal
    shippingMethod
    paymentMethod
    shippingAddressJson
    notes
    createdAt
    user {
      id
      email
      firstName
      lastName
    }
    items {
      id
      variantId
      productNameSnapshot
      variantNameSnapshot
      skuSnapshot
      originalUnitPrice
      unitPrice
      discountAmount
      quantity
      lineTotal
    }
    statusHistory {
      id
      fromStatus
      toStatus
      note
      createdAt
    }
    payments {
      id
      provider
      status
      amount
      transactionRef
    }
    returnRequests {
      id
      reason
      description
      status
      refundStatus
      refundAmount
      inventoryRestored
      resolutionNote
      createdAt
    }
  }
`;

export const PLACE_ORDER = /* GraphQL */ `
  ${ORDER_FIELDS}
  mutation PlaceOrder($input: PlaceOrderInput!) {
    placeOrder(input: $input) {
      ...OrderFields
    }
  }
`;

export const GET_MY_ORDER = /* GraphQL */ `
  ${ORDER_FIELDS}
  query GetMyOrder($id: ID!) {
    myOrder(id: $id) {
      ...OrderFields
    }
  }
`;

export const CANCEL_ORDER = /* GraphQL */ `
  ${ORDER_FIELDS}
  mutation CancelOrder($orderId: ID!, $reason: String!) {
    cancelOrder(orderId: $orderId, reason: $reason) {
      ...OrderFields
    }
  }
`;

export const REQUEST_RETURN = /* GraphQL */ `
  mutation RequestReturn($input: RequestReturnInput!) {
    requestReturn(input: $input) {
      id
      status
      reason
    }
  }
`;

export const ADMIN_ORDERS = /* GraphQL */ `
  ${ORDER_FIELDS}
  query AdminOrders($filter: AdminOrderFilterInput) {
    adminOrders(filter: $filter) {
      ...OrderFields
    }
  }
`;

export const UPDATE_ORDER_STATUS = /* GraphQL */ `
  ${ORDER_FIELDS}
  mutation UpdateOrderStatus($orderId: ID!, $status: OrderStatus!, $note: String) {
    updateOrderStatus(orderId: $orderId, status: $status, note: $note) {
      ...OrderFields
    }
  }
`;

export const APPROVE_RETURN = /* GraphQL */ `
  mutation ApproveReturn($returnRequestId: ID!, $note: String, $restoreInventory: Boolean = true) {
    approveReturn(returnRequestId: $returnRequestId, note: $note, restoreInventory: $restoreInventory) {
      id
      status
      refundStatus
      inventoryRestored
    }
  }
`;

export const REJECT_RETURN = /* GraphQL */ `
  mutation RejectReturn($returnRequestId: ID!, $note: String!) {
    rejectReturn(returnRequestId: $returnRequestId, note: $note) {
      id
      status
    }
  }
`;

export const CREATE_COUPON = /* GraphQL */ `
  mutation CreateCoupon($input: CreateCouponInput!) {
    createCoupon(input: $input) {
      id
      code
    }
  }
`;

export const DEACTIVATE_COUPON = /* GraphQL */ `
  mutation DeactivateCoupon($id: ID!) {
    deactivateCoupon(id: $id) {
      id
      isActive
    }
  }
`;

export const GET_INVENTORY_TRANSACTIONS = /* GraphQL */ `
  query InventoryTransactions($limit: Int = 50) {
    inventoryTransactions(limit: $limit) {
      id
      type
      quantityDelta
      referenceId
      note
      createdAt
      productName
      variantName
      sku
    }
  }
`;

export const CREATE_RAZORPAY_ORDER = /* GraphQL */ `
  mutation CreateRazorpayOrder($orderId: ID!) {
    createRazorpayOrder(orderId: $orderId) {
      keyId
      providerOrderId
      amountPaise
      currency
      orderId
      orderNumber
    }
  }
`;

export const VERIFY_RAZORPAY_PAYMENT = /* GraphQL */ `
  mutation VerifyRazorpayPayment($input: VerifyRazorpayPaymentInput!) {
    verifyRazorpayPayment(input: $input) {
      id
      orderNumber
      status
    }
  }
`;
