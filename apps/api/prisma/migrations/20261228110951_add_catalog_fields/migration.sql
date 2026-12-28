-- AlterTable
ALTER TABLE "Product" ADD COLUMN     "shortDescription" TEXT;

-- AlterTable
ALTER TABLE "ProductVariant" ADD COLUMN     "attributes" JSONB;
