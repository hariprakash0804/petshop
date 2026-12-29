-- AlterTable
ALTER TABLE "NotificationDelivery" ADD COLUMN     "claimExpiresAt" TIMESTAMP(3),
ADD COLUMN     "claimToken" TEXT;
