import { z } from 'zod';

export const createReviewSchema = z.object({
  productId: z.string().uuid(),
  rating: z.coerce.number().int().min(1).max(5),
  title: z.string().trim().max(120).optional().nullable(),
  comment: z.string().trim().min(5, 'Review must be at least 5 characters').max(2000),
  imageUrls: z.array(z.string().trim().min(1)).max(5).optional(),
});

export const updateReviewSchema = z.object({
  rating: z.coerce.number().int().min(1).max(5).optional(),
  title: z.string().trim().max(120).optional().nullable(),
  comment: z.string().trim().min(5).max(2000).optional(),
});

export const sendMessageSchema = z.object({
  conversationId: z.string().uuid().optional(),
  recipientUserId: z.string().uuid().optional(),
  contextType: z.enum(['PRODUCT', 'ORDER', 'PET_LISTING', 'PET_ENQUIRY']).default('PRODUCT'),
  contextId: z.string().trim().max(100).optional().nullable(),
  body: z.string().trim().min(1, 'Message cannot be empty').max(2000),
});

export const createSupportTicketSchema = z.object({
  category: z.enum([
    'ORDERS',
    'PAYMENTS',
    'RETURNS',
    'PRODUCTS',
    'SELLER_DISPUTES',
    'PET_WELFARE',
    'ACCOUNT_ISSUES',
    'OTHER',
  ]),
  subject: z.string().trim().min(4, 'Subject is required').max(150),
  description: z.string().trim().min(10, 'Description must be at least 10 characters').max(3000),
  attachmentUrls: z.array(z.string().trim().min(1)).max(5).optional(),
});

export const createBannerSchema = z.object({
  title: z.string().trim().min(2).max(120),
  subtitle: z.string().trim().max(250).optional().nullable(),
  imageUrl: z.string().trim().min(1).max(500),
  mobileImageUrl: z.string().trim().max(500).optional().nullable(),
  ctaText: z.string().trim().max(60).optional().nullable(),
  linkUrl: z
    .string()
    .trim()
    .max(500)
    .refine(
      (val) => !val || val.startsWith('/') || val.startsWith('https://'),
      'Destination must be a relative path or HTTPS URL',
    )
    .optional()
    .nullable(),
  placement: z.string().trim().default('HOME_HERO'),
  sortOrder: z.coerce.number().int().min(0).default(0),
  isActive: z.boolean().default(true),
  startsAt: z.string().datetime().optional().nullable(),
  endsAt: z.string().datetime().optional().nullable(),
});

export type CreateReviewInput = z.infer<typeof createReviewSchema>;
export type UpdateReviewInput = z.infer<typeof updateReviewSchema>;
export type SendMessageInput = z.infer<typeof sendMessageSchema>;
export type CreateSupportTicketInput = z.infer<typeof createSupportTicketSchema>;
export type CreateBannerInput = z.infer<typeof createBannerSchema>;
