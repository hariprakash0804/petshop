import { ShippingMethod } from '@petshop/shared';
import { AppError } from '../../common/errors';

export interface ShippingPolicyConfig {
  freeShippingThreshold: number;
  standardFee: number;
  expressFee: number;
}

export interface ShippingQuote {
  method: ShippingMethod;
  label: string;
  fee: number;
  estimatedDays: string;
}

const DEFAULT_SHIPPING_POLICY: ShippingPolicyConfig = {
  freeShippingThreshold: 49,
  standardFee: 5.99,
  expressFee: 14.99,
};

export class ShippingService {
  constructor(private readonly policy: ShippingPolicyConfig = DEFAULT_SHIPPING_POLICY) {}

  calculateShipping(method: ShippingMethod, netSubtotal: number): ShippingQuote {
    if (netSubtotal <= 0) {
      return {
        method,
        label: method === 'EXPRESS' ? 'Express Delivery' : 'Standard Delivery',
        fee: 0,
        estimatedDays: method === 'EXPRESS' ? '1-2 business days' : '3-5 business days',
      };
    }

    if (method === 'EXPRESS') {
      return {
        method: 'EXPRESS',
        label: 'Express Delivery',
        fee: this.policy.expressFee,
        estimatedDays: '1-2 business days',
      };
    }

    const fee =
      netSubtotal >= this.policy.freeShippingThreshold ? 0 : this.policy.standardFee;

    return {
      method: 'STANDARD',
      label: fee === 0 ? 'Standard Delivery (Free)' : 'Standard Delivery',
      fee,
      estimatedDays: '3-5 business days',
    };
  }

  validateAddress(address: {
    recipient?: string | null;
    phone?: string | null;
    streetLine1?: string | null;
    city?: string | null;
    state?: string | null;
    postalCode?: string | null;
    country?: string | null;
  }): void {
    if (
      !address.recipient ||
      !address.phone ||
      !address.streetLine1 ||
      !address.city ||
      !address.state ||
      !address.postalCode ||
      !address.country
    ) {
      throw new AppError('Incomplete delivery address', 'BAD_USER_INPUT');
    }
  }
}

export const shippingService = new ShippingService();
