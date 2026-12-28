-- AlterTable
ALTER TABLE "Product" ADD COLUMN     "approvalStatus" TEXT NOT NULL DEFAULT 'APPROVED';

-- CreateTable
CREATE TABLE "PlatformSetting" (
    "id" UUID NOT NULL,
    "key" TEXT NOT NULL,
    "value" JSONB NOT NULL,
    "updatedById" UUID,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PlatformSetting_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LowStockAlert" (
    "id" UUID NOT NULL,
    "inventoryId" UUID NOT NULL,
    "variantId" UUID NOT NULL,
    "threshold" INTEGER NOT NULL,
    "currentQuantity" INTEGER NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'OPEN',
    "acknowledgedById" UUID,
    "resolvedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LowStockAlert_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "PlatformSetting_key_key" ON "PlatformSetting"("key");

-- CreateIndex
CREATE INDEX "LowStockAlert_status_createdAt_idx" ON "LowStockAlert"("status", "createdAt");

-- CreateIndex
CREATE INDEX "LowStockAlert_variantId_idx" ON "LowStockAlert"("variantId");
