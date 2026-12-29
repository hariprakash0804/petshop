import { z } from 'zod';

export const ShippingMethodEnum = z.enum(['STANDARD', 'EXPRESS']);
export type ShippingMethod = z.infer<typeof ShippingMethodEnum>;

export const createCouponSchema = z.object({
  code: z
    .string()
    .trim()
    .min(3, 'Coupon code must be at least 3 characters')
    .max(32)
    .toUpperCase(),
  description: z.string().trim().max(300).optional().nullable(),
  discountType: z.enum(['PERCENTAGE', 'FIXED']),
  discountValue: z.coerce.number().positive('Discount value must be greater than 0'),
  minOrderValue: z.coerce.number().nonnegative().optional().nullable(),
  maxDiscount: z.coerce.number().positive().optional().nullable(),
  usageLimit: z.coerce.number().int().positive().optional().nullable(),
  perCustomerLimit: z.coerce.number().int().positive().optional().nullable(),
  startsAt: z.string().datetime().optional().nullable(),
  expiresAt: z.string().datetime().optional().nullable(),
  isActive: z.boolean().default(true),
});

export const updateCouponSchema = createCouponSchema.partial();

export const placeOrderSchema = z.object({
  addressId: z.string().uuid('Valid delivery address is required'),
  shippingMethod: ShippingMethodEnum.default('STANDARD'),
  paymentMethod: z.enum(['COD', 'STRIPE_STUB', 'RAZORPAY']).default('COD'),
  couponCode: z.string().trim().toUpperCase().optional().nullable(),
  idempotencyKey: z.string().trim().min(8).max(128),
  notes: z.string().trim().max(500).optional().nullable(),
});

export const cancelOrderSchema = z.object({
  orderId: z.string().uuid(),
  reason: z.string().trim().min(3, 'Cancellation reason is required').max(300),
});

export const requestReturnSchema = z.object({
  orderId: z.string().uuid(),
  reason: z.string().trim().min(3, 'Return reason is required').max(120),
  description: z.string().trim().max(1000).optional().nullable(),
});

export type CreateCouponInput = z.infer<typeof createCouponSchema>;
export type UpdateCouponInput = z.infer<typeof updateCouponSchema>;
export type PlaceOrderInput = z.infer<typeof placeOrderSchema>;
export type CancelOrderInput = z.infer<typeof cancelOrderSchema>;
export type RequestReturnInput = z.infer<typeof requestReturnSchema>;
