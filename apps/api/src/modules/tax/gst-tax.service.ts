import { Prisma } from '@prisma/client';
import { PermissionKey } from '@petshop/shared';
import { z } from 'zod';
import { prisma } from '../../database/prisma';
import { AppError } from '../../common/errors';
import { AuthUser, requirePermission } from '../../common/rbac';

const taxCategorySchema = z.object({
  code: z.string().trim().min(2).max(32).toUpperCase(),
  name: z.string().trim().min(2).max(80),
  hsnCode: z.string().trim().max(16).optional().nullable(),
  description: z.string().trim().max(240).optional().nullable(),
  isActive: z.boolean().default(true),
});

const updateTaxCategorySchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  hsnCode: z.string().trim().max(16).optional().nullable(),
  description: z.string().trim().max(240).optional().nullable(),
  isActive: z.boolean().optional(),
});

const taxRuleSchema = z.object({
  taxCategoryId: z.string().uuid(),
  cgstPercent: z.coerce.number().min(0).max(28),
  sgstPercent: z.coerce.number().min(0).max(28),
  igstPercent: z.coerce.number().min(0).max(28),
  isInclusive: z.boolean().default(false),
  effectiveFrom: z.string().datetime().optional(),
  effectiveTo: z.string().datetime().optional().nullable(),
});

export interface GstLineCalculation {
  taxCategoryCode: string | null;
  hsnCode: string | null;
  taxRuleVersion: number | null;
  taxRatePercent: number;
  taxablePaise: number;
  cgstPaise: number;
  sgstPaise: number;
  igstPaise: number;
  totalTaxPaise: number;
  lineTotalPaise: number;
}

export class GstTaxService {
  async listTaxCategories() {
    return prisma.taxCategory.findMany({
      include: {
        rules: {
          orderBy: { version: 'desc' },
        },
      },
      orderBy: { code: 'asc' },
    });
  }

  async updateTaxCategory(actor: AuthUser, id: string, input: unknown) {
    requirePermission(actor, PermissionKey.ROLE_MANAGE);
    const parsed = updateTaxCategorySchema.safeParse(input);
    if (!parsed.success) {
      throw new AppError('Invalid tax category update input', 'BAD_USER_INPUT', {
        fields: parsed.error.flatten().fieldErrors,
      });
    }

    const existing = await prisma.taxCategory.findUnique({ where: { id } });
    if (!existing) {
      throw new AppError('Tax category not found', 'NOT_FOUND');
    }

    return prisma.$transaction(async (tx) => {
      const updated = await tx.taxCategory.update({
        where: { id },
        data: parsed.data,
        include: { rules: { orderBy: { version: 'desc' } } },
      });
      await tx.auditLog.create({
        data: {
          actorId: actor.id,
          action: 'TAX_CATEGORY_UPDATED',
          entityType: 'TaxCategory',
          entityId: id,
          metadata: parsed.data as Prisma.InputJsonValue,
        },
      });
      return updated;
    });
  }

  async createTaxCategory(actor: AuthUser, input: unknown) {
    requirePermission(actor, PermissionKey.ROLE_MANAGE);
    const parsed = taxCategorySchema.safeParse(input);
    if (!parsed.success) {
      throw new AppError('Invalid tax category input', 'BAD_USER_INPUT', {
        fields: parsed.error.flatten().fieldErrors,
      });
    }

    return prisma.$transaction(async (tx) => {
      const cat = await tx.taxCategory.create({ data: parsed.data });
      await tx.auditLog.create({
        data: {
          actorId: actor.id,
          action: 'TAX_CATEGORY_CREATED',
          entityType: 'TaxCategory',
          entityId: cat.id,
          metadata: parsed.data as Prisma.InputJsonValue,
        },
      });
      return cat;
    });
  }

  async createTaxRuleVersion(actor: AuthUser, input: unknown) {
    requirePermission(actor, PermissionKey.ROLE_MANAGE);
    const parsed = taxRuleSchema.safeParse(input);
    if (!parsed.success) {
      throw new AppError('Invalid tax rule input', 'BAD_USER_INPUT', {
        fields: parsed.error.flatten().fieldErrors,
      });
    }

    const d = parsed.data;
    const effFrom = d.effectiveFrom ? new Date(d.effectiveFrom) : new Date();
    const effTo = d.effectiveTo ? new Date(d.effectiveTo) : null;
    if (effTo && effTo <= effFrom) {
      throw new AppError(
        'Effective end date must be after effective start date',
        'BAD_USER_INPUT',
      );
    }

    return prisma.$transaction(async (tx) => {
      const latest = await tx.taxRule.findFirst({
        where: { taxCategoryId: d.taxCategoryId },
        orderBy: { version: 'desc' },
      });
      const nextVersion = (latest?.version ?? 0) + 1;

      const rule = await tx.taxRule.create({
        data: {
          taxCategoryId: d.taxCategoryId,
          version: nextVersion,
          cgstPercent: d.cgstPercent,
          sgstPercent: d.sgstPercent,
          igstPercent: d.igstPercent,
          isInclusive: d.isInclusive,
          effectiveFrom: d.effectiveFrom ? new Date(d.effectiveFrom) : new Date(),
          effectiveTo: d.effectiveTo ? new Date(d.effectiveTo) : null,
          isActive: true,
        },
      });

      await tx.auditLog.create({
        data: {
          actorId: actor.id,
          action: 'TAX_RULE_VERSION_CREATED',
          entityType: 'TaxRule',
          entityId: rule.id,
          metadata: {
            taxCategoryId: d.taxCategoryId,
            version: nextVersion,
            cgstPercent: d.cgstPercent,
            sgstPercent: d.sgstPercent,
            igstPercent: d.igstPercent,
            isInclusive: d.isInclusive,
          },
        },
      });

      return rule;
    });
  }

  async calculateGstForAmount(params: {
    amountPaise: number;
    taxCategoryId?: string | null;
    hsnCode?: string | null;
    sellerState: string;
    placeOfSupplyState: string;
    asOfDate?: Date;
  }): Promise<GstLineCalculation> {
    if (!params.taxCategoryId) {
      return {
        taxCategoryCode: null,
        hsnCode: params.hsnCode ?? null,
        taxRuleVersion: null,
        taxRatePercent: 0,
        taxablePaise: params.amountPaise,
        cgstPaise: 0,
        sgstPaise: 0,
        igstPaise: 0,
        totalTaxPaise: 0,
        lineTotalPaise: params.amountPaise,
      };
    }

    const now = params.asOfDate ?? new Date();
    const category = await prisma.taxCategory.findUnique({
      where: { id: params.taxCategoryId },
      include: {
        rules: {
          where: {
            isActive: true,
            effectiveFrom: { lte: now },
            OR: [{ effectiveTo: null }, { effectiveTo: { gt: now } }],
          },
          orderBy: { version: 'desc' },
          take: 1,
        },
      },
    });

    const rule = category?.rules[0];
    if (!category || !category.isActive || !rule) {
      return {
        taxCategoryCode: category?.code ?? null,
        hsnCode: params.hsnCode ?? category?.hsnCode ?? null,
        taxRuleVersion: null,
        taxRatePercent: 0,
        taxablePaise: params.amountPaise,
        cgstPaise: 0,
        sgstPaise: 0,
        igstPaise: 0,
        totalTaxPaise: 0,
        lineTotalPaise: params.amountPaise,
      };
    }

    const isIntraState =
      params.sellerState.trim().toLowerCase() === params.placeOfSupplyState.trim().toLowerCase();

    const cgstPct = isIntraState ? Number(rule.cgstPercent) : 0;
    const sgstPct = isIntraState ? Number(rule.sgstPercent) : 0;
    const igstPct = isIntraState ? 0 : Number(rule.igstPercent);
    const totalRatePct = cgstPct + sgstPct + igstPct;

    let taxablePaise = params.amountPaise;
    let totalTaxPaise = 0;
    let lineTotalPaise = params.amountPaise;

    if (rule.isInclusive && totalRatePct > 0) {
      taxablePaise = Math.round((params.amountPaise * 100) / (100 + totalRatePct));
      totalTaxPaise = params.amountPaise - taxablePaise;
      lineTotalPaise = params.amountPaise;
    } else if (totalRatePct > 0) {
      totalTaxPaise = Math.round((params.amountPaise * totalRatePct) / 100);
      lineTotalPaise = taxablePaise + totalTaxPaise;
    }

    const cgstPaise =
      isIntraState && totalRatePct > 0
        ? Math.round((totalTaxPaise * cgstPct) / totalRatePct)
        : 0;
    const sgstPaise = isIntraState ? totalTaxPaise - cgstPaise : 0;
    const igstPaise = isIntraState ? 0 : totalTaxPaise;

    return {
      taxCategoryCode: category.code,
      hsnCode: params.hsnCode ?? category.hsnCode ?? null,
      taxRuleVersion: rule.version,
      taxRatePercent: totalRatePct,
      taxablePaise,
      cgstPaise,
      sgstPaise,
      igstPaise,
      totalTaxPaise,
      lineTotalPaise,
    };
  }
}

export const gstTaxService = new GstTaxService();
