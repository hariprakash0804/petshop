import { z } from 'zod';
import { indianMobileRegex } from '../constants/india';

export const AddressTypeEnum = z.enum(['HOME', 'WORK', 'OTHER']);

export const phoneRegex = /^[+]?[0-9\s-]{8,16}$/;
export const indianPinRegex = /^[1-9][0-9]{5}$/;

export const addressSchema = z
  .object({
    label: z.string().trim().max(40).optional().nullable(),
    addressType: AddressTypeEnum.default('HOME'),
    recipient: z.string().trim().min(2, 'Full name is required').max(80),
    phone: z.string().trim().regex(phoneRegex, 'Enter a valid phone number'),
    streetLine1: z.string().trim().min(4, 'Address line 1 is required').max(150),
    streetLine2: z.string().trim().max(150).optional().nullable(),
    landmark: z.string().trim().max(100).optional().nullable(),
    locality: z.string().trim().max(80).optional().nullable(),
    city: z.string().trim().min(2, 'City is required').max(80),
    state: z.string().trim().min(2, 'State is required').max(80),
    postalCode: z.string().trim().min(4, 'Postal code is required').max(12),
    country: z.string().trim().min(2).max(2).toUpperCase().default('IN'),
    isDefault: z.boolean().default(false),
    isDefaultBilling: z.boolean().default(false),
  })
  .superRefine((data, ctx) => {
    if (data.country === 'IN') {
      if (!indianPinRegex.test(data.postalCode)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['postalCode'],
          message: 'Indian PIN code must be 6 digits (cannot start with 0)',
        });
      }
      if (!indianMobileRegex.test(data.phone)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['phone'],
          message: 'Enter a valid 10-digit Indian mobile number (with optional +91)',
        });
      }
    }
  });

export const updateAddressSchema = z.object({
  label: z.string().trim().max(40).optional().nullable(),
  addressType: AddressTypeEnum.optional(),
  recipient: z.string().trim().min(2).max(80).optional(),
  phone: z.string().trim().regex(phoneRegex, 'Enter a valid phone number').optional(),
  streetLine1: z.string().trim().min(4).max(150).optional(),
  streetLine2: z.string().trim().max(150).optional().nullable(),
  landmark: z.string().trim().max(100).optional().nullable(),
  locality: z.string().trim().max(80).optional().nullable(),
  city: z.string().trim().min(2).max(80).optional(),
  state: z.string().trim().min(2).max(80).optional(),
  postalCode: z.string().trim().min(4).max(12).optional(),
  country: z.string().trim().min(2).max(2).toUpperCase().optional(),
  isDefault: z.boolean().optional(),
  isDefaultBilling: z.boolean().optional(),
});

export const updateProfileSchema = z.object({
  firstName: z.string().trim().min(1, 'First name is required').max(50),
  lastName: z.string().trim().min(1, 'Last name is required').max(50),
  phone: z
    .string()
    .trim()
    .regex(phoneRegex, 'Enter a valid phone number')
    .optional()
    .nullable()
    .or(z.literal('')),
  avatarUrl: z.string().trim().max(500).optional().nullable(),
});

export const cartItemInputSchema = z.object({
  variantId: z.string().uuid('Invalid product variant'),
  quantity: z.coerce.number().int().min(1, 'Quantity must be at least 1').max(50),
});

export const guestCartMergeItemSchema = z.object({
  variantId: z.string().uuid(),
  quantity: z.coerce.number().int().min(1).max(50),
});

export const newsletterSchema = z.object({
  email: z.string().trim().email('Enter a valid email address').toLowerCase(),
});

export type AddressInput = z.infer<typeof addressSchema>;
export type UpdateAddressInput = z.infer<typeof updateAddressSchema>;
export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;
export type CartItemInput = z.infer<typeof cartItemInputSchema>;
export type GuestCartMergeItem = z.infer<typeof guestCartMergeItemSchema>;
export type NewsletterInput = z.infer<typeof newsletterSchema>;
