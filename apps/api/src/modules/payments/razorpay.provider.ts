import crypto from 'crypto';
import { AppError } from '../../common/errors';
import { env } from '../../config/env';
import { logger } from '../../utils/logger';

export interface GatewayOrderResult {
  providerOrderId: string;
  amountPaise: number;
  currency: string;
  receipt: string;
  status: string;
}

export interface GatewayPaymentDetails {
  providerPaymentId: string;
  providerOrderId: string;
  amountPaise: number;
  currency: string;
  status: string;
}

export interface GatewayRefundResult {
  providerRefundId: string;
  providerPaymentId: string;
  amountPaise: number;
  status: string;
}

export interface GatewayProvider {
  readonly keyId: string;
  createOrder(params: {
    amountPaise: number;
    currency: string;
    receipt: string;
    notes?: Record<string, string>;
  }): Promise<GatewayOrderResult>;
  fetchPayment(providerPaymentId: string): Promise<GatewayPaymentDetails>;
  verifyCheckoutSignature(params: {
    providerOrderId: string;
    providerPaymentId: string;
    signature: string;
  }): boolean;
  verifyWebhookSignature(rawBody: Buffer, signature: string): boolean;
  createRefund(params: {
    providerPaymentId: string;
    amountPaise: number;
    notes?: Record<string, string>;
  }): Promise<GatewayRefundResult>;
  fetchRefund(providerRefundId: string): Promise<GatewayRefundResult>;
}

export function toIntegerPaise(amountInr: number): number {
  if (!Number.isFinite(amountInr) || amountInr <= 0) {
    throw new AppError('Payment amount must be greater than zero', 'BAD_USER_INPUT');
  }
  const paise = Math.round(amountInr * 100);
  if (!Number.isSafeInteger(paise) || paise <= 0) {
    throw new AppError('Invalid payment amount in paise', 'BAD_USER_INPUT');
  }
  return paise;
}

function timingSafeHexCompare(expectedHex: string, actualHex: string): boolean {
  if (!/^[a-f0-9]+$/i.test(expectedHex) || !/^[a-f0-9]+$/i.test(actualHex)) {
    return false;
  }
  const a = Buffer.from(expectedHex.toLowerCase(), 'utf8');
  const b = Buffer.from(actualHex.toLowerCase(), 'utf8');
  if (a.length !== b.length) {
    return false;
  }
  return crypto.timingSafeEqual(a, b);
}

export class RazorpayPaymentProvider implements GatewayProvider {
  public readonly keyId: string;
  private readonly keySecret: string;
  private readonly webhookSecret: string;
  private readonly baseUrl: string;
  private readonly timeoutMs: number;

  constructor(config?: {
    keyId?: string;
    keySecret?: string;
    webhookSecret?: string;
    baseUrl?: string;
    timeoutMs?: number;
  }) {
    this.keyId = config?.keyId ?? env.RAZORPAY_KEY_ID ?? '';
    this.keySecret = config?.keySecret ?? env.RAZORPAY_KEY_SECRET ?? '';
    this.webhookSecret = config?.webhookSecret ?? env.RAZORPAY_WEBHOOK_SECRET ?? '';
    this.baseUrl = (config?.baseUrl ?? 'https://api.razorpay.com/v1').replace(/\/+$/, '');
    this.timeoutMs = config?.timeoutMs ?? 10_000;
  }

  private assertConfigured(): void {
    if (!this.keyId || !this.keySecret) {
      throw new AppError('Razorpay gateway credentials are not configured', 'INTERNAL_SERVER_ERROR');
    }
  }

  private async request<T>(method: 'GET' | 'POST', path: string, body?: unknown): Promise<T> {
    this.assertConfigured();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);

    try {
      const auth = Buffer.from(`${this.keyId}:${this.keySecret}`).toString('base64');
      const res = await fetch(`${this.baseUrl}${path}`, {
        method,
        headers: {
          Authorization: `Basic ${auth}`,
          'Content-Type': 'application/json',
        },
        ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
        signal: controller.signal,
      });

      if (!res.ok) {
        logger.error({ status: res.status, path }, 'Razorpay API request failed');
        throw new AppError('Payment gateway request failed', 'BAD_USER_INPUT');
      }

      return (await res.json()) as T;
    } catch (err) {
      if (err instanceof AppError) throw err;
      logger.error({ err, path }, 'Razorpay API network or timeout error');
      throw new AppError('Payment gateway temporarily unavailable', 'INTERNAL_SERVER_ERROR');
    } finally {
      clearTimeout(timer);
    }
  }

  async createOrder(params: {
    amountPaise: number;
    currency: string;
    receipt: string;
    notes?: Record<string, string>;
  }): Promise<GatewayOrderResult> {
    if (params.currency !== 'INR') {
      throw new AppError('Razorpay orders must use INR currency', 'BAD_USER_INPUT');
    }
    const raw = await this.request<{
      id?: string;
      amount?: number;
      currency?: string;
      receipt?: string;
      status?: string;
    }>('POST', '/orders', {
      amount: params.amountPaise,
      currency: params.currency,
      receipt: params.receipt,
      notes: params.notes,
    });

    if (!raw?.id || typeof raw.amount !== 'number' || !raw.currency) {
      throw new AppError('Invalid response from payment gateway', 'INTERNAL_SERVER_ERROR');
    }

    return {
      providerOrderId: raw.id,
      amountPaise: raw.amount,
      currency: raw.currency,
      receipt: raw.receipt ?? params.receipt,
      status: raw.status ?? 'created',
    };
  }

  async fetchPayment(providerPaymentId: string): Promise<GatewayPaymentDetails> {
    const raw = await this.request<{
      id?: string;
      order_id?: string;
      amount?: number;
      currency?: string;
      status?: string;
    }>('GET', `/payments/${encodeURIComponent(providerPaymentId)}`);

    if (!raw?.id || !raw.order_id || typeof raw.amount !== 'number') {
      throw new AppError('Invalid payment status response from gateway', 'INTERNAL_SERVER_ERROR');
    }

    return {
      providerPaymentId: raw.id,
      providerOrderId: raw.order_id,
      amountPaise: raw.amount,
      currency: raw.currency ?? 'INR',
      status: raw.status ?? 'created',
    };
  }

  verifyCheckoutSignature(params: {
    providerOrderId: string;
    providerPaymentId: string;
    signature: string;
  }): boolean {
    if (!this.keySecret) return false;
    const expected = crypto
      .createHmac('sha256', this.keySecret)
      .update(`${params.providerOrderId}|${params.providerPaymentId}`)
      .digest('hex');
    return timingSafeHexCompare(expected, params.signature);
  }

  verifyWebhookSignature(rawBody: Buffer, signature: string): boolean {
    if (!this.webhookSecret || !signature) return false;
    const expected = crypto
      .createHmac('sha256', this.webhookSecret)
      .update(rawBody)
      .digest('hex');
    return timingSafeHexCompare(expected, signature);
  }

  async createRefund(params: {
    providerPaymentId: string;
    amountPaise: number;
    notes?: Record<string, string>;
  }): Promise<GatewayRefundResult> {
    const raw = await this.request<{
      id?: string;
      payment_id?: string;
      amount?: number;
      status?: string;
    }>('POST', `/payments/${encodeURIComponent(params.providerPaymentId)}/refund`, {
      amount: params.amountPaise,
      notes: params.notes,
    });

    if (!raw?.id || typeof raw.amount !== 'number') {
      throw new AppError('Invalid refund response from gateway', 'INTERNAL_SERVER_ERROR');
    }

    return {
      providerRefundId: raw.id,
      providerPaymentId: raw.payment_id ?? params.providerPaymentId,
      amountPaise: raw.amount,
      status: raw.status ?? 'pending',
    };
  }

  async fetchRefund(providerRefundId: string): Promise<GatewayRefundResult> {
    const raw = await this.request<{
      id?: string;
      payment_id?: string;
      amount?: number;
      status?: string;
    }>('GET', `/refunds/${encodeURIComponent(providerRefundId)}`);

    if (!raw?.id || typeof raw.amount !== 'number') {
      throw new AppError('Invalid refund status response from gateway', 'INTERNAL_SERVER_ERROR');
    }

    return {
      providerRefundId: raw.id,
      providerPaymentId: raw.payment_id ?? '',
      amountPaise: raw.amount,
      status: raw.status ?? 'pending',
    };
  }
}

export class MockPaymentProvider implements GatewayProvider {
  public readonly keyId = 'rzp_test_mock_key_id';
  private readonly keySecret: string;
  private readonly webhookSecret: string;

  constructor(keySecret = 'mock_key_secret_32_chars_minimum', webhookSecret = 'mock_webhook_secret') {
    this.keySecret = keySecret;
    this.webhookSecret = webhookSecret;
  }

  async createOrder(params: {
    amountPaise: number;
    currency: string;
    receipt: string;
  }): Promise<GatewayOrderResult> {
    return {
      providerOrderId: `order_mock_${crypto.randomBytes(6).toString('hex')}`,
      amountPaise: params.amountPaise,
      currency: params.currency,
      receipt: params.receipt,
      status: 'created',
    };
  }

  async fetchPayment(providerPaymentId: string): Promise<GatewayPaymentDetails> {
    return {
      providerPaymentId,
      providerOrderId: 'order_mock_fetched',
      amountPaise: 10000,
      currency: 'INR',
      status: 'captured',
    };
  }

  verifyCheckoutSignature(params: {
    providerOrderId: string;
    providerPaymentId: string;
    signature: string;
  }): boolean {
    const expected = crypto
      .createHmac('sha256', this.keySecret)
      .update(`${params.providerOrderId}|${params.providerPaymentId}`)
      .digest('hex');
    return timingSafeHexCompare(expected, params.signature);
  }

  verifyWebhookSignature(rawBody: Buffer, signature: string): boolean {
    const expected = crypto
      .createHmac('sha256', this.webhookSecret)
      .update(rawBody)
      .digest('hex');
    return timingSafeHexCompare(expected, signature);
  }

  async createRefund(params: {
    providerPaymentId: string;
    amountPaise: number;
  }): Promise<GatewayRefundResult> {
    return {
      providerRefundId: `rfnd_mock_${crypto.randomBytes(6).toString('hex')}`,
      providerPaymentId: params.providerPaymentId,
      amountPaise: params.amountPaise,
      status: 'processed',
    };
  }

  async fetchRefund(providerRefundId: string): Promise<GatewayRefundResult> {
    return {
      providerRefundId,
      providerPaymentId: 'pay_mock',
      amountPaise: 10000,
      status: 'processed',
    };
  }
}

export function createGatewayProvider(): GatewayProvider {
  if (env.PAYMENT_PROVIDER === 'mock') {
    return new MockPaymentProvider();
  }
  return new RazorpayPaymentProvider();
}
