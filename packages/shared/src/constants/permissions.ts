export const PermissionKey = {
  USER_MANAGE: 'user:manage',
  PRODUCT_MANAGE: 'product:manage',
  CATEGORY_MANAGE: 'category:manage',
  BRAND_MANAGE: 'brand:manage',
  ORDER_MANAGE: 'order:manage',
  INVENTORY_MANAGE: 'inventory:manage',
  COUPON_MANAGE: 'coupon:manage',
  REVIEW_MANAGE: 'review:manage',
  ANALYTICS_READ: 'analytics:read',
  ROLE_MANAGE: 'role:manage',
  AUDIT_LOG_READ: 'audit_log:read',
  SELLER_MANAGE: 'seller:manage',
  PET_LISTING_MODERATE: 'pet_listing:moderate',
  WELFARE_REPORT_REVIEW: 'welfare_report:review',
  PAYOUT_MANAGE: 'payout:manage',
} as const;

export type PermissionKey = (typeof PermissionKey)[keyof typeof PermissionKey];
