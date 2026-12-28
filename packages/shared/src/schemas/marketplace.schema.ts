import { z } from 'zod';
import { phoneRegex } from './customer.schema';

export const SellerTypeEnum = z.enum([
  'PET_SHOP_OWNER',
  'REGISTERED_BREEDER',
  'AUTHORIZED_RETAILER',
  'OTHER_ELIGIBLE',
]);

export const PetGenderEnum = z.enum(['MALE', 'FEMALE', 'UNKNOWN']);

export const registerSellerSchema = z.object({
  sellerName: z.string().trim().min(2, 'Seller name is required').max(80),
  businessName: z.string().trim().min(2, 'Business name is required').max(120),
  sellerType: SellerTypeEnum,
  email: z.string().trim().email('Valid business email is required').toLowerCase(),
  phone: z.string().trim().regex(phoneRegex, 'Valid phone number is required'),
  businessAddress: z.string().trim().min(5, 'Business address is required').max(250),
  city: z.string().trim().min(2, 'City is required').max(80),
  state: z.string().trim().min(2, 'State is required').max(80),
  postalCode: z.string().trim().min(4, 'Postal code is required').max(12),
  businessRegistrationNo: z.string().trim().max(80).optional().nullable(),
  certificateNumber: z.string().trim().min(3, 'Certificate number is required').max(80),
  certificateAuthority: z.string().trim().min(2, 'Issuing authority is required').max(120),
  certificateIssueDate: z.string().min(1, 'Issue date is required'),
  certificateExpiryDate: z.string().min(1, 'Expiry date is required'),
  welfareDeclarationAccepted: z.literal(true, {
    errorMap: () => ({ message: 'You must accept the animal welfare declaration' }),
  }),
});

export const updateSellerProfileSchema = registerSellerSchema.partial();

export const createPetListingSchema = z.object({
  petName: z.string().trim().min(1, 'Pet name is required').max(80),
  species: z.string().trim().min(2, 'Species is required').max(50),
  breed: z.string().trim().min(2, 'Breed is required').max(80),
  gender: PetGenderEnum.default('UNKNOWN'),
  dateOfBirth: z.string().optional().nullable(),
  ageWeeks: z.coerce.number().int().min(0).max(1500),
  description: z.string().trim().min(15, 'Provide a detailed description (min 15 chars)').max(4000),
  imageUrls: z.array(z.string().trim().min(1)).min(1, 'At least one photo is required').max(8),
  videoUrl: z.string().trim().optional().nullable(),
  healthStatus: z.string().trim().min(3, 'Health status is required').max(200),
  veterinaryCertificateRef: z.string().trim().min(3, 'Veterinary certificate reference is required').max(120),
  microchipId: z.string().trim().max(80).optional().nullable(),
  locationCity: z.string().trim().min(2, 'City is required').max(80),
  locationState: z.string().trim().min(2, 'State is required').max(80),
  askingPrice: z.coerce.number().positive('Asking price must be greater than 0'),
  isPregnant: z.boolean().default(false),
  isDiseased: z.boolean().default(false),
  welfareDeclarationAccepted: z.literal(true, {
    errorMap: () => ({ message: 'Seller welfare declaration is mandatory' }),
  }),
});

export const updatePetListingSchema = createPetListingSchema.partial();

export const submitPetEnquirySchema = z.object({
  listingId: z.string().uuid(),
  message: z.string().trim().min(5, 'Message must be at least 5 characters').max(1000),
  phone: z.string().trim().regex(phoneRegex, 'Valid phone number is required').optional().nullable(),
});

export const createPetPurchaseRequestSchema = z.object({
  listingId: z.string().uuid(),
  suitabilityNotes: z
    .string()
    .trim()
    .min(10, 'Please describe your home/care readiness (min 10 chars)')
    .max(1500),
  proposedHandoverCity: z.string().trim().min(2).max(80),
});

export const reportPetListingSchema = z.object({
  listingId: z.string().uuid(),
  reason: z.string().trim().min(3, 'Reason is required').max(120),
  details: z.string().trim().min(10, 'Please provide details').max(1500),
});

export type RegisterSellerInput = z.infer<typeof registerSellerSchema>;
export type UpdateSellerProfileInput = z.infer<typeof updateSellerProfileSchema>;
export type CreatePetListingInput = z.infer<typeof createPetListingSchema>;
export type UpdatePetListingInput = z.infer<typeof updatePetListingSchema>;
export type SubmitPetEnquiryInput = z.infer<typeof submitPetEnquirySchema>;
export type CreatePetPurchaseRequestInput = z.infer<typeof createPetPurchaseRequestSchema>;
export type ReportPetListingInput = z.infer<typeof reportPetListingSchema>;
