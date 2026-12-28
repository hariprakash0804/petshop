import { ShippingMethod } from '@petshop/shared';
import { couponService } from '../coupons/coupon.service';
import { shippingService, ShippingQuote } from '../shipping/shipping.service';

export interface PricableItemInput {
  variantId: string;
  productName: string;
  variantName: string;
  sku: string;
  originalUnitPrice: number;
  effectiveUnitPrice: number;
  quantity: number;
}

export interface PriceBreakdown {
  subtotal: number;
  itemDiscountTotal: number;
  couponDiscountTotal: number;
  discountTotal: number;
  taxTotal: number;
  shippingTotal: number;
  grandTotal: number;
  appliedCouponCode: string | null;
  appliedCouponId: string | null;
  shippingQuote: ShippingQuote;
}

const TAX_RATE = 0.08; // 8% tax rate on post-discount taxable subtotal

function toCents(amount: number): number {
  return Math.round(amount * 100);
}

function fromCents(cents: number): number {
  return Number((cents / 100).toFixed(2));
}

export class PricingService {
  async calculateCheckoutPricing(params: {
    userId: string;
    items: PricableItemInput[];
    shippingMethod: ShippingMethod;
    couponCode?: string | null;
  }): Promise<PriceBreakdown> {
    let subtotalCents = 0;
    let itemDiscountCents = 0;

    for (const item of params.items) {
      const origCents = toCents(item.originalUnitPrice);
      const effCents = toCents(item.effectiveUnitPrice);
      subtotalCents += origCents * item.quantity;
      itemDiscountCents += Math.max(0, origCents - effCents) * item.quantity;
    }

    const netAfterItemCents = Math.max(0, subtotalCents - itemDiscountCents);

    let couponDiscountCents = 0;
    let appliedCouponCode: string | null = null;
    let appliedCouponId: string | null = null;

    if (params.couponCode && params.couponCode.trim().length > 0) {
      const couponResult = await couponService.validateCouponForUser(
        params.couponCode,
        params.userId,
        fromCents(netAfterItemCents),
      );
      couponDiscountCents = toCents(couponResult.discountAmount);
      appliedCouponCode = couponResult.code;
      appliedCouponId = couponResult.couponId;
    }

    const taxableCents = Math.max(0, netAfterItemCents - couponDiscountCents);
    const taxCents = Math.round(taxableCents * TAX_RATE);

    const shippingQuote = shippingService.calculateShipping(
      params.shippingMethod,
      fromCents(netAfterItemCents),
    );
    const shippingCents = toCents(shippingQuote.fee);

    const grandTotalCents = taxableCents + taxCents + shippingCents;

    return {
      subtotal: fromCents(subtotalCents),
      itemDiscountTotal: fromCents(itemDiscountCents),
      couponDiscountTotal: fromCents(couponDiscountCents),
      discountTotal: fromCents(itemDiscountCents + couponDiscountCents),
      taxTotal: fromCents(taxCents),
      shippingTotal: fromCents(shippingCents),
      grandTotal: fromCents(grandTotalCents),
      appliedCouponCode,
      appliedCouponId,
      shippingQuote,
    };
  }
}

export const pricingService = new PricingService();
