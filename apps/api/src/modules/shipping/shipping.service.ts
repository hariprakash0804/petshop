import { Prisma } from '@prisma/client';
import { PermissionKey, ShippingMethod } from '@petshop/shared';
import { z } from 'zod';
import { prisma } from '../../database/prisma';
import { AppError } from '../../common/errors';
import { AuthUser, requirePermission } from '../../common/rbac';

export interface ShippingPolicyConfig {
  freeShippingThreshold: number;
  standardFee: number;
  expressFee: number;
}

export interface ShippingQuote {
  method: ShippingMethod;
  label: string;
  fee: number;
  handlingFee?: number;
  codAllowed?: boolean;
  zoneName?: string | null;
  estimatedDays: string;
}

const DEFAULT_SHIPPING_POLICY: ShippingPolicyConfig = {
  freeShippingThreshold: 49,
  standardFee: 5.99,
  expressFee: 14.99,
};

const shippingZoneSchema = z.object({
  name: z.string().trim().min(2).max(80),
  state: z.string().trim().max(80).optional().nullable(),
  pinPrefixes: z.array(z.string().trim().min(1).max(6)).min(1),
  isServiceable: z.boolean().default(true),
  codAllowed: z.boolean().default(true),
  baseFee: z.coerce.number().min(0).default(49),
  freeShippingThreshold: z.coerce.number().min(0).default(499),
  handlingFee: z.coerce.number().min(0).default(0),
  perKgFee: z.coerce.number().min(0).default(0),
  estimatedDays: z.string().trim().min(2).max(60).default('3-5 business days'),
  isActive: z.boolean().default(true),
});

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

  async quoteShippingForPin(params: {
    method: ShippingMethod;
    netSubtotal: number;
    postalCode: string;
    totalWeightGrams?: number;
  }): Promise<ShippingQuote> {
    const zones = await prisma.shippingZone.findMany({ where: { isActive: true } });
    const pin = params.postalCode.trim();
    const matched = zones.find((z) =>
      z.pinPrefixes.some((prefix) => pin.startsWith(prefix)),
    );

    if (!matched) {
      return { ...this.calculateShipping(params.method, params.netSubtotal), codAllowed: true, zoneName: null };
    }

    if (!matched.isServiceable) {
      throw new AppError(
        `Delivery is currently not serviceable for PIN code ${pin} (${matched.name})`,
        'BAD_USER_INPUT',
      );
    }

    const baseFee = Number(matched.baseFee);
    const threshold = Number(matched.freeShippingThreshold);
    const handling = Number(matched.handlingFee);
    const weightKg = Math.max(0, (params.totalWeightGrams ?? 0) / 1000);
    const weightFee = Number((weightKg * Number(matched.perKgFee)).toFixed(2));
    const expressSurcharge = params.method === 'EXPRESS' ? 100 : 0;

    const deliveryFee =
      params.method === 'STANDARD' && params.netSubtotal >= threshold ? 0 : baseFee;

    return {
      method: params.method,
      label: `${matched.name} (${params.method === 'EXPRESS' ? 'Express' : 'Standard'})`,
      fee: Number((deliveryFee + handling + weightFee + expressSurcharge).toFixed(2)),
      handlingFee: handling,
      codAllowed: matched.codAllowed,
      zoneName: matched.name,
      estimatedDays: matched.estimatedDays,
    };
  }

  async listShippingZones() {
    return prisma.shippingZone.findMany({ orderBy: { name: 'asc' } });
  }

  async upsertShippingZone(actor: AuthUser, input: unknown) {
    requirePermission(actor, PermissionKey.ROLE_MANAGE);
    const parsed = shippingZoneSchema.safeParse(input);
    if (!parsed.success) {
      throw new AppError('Invalid shipping zone input', 'BAD_USER_INPUT', {
        fields: parsed.error.flatten().fieldErrors,
      });
    }

    const d = parsed.data;
    return prisma.$transaction(async (tx) => {
      const zone = await tx.shippingZone.upsert({
        where: { name: d.name },
        update: d,
        create: d,
      });
      await tx.auditLog.create({
        data: {
          actorId: actor.id,
          action: 'SHIPPING_ZONE_UPSERTED',
          entityType: 'ShippingZone',
          entityId: zone.id,
          metadata: d as Prisma.InputJsonValue,
        },
      });
      return zone;
    });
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
