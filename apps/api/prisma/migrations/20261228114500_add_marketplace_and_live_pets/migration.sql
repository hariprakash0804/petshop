-- CreateEnum
CREATE TYPE "SellerType" AS ENUM ('PET_SHOP_OWNER', 'REGISTERED_BREEDER', 'AUTHORIZED_RETAILER', 'OTHER_ELIGIBLE');

-- CreateEnum
CREATE TYPE "SellerStatus" AS ENUM ('PENDING', 'UNDER_REVIEW', 'APPROVED', 'REJECTED', 'SUSPENDED', 'EXPIRED');

-- CreateEnum
CREATE TYPE "LivePetStatus" AS ENUM ('DRAFT', 'PENDING_REVIEW', 'APPROVED', 'REJECTED', 'AVAILABLE', 'RESERVED', 'SOLD', 'WITHDRAWN', 'SUSPENDED');

-- CreateEnum
CREATE TYPE "PetGender" AS ENUM ('MALE', 'FEMALE', 'UNKNOWN');

-- CreateEnum
CREATE TYPE "PetPurchaseStatus" AS ENUM ('REQUESTED', 'SELLER_REVIEWING', 'CONFIRMED', 'HANDOVER_SCHEDULED', 'COMPLETED', 'REJECTED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "WelfareReportStatus" AS ENUM ('OPEN', 'UNDER_INVESTIGATION', 'RESOLVED', 'DISMISSED');

-- CreateEnum
CREATE TYPE "PayoutStatus" AS ENUM ('PENDING', 'ELIGIBLE', 'PROCESSING', 'PAID', 'FAILED', 'HELD');

-- AlterEnum
ALTER TYPE "RoleName" ADD VALUE 'SELLER';

-- AlterTable
ALTER TABLE "Product" ADD COLUMN     "sellerId" UUID;

-- CreateTable
CREATE TABLE "SellerProfile" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "sellerName" TEXT NOT NULL,
    "businessName" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "sellerType" "SellerType" NOT NULL,
    "email" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "businessAddress" TEXT NOT NULL,
    "city" TEXT NOT NULL,
    "state" TEXT NOT NULL,
    "postalCode" TEXT NOT NULL,
    "businessRegistrationNo" TEXT,
    "certificateNumber" TEXT NOT NULL,
    "certificateAuthority" TEXT NOT NULL,
    "certificateIssueDate" TIMESTAMP(3) NOT NULL,
    "certificateExpiryDate" TIMESTAMP(3) NOT NULL,
    "welfareDeclarationAccepted" BOOLEAN NOT NULL DEFAULT false,
    "status" "SellerStatus" NOT NULL DEFAULT 'PENDING',
    "canSellProducts" BOOLEAN NOT NULL DEFAULT false,
    "canSellLivePets" BOOLEAN NOT NULL DEFAULT false,
    "commissionRatePercent" DECIMAL(5,2) NOT NULL DEFAULT 10.00,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SellerProfile_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SellerDocument" (
    "id" UUID NOT NULL,
    "sellerId" UUID NOT NULL,
    "documentType" TEXT NOT NULL,
    "documentNumber" TEXT NOT NULL,
    "issuingAuthority" TEXT NOT NULL,
    "issueDate" TIMESTAMP(3) NOT NULL,
    "expiryDate" TIMESTAMP(3),
    "fileUrl" TEXT,
    "verifiedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SellerDocument_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SellerVerification" (
    "id" UUID NOT NULL,
    "sellerId" UUID NOT NULL,
    "status" "SellerStatus" NOT NULL,
    "reviewedById" UUID,
    "notes" TEXT,
    "livePetsApproved" BOOLEAN NOT NULL DEFAULT false,
    "productsApproved" BOOLEAN NOT NULL DEFAULT false,
    "reviewedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SellerVerification_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SellerPayoutAccount" (
    "id" UUID NOT NULL,
    "sellerId" UUID NOT NULL,
    "provider" TEXT NOT NULL DEFAULT 'STRIPE_CONNECT_STUB',
    "tokenizedAccountRef" TEXT NOT NULL,
    "accountHolderName" TEXT NOT NULL,
    "last4" TEXT NOT NULL,
    "isDefault" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SellerPayoutAccount_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SellerOrder" (
    "id" UUID NOT NULL,
    "orderId" UUID NOT NULL,
    "sellerId" UUID NOT NULL,
    "status" "OrderStatus" NOT NULL DEFAULT 'PENDING',
    "grossAmount" DECIMAL(10,2) NOT NULL,
    "commissionAmount" DECIMAL(10,2) NOT NULL,
    "netSellerEarnings" DECIMAL(10,2) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SellerOrder_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SellerOrderItem" (
    "id" UUID NOT NULL,
    "sellerOrderId" UUID NOT NULL,
    "orderItemId" UUID NOT NULL,
    "productNameSnapshot" TEXT NOT NULL,
    "variantNameSnapshot" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,
    "lineTotal" DECIMAL(10,2) NOT NULL,

    CONSTRAINT "SellerOrderItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SellerCommission" (
    "id" UUID NOT NULL,
    "sellerId" UUID NOT NULL,
    "sellerOrderId" UUID NOT NULL,
    "commissionRate" DECIMAL(5,2) NOT NULL,
    "commissionAmount" DECIMAL(10,2) NOT NULL,
    "netEarnings" DECIMAL(10,2) NOT NULL,
    "isEligible" BOOLEAN NOT NULL DEFAULT false,
    "payoutId" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SellerCommission_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Payout" (
    "id" UUID NOT NULL,
    "sellerId" UUID NOT NULL,
    "amount" DECIMAL(10,2) NOT NULL,
    "status" "PayoutStatus" NOT NULL DEFAULT 'PENDING',
    "reference" TEXT,
    "releasedById" UUID,
    "releasedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Payout_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LivePetListing" (
    "id" UUID NOT NULL,
    "sellerId" UUID NOT NULL,
    "petName" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "species" TEXT NOT NULL,
    "breed" TEXT NOT NULL,
    "gender" "PetGender" NOT NULL DEFAULT 'UNKNOWN',
    "dateOfBirth" TIMESTAMP(3),
    "ageWeeks" INTEGER NOT NULL,
    "description" TEXT NOT NULL,
    "imageUrls" JSONB NOT NULL,
    "videoUrl" TEXT,
    "healthStatus" TEXT NOT NULL,
    "veterinaryCertificateRef" TEXT NOT NULL,
    "microchipId" TEXT,
    "locationCity" TEXT NOT NULL,
    "locationState" TEXT NOT NULL,
    "askingPrice" DECIMAL(10,2) NOT NULL,
    "isPregnant" BOOLEAN NOT NULL DEFAULT false,
    "isDiseased" BOOLEAN NOT NULL DEFAULT false,
    "welfareDeclarationAccepted" BOOLEAN NOT NULL DEFAULT false,
    "status" "LivePetStatus" NOT NULL DEFAULT 'DRAFT',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LivePetListing_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PetHealthRecord" (
    "id" UUID NOT NULL,
    "listingId" UUID NOT NULL,
    "vetName" TEXT NOT NULL,
    "clinicName" TEXT NOT NULL,
    "checkupDate" TIMESTAMP(3) NOT NULL,
    "summary" TEXT NOT NULL,
    "dewormed" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PetHealthRecord_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PetVaccinationRecord" (
    "id" UUID NOT NULL,
    "listingId" UUID NOT NULL,
    "vaccineName" TEXT NOT NULL,
    "doseNumber" INTEGER NOT NULL DEFAULT 1,
    "administered" TIMESTAMP(3) NOT NULL,
    "nextDueDate" TIMESTAMP(3),
    "vetRef" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PetVaccinationRecord_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PetEnquiry" (
    "id" UUID NOT NULL,
    "listingId" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "message" TEXT NOT NULL,
    "phone" TEXT,
    "reply" TEXT,
    "repliedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PetEnquiry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PetPurchaseRequest" (
    "id" UUID NOT NULL,
    "listingId" UUID NOT NULL,
    "buyerId" UUID NOT NULL,
    "suitabilityNotes" TEXT NOT NULL,
    "proposedHandoverCity" TEXT NOT NULL,
    "status" "PetPurchaseStatus" NOT NULL DEFAULT 'REQUESTED',
    "depositAmount" DECIMAL(10,2),
    "bookingRef" TEXT,
    "sellerNotes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PetPurchaseRequest_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PetHandover" (
    "id" UUID NOT NULL,
    "purchaseRequestId" UUID NOT NULL,
    "handoverLocation" TEXT NOT NULL,
    "scheduledAt" TIMESTAMP(3) NOT NULL,
    "confirmedBySellerAt" TIMESTAMP(3),
    "confirmedByCustomerAt" TIMESTAMP(3),
    "handoverNotes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PetHandover_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PetOwnershipRecord" (
    "id" UUID NOT NULL,
    "listingId" UUID NOT NULL,
    "sellerId" UUID NOT NULL,
    "buyerId" UUID NOT NULL,
    "microchipId" TEXT,
    "certificateNumber" TEXT NOT NULL,
    "transferredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PetOwnershipRecord_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PetListingModeration" (
    "id" UUID NOT NULL,
    "listingId" UUID NOT NULL,
    "moderatorId" UUID NOT NULL,
    "action" TEXT NOT NULL,
    "reason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PetListingModeration_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PetWelfareReport" (
    "id" UUID NOT NULL,
    "listingId" UUID NOT NULL,
    "reporterId" UUID NOT NULL,
    "reason" TEXT NOT NULL,
    "details" TEXT NOT NULL,
    "status" "WelfareReportStatus" NOT NULL DEFAULT 'OPEN',
    "reviewedById" UUID,
    "resolutionNote" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PetWelfareReport_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SellerReview" (
    "id" UUID NOT NULL,
    "sellerId" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "rating" INTEGER NOT NULL,
    "comment" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SellerReview_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "SellerProfile_userId_key" ON "SellerProfile"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "SellerProfile_slug_key" ON "SellerProfile"("slug");

-- CreateIndex
CREATE INDEX "SellerProfile_status_idx" ON "SellerProfile"("status");

-- CreateIndex
CREATE INDEX "SellerProfile_state_city_idx" ON "SellerProfile"("state", "city");

-- CreateIndex
CREATE INDEX "SellerProfile_certificateExpiryDate_idx" ON "SellerProfile"("certificateExpiryDate");

-- CreateIndex
CREATE INDEX "SellerDocument_sellerId_idx" ON "SellerDocument"("sellerId");

-- CreateIndex
CREATE INDEX "SellerVerification_sellerId_reviewedAt_idx" ON "SellerVerification"("sellerId", "reviewedAt");

-- CreateIndex
CREATE INDEX "SellerPayoutAccount_sellerId_idx" ON "SellerPayoutAccount"("sellerId");

-- CreateIndex
CREATE INDEX "SellerOrder_sellerId_status_idx" ON "SellerOrder"("sellerId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "SellerOrder_orderId_sellerId_key" ON "SellerOrder"("orderId", "sellerId");

-- CreateIndex
CREATE INDEX "SellerOrderItem_sellerOrderId_idx" ON "SellerOrderItem"("sellerOrderId");

-- CreateIndex
CREATE UNIQUE INDEX "SellerCommission_sellerOrderId_key" ON "SellerCommission"("sellerOrderId");

-- CreateIndex
CREATE INDEX "SellerCommission_sellerId_isEligible_idx" ON "SellerCommission"("sellerId", "isEligible");

-- CreateIndex
CREATE INDEX "Payout_sellerId_status_idx" ON "Payout"("sellerId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "LivePetListing_slug_key" ON "LivePetListing"("slug");

-- CreateIndex
CREATE INDEX "LivePetListing_sellerId_status_idx" ON "LivePetListing"("sellerId", "status");

-- CreateIndex
CREATE INDEX "LivePetListing_species_status_idx" ON "LivePetListing"("species", "status");

-- CreateIndex
CREATE INDEX "LivePetListing_locationState_locationCity_idx" ON "LivePetListing"("locationState", "locationCity");

-- CreateIndex
CREATE INDEX "LivePetListing_askingPrice_idx" ON "LivePetListing"("askingPrice");

-- CreateIndex
CREATE INDEX "PetHealthRecord_listingId_idx" ON "PetHealthRecord"("listingId");

-- CreateIndex
CREATE INDEX "PetVaccinationRecord_listingId_idx" ON "PetVaccinationRecord"("listingId");

-- CreateIndex
CREATE INDEX "PetEnquiry_listingId_idx" ON "PetEnquiry"("listingId");

-- CreateIndex
CREATE INDEX "PetEnquiry_userId_idx" ON "PetEnquiry"("userId");

-- CreateIndex
CREATE INDEX "PetPurchaseRequest_listingId_status_idx" ON "PetPurchaseRequest"("listingId", "status");

-- CreateIndex
CREATE INDEX "PetPurchaseRequest_buyerId_idx" ON "PetPurchaseRequest"("buyerId");

-- CreateIndex
CREATE UNIQUE INDEX "PetHandover_purchaseRequestId_key" ON "PetHandover"("purchaseRequestId");

-- CreateIndex
CREATE UNIQUE INDEX "PetOwnershipRecord_listingId_key" ON "PetOwnershipRecord"("listingId");

-- CreateIndex
CREATE INDEX "PetOwnershipRecord_sellerId_idx" ON "PetOwnershipRecord"("sellerId");

-- CreateIndex
CREATE INDEX "PetOwnershipRecord_buyerId_idx" ON "PetOwnershipRecord"("buyerId");

-- CreateIndex
CREATE INDEX "PetListingModeration_listingId_createdAt_idx" ON "PetListingModeration"("listingId", "createdAt");

-- CreateIndex
CREATE INDEX "PetWelfareReport_listingId_status_idx" ON "PetWelfareReport"("listingId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "SellerReview_sellerId_userId_key" ON "SellerReview"("sellerId", "userId");

-- AddForeignKey
ALTER TABLE "Product" ADD CONSTRAINT "Product_sellerId_fkey" FOREIGN KEY ("sellerId") REFERENCES "SellerProfile"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SellerProfile" ADD CONSTRAINT "SellerProfile_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SellerDocument" ADD CONSTRAINT "SellerDocument_sellerId_fkey" FOREIGN KEY ("sellerId") REFERENCES "SellerProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SellerVerification" ADD CONSTRAINT "SellerVerification_sellerId_fkey" FOREIGN KEY ("sellerId") REFERENCES "SellerProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SellerPayoutAccount" ADD CONSTRAINT "SellerPayoutAccount_sellerId_fkey" FOREIGN KEY ("sellerId") REFERENCES "SellerProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SellerOrder" ADD CONSTRAINT "SellerOrder_sellerId_fkey" FOREIGN KEY ("sellerId") REFERENCES "SellerProfile"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SellerOrderItem" ADD CONSTRAINT "SellerOrderItem_sellerOrderId_fkey" FOREIGN KEY ("sellerOrderId") REFERENCES "SellerOrder"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SellerCommission" ADD CONSTRAINT "SellerCommission_sellerId_fkey" FOREIGN KEY ("sellerId") REFERENCES "SellerProfile"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SellerCommission" ADD CONSTRAINT "SellerCommission_sellerOrderId_fkey" FOREIGN KEY ("sellerOrderId") REFERENCES "SellerOrder"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SellerCommission" ADD CONSTRAINT "SellerCommission_payoutId_fkey" FOREIGN KEY ("payoutId") REFERENCES "Payout"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Payout" ADD CONSTRAINT "Payout_sellerId_fkey" FOREIGN KEY ("sellerId") REFERENCES "SellerProfile"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LivePetListing" ADD CONSTRAINT "LivePetListing_sellerId_fkey" FOREIGN KEY ("sellerId") REFERENCES "SellerProfile"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PetHealthRecord" ADD CONSTRAINT "PetHealthRecord_listingId_fkey" FOREIGN KEY ("listingId") REFERENCES "LivePetListing"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PetVaccinationRecord" ADD CONSTRAINT "PetVaccinationRecord_listingId_fkey" FOREIGN KEY ("listingId") REFERENCES "LivePetListing"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PetEnquiry" ADD CONSTRAINT "PetEnquiry_listingId_fkey" FOREIGN KEY ("listingId") REFERENCES "LivePetListing"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PetEnquiry" ADD CONSTRAINT "PetEnquiry_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PetPurchaseRequest" ADD CONSTRAINT "PetPurchaseRequest_listingId_fkey" FOREIGN KEY ("listingId") REFERENCES "LivePetListing"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PetPurchaseRequest" ADD CONSTRAINT "PetPurchaseRequest_buyerId_fkey" FOREIGN KEY ("buyerId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PetHandover" ADD CONSTRAINT "PetHandover_purchaseRequestId_fkey" FOREIGN KEY ("purchaseRequestId") REFERENCES "PetPurchaseRequest"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PetOwnershipRecord" ADD CONSTRAINT "PetOwnershipRecord_listingId_fkey" FOREIGN KEY ("listingId") REFERENCES "LivePetListing"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PetOwnershipRecord" ADD CONSTRAINT "PetOwnershipRecord_sellerId_fkey" FOREIGN KEY ("sellerId") REFERENCES "SellerProfile"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PetOwnershipRecord" ADD CONSTRAINT "PetOwnershipRecord_buyerId_fkey" FOREIGN KEY ("buyerId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PetListingModeration" ADD CONSTRAINT "PetListingModeration_listingId_fkey" FOREIGN KEY ("listingId") REFERENCES "LivePetListing"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PetWelfareReport" ADD CONSTRAINT "PetWelfareReport_listingId_fkey" FOREIGN KEY ("listingId") REFERENCES "LivePetListing"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PetWelfareReport" ADD CONSTRAINT "PetWelfareReport_reporterId_fkey" FOREIGN KEY ("reporterId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SellerReview" ADD CONSTRAINT "SellerReview_sellerId_fkey" FOREIGN KEY ("sellerId") REFERENCES "SellerProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SellerReview" ADD CONSTRAINT "SellerReview_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
