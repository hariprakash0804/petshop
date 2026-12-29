import crypto from 'crypto';
import { Resend } from 'resend';
import { env } from '../../config/env';
import { logger } from '../../utils/logger';
import { AppError } from '../../common/errors';

export type EmailTemplateName =
  | 'WELCOME'
  | 'EMAIL_VERIFICATION'
  | 'PASSWORD_RESET'
  | 'ORDER_CONFIRMATION'
  | 'ORDER_STATUS'
  | 'PAYMENT_SUCCESS'
  | 'PAYMENT_FAILURE'
  | 'REFUND_CONFIRMATION'
  | 'RETURN_STATUS'
  | 'SUPPORT_TICKET_CONFIRMATION'
  | 'SUPPORT_TICKET_RESPONSE'
  | 'SELLER_REGISTRATION'
  | 'SELLER_VERIFICATION'
  | 'SELLER_APPROVED'
  | 'SELLER_REJECTED'
  | 'NEW_PRODUCT_ORDER'
  | 'PET_ENQUIRY'
  | 'SELLER_SUSPENSION'
  | 'PAYOUT_UPDATE'
  | 'ADMIN_SECURITY_ALERT'
  | 'ADMIN_SELLER_REVIEW'
  | 'ADMIN_WELFARE_REPORT'
  | 'ADMIN_HIGH_PRIORITY_TICKET';

export interface EmailMessage {
  to: string;
  subject: string;
  text: string;
  html?: string;
  template?: EmailTemplateName;
  idempotencyKey?: string;
}

export interface EmailSendResult {
  providerMessageId: string;
  status: 'ACCEPTED' | 'SUPPRESSED';
}

export interface EmailProvider {
  send(message: EmailMessage): Promise<EmailSendResult>;
}

export class EmailDeliveryError extends Error {
  public readonly retryable: boolean;
  public readonly errorCode: string;

  constructor(message: string, retryable: boolean, errorCode = 'EMAIL_ERROR') {
    super(message);
    this.retryable = retryable;
    this.errorCode = errorCode;
  }
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function wrapHtmlEmail(title: string, bodyHtml: string, ctaUrl?: string, ctaLabel?: string): string {
  const safeTitle = escapeHtml(title);
  const ctaBlock =
    ctaUrl && ctaLabel
      ? `<p style="margin:24px 0;"><a href="${escapeHtml(ctaUrl)}" style="background:#1B4332;color:#FFFFFF;padding:12px 20px;border-radius:8px;text-decoration:none;font-weight:600;display:inline-block;">${escapeHtml(ctaLabel)}</a></p>`
      : '';

  return `<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${safeTitle}</title></head>
<body style="margin:0;padding:24px;background:#F8F6F2;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#1F2937;">
  <main style="max-width:600px;margin:0 auto;background:#FFFFFF;border-radius:16px;padding:32px;border:1px solid #E5E7EB;">
    <header style="border-bottom:1px solid #E5E7EB;padding-bottom:16px;margin-bottom:24px;">
      <strong style="font-size:20px;color:#1B4332;">PetShop 2.0</strong>
    </header>
    <h1 style="font-size:20px;margin:0 0 12px;color:#1B4332;">${safeTitle}</h1>
    <div style="font-size:15px;line-height:1.6;">${bodyHtml}</div>
    ${ctaBlock}
    <footer style="margin-top:32px;padding-top:16px;border-top:1px solid #E5E7EB;font-size:12px;color:#6B7280;">
      PetShop 2.0 — Trusted Pet Supplies &amp; Regulated Pet Marketplace
    </footer>
  </main>
</body>
</html>`;
}

export function renderEmailTemplate(
  template: EmailTemplateName,
  vars: Record<string, string>,
): { subject: string; text: string; html: string } {
  const safe = (key: string, fallback = '') => escapeHtml(vars[key] ?? fallback);
  const raw = (key: string, fallback = '') => vars[key] ?? fallback;

  switch (template) {
    case 'WELCOME': {
      const subject = 'Welcome to PetShop 2.0!';
      const text = `Hi ${raw('name', 'Pet Parent')}, welcome to PetShop 2.0.`;
      return { subject, text, html: wrapHtmlEmail(subject, `<p>Hi ${safe('name', 'Pet Parent')}, welcome to PetShop 2.0!</p>`) };
    }
    case 'EMAIL_VERIFICATION': {
      const subject = 'Verify your PetShop 2.0 email address';
      const text = `Verify your email address using this time-limited link: ${raw('verifyUrl')}`;
      return {
        subject,
        text,
        html: wrapHtmlEmail(
          subject,
          '<p>Please confirm your email address to activate all account features. This link expires shortly.</p>',
          raw('verifyUrl'),
          'Verify Email',
        ),
      };
    }
    case 'PASSWORD_RESET': {
      const subject = 'Reset your PetShop 2.0 password';
      const text = `Reset your password using this time-limited link: ${raw('resetUrl')}. If you did not request this, ignore this email.`;
      return {
        subject,
        text,
        html: wrapHtmlEmail(
          subject,
          '<p>We received a request to reset your password. If you did not make this request, you can safely ignore this message.</p>',
          raw('resetUrl'),
          'Reset Password',
        ),
      };
    }
    case 'ORDER_CONFIRMATION': {
      const subject = `Order #${raw('orderNumber')} Confirmed`;
      const text = `Your order #${raw('orderNumber')} of ${raw('total')} has been confirmed.`;
      return {
        subject,
        text,
        html: wrapHtmlEmail(
          subject,
          `<p>Thank you for shopping with PetShop 2.0. Order <strong>#${safe('orderNumber')}</strong> (${safe('total')}) is confirmed.</p>`,
        ),
      };
    }
    case 'ORDER_STATUS': {
      const subject = `Order #${raw('orderNumber')} Status: ${raw('status')}`;
      const text = `Your order #${raw('orderNumber')} is now ${raw('status')}.`;
      return {
        subject,
        text,
        html: wrapHtmlEmail(subject, `<p>Order <strong>#${safe('orderNumber')}</strong> is now <strong>${safe('status')}</strong>.</p>`),
      };
    }
    case 'PAYMENT_SUCCESS': {
      const subject = `Payment Received for Order #${raw('orderNumber')}`;
      const text = `Payment of ${raw('total')} for order #${raw('orderNumber')} was successfully captured.`;
      return {
        subject,
        text,
        html: wrapHtmlEmail(subject, `<p>We received your payment of <strong>${safe('total')}</strong> for order <strong>#${safe('orderNumber')}</strong>.</p>`),
      };
    }
    case 'PAYMENT_FAILURE': {
      const subject = `Payment Action Needed for Order #${raw('orderNumber')}`;
      const text = `Your payment attempt for order #${raw('orderNumber')} did not complete. Please retry from your orders page.`;
      return {
        subject,
        text,
        html: wrapHtmlEmail(subject, `<p>Payment for order <strong>#${safe('orderNumber')}</strong> did not complete. You can retry safely from your account.</p>`),
      };
    }
    case 'REFUND_CONFIRMATION': {
      const subject = `Refund Processed for Order #${raw('orderNumber')}`;
      const text = `A refund of ${raw('amount')} for order #${raw('orderNumber')} has been initiated.`;
      return {
        subject,
        text,
        html: wrapHtmlEmail(subject, `<p>A refund of <strong>${safe('amount')}</strong> for order <strong>#${safe('orderNumber')}</strong> has been processed.</p>`),
      };
    }
    case 'RETURN_STATUS': {
      const subject = `Return Update for Order #${raw('orderNumber')}: ${raw('status')}`;
      const text = `Your return request for order #${raw('orderNumber')} is ${raw('status')}.`;
      return {
        subject,
        text,
        html: wrapHtmlEmail(subject, `<p>Your return request for order <strong>#${safe('orderNumber')}</strong> is now <strong>${safe('status')}</strong>.</p>`),
      };
    }
    case 'SUPPORT_TICKET_CONFIRMATION': {
      const subject = `Support Ticket #${raw('ticketNumber')} Received`;
      const text = `We received your support ticket #${raw('ticketNumber')} (${raw('subject')}).`;
      return {
        subject,
        text,
        html: wrapHtmlEmail(subject, `<p>Ticket <strong>#${safe('ticketNumber')}</strong> has been created. Our support team will respond shortly.</p>`),
      };
    }
    case 'SUPPORT_TICKET_RESPONSE': {
      const subject = `New Reply on Ticket #${raw('ticketNumber')}`;
      const text = `There is a new response on your support ticket #${raw('ticketNumber')}.`;
      return {
        subject,
        text,
        html: wrapHtmlEmail(subject, `<p>A support specialist replied to ticket <strong>#${safe('ticketNumber')}</strong>.</p>`),
      };
    }
    case 'SELLER_REGISTRATION': {
      const subject = 'Seller Application Received — PetShop 2.0';
      const text = `We received your seller registration for ${raw('businessName')}.`;
      return {
        subject,
        text,
        html: wrapHtmlEmail(subject, `<p>Your seller application for <strong>${safe('businessName')}</strong> is under review.</p>`),
      };
    }
    case 'SELLER_APPROVED':
    case 'SELLER_VERIFICATION': {
      const subject = `Seller Verification Update: ${raw('status', 'APPROVED')}`;
      const text = `Your seller account "${raw('businessName')}" status is now ${raw('status', 'APPROVED')}.`;
      return {
        subject,
        text,
        html: wrapHtmlEmail(subject, `<p>Seller account <strong>${safe('businessName')}</strong> status: <strong>${safe('status', 'APPROVED')}</strong>.</p>`),
      };
    }
    case 'SELLER_REJECTED': {
      const subject = 'Seller Application Update — Action Required';
      const text = `Your seller application for "${raw('businessName')}" requires updates: ${raw('reason', 'See dashboard')}.`;
      return {
        subject,
        text,
        html: wrapHtmlEmail(subject, `<p>Your seller application for <strong>${safe('businessName')}</strong> was not approved: ${safe('reason', 'See dashboard')}.</p>`),
      };
    }
    case 'NEW_PRODUCT_ORDER': {
      const subject = `New Marketplace Order #${raw('orderNumber')}`;
      const text = `You received a new product order #${raw('orderNumber')}. Check your Seller Dashboard to fulfill it.`;
      return {
        subject,
        text,
        html: wrapHtmlEmail(subject, `<p>You received a new order <strong>#${safe('orderNumber')}</strong>. Please review fulfillment in your Seller Dashboard.</p>`),
      };
    }
    case 'PET_ENQUIRY': {
      const subject = `New Enquiry for ${raw('petName', 'Pet Listing')}`;
      const text = `A customer submitted an enquiry regarding ${raw('petName', 'your pet listing')}.`;
      return {
        subject,
        text,
        html: wrapHtmlEmail(subject, `<p>A customer sent an enquiry regarding <strong>${safe('petName', 'your pet listing')}</strong>.</p>`),
      };
    }
    case 'SELLER_SUSPENSION': {
      const subject = 'Important Notice: Seller Account Suspended';
      const text = `Your seller account "${raw('businessName')}" has been suspended. Contact support for details.`;
      return {
        subject,
        text,
        html: wrapHtmlEmail(subject, `<p>Your seller account <strong>${safe('businessName')}</strong> has been suspended pending compliance review.</p>`),
      };
    }
    case 'PAYOUT_UPDATE': {
      const subject = `Payout Released: ${raw('amount')}`;
      const text = `A payout of ${raw('amount')} (Ref: ${raw('reference')}) has been processed.`;
      return {
        subject,
        text,
        html: wrapHtmlEmail(subject, `<p>A payout of <strong>${safe('amount')}</strong> (Reference: ${safe('reference')}) has been processed.</p>`),
      };
    }
    case 'ADMIN_SECURITY_ALERT':
    case 'ADMIN_SELLER_REVIEW':
    case 'ADMIN_WELFARE_REPORT':
    case 'ADMIN_HIGH_PRIORITY_TICKET': {
      const subject = raw('subject', `[Admin Alert] ${template}`);
      const text = raw('text', 'Administrative attention required in PetShop 2.0 Admin Dashboard.');
      return {
        subject,
        text,
        html: wrapHtmlEmail(subject, `<p>${safe('text', 'Administrative review required in the PetShop 2.0 Admin Dashboard.')}</p>`),
      };
    }
    default: {
      const subject = raw('subject', 'PetShop 2.0 Notification');
      const text = raw('text', 'You have a new update from PetShop 2.0.');
      return {
        subject,
        text,
        html: wrapHtmlEmail(subject, `<p>${safe('text', 'You have a new update from PetShop 2.0.')}</p>`),
      };
    }
  }
}

export class DevLogEmailProvider implements EmailProvider {
  public readonly sentMessages: Array<{
    providerMessageId: string;
    to: string;
    subject: string;
    template?: EmailTemplateName;
    timestamp: string;
  }> = [];

  private readonly deliveredKeys = new Map<string, EmailSendResult>();

  async send(message: EmailMessage): Promise<EmailSendResult> {
    if (message.idempotencyKey && this.deliveredKeys.has(message.idempotencyKey)) {
      return this.deliveredKeys.get(message.idempotencyKey)!;
    }

    const providerMessageId = `devlog_${crypto.randomBytes(8).toString('hex')}`;
    const result: EmailSendResult = { providerMessageId, status: 'ACCEPTED' };

    this.sentMessages.push({
      providerMessageId,
      to: message.to,
      subject: message.subject,
      template: message.template,
      timestamp: new Date().toISOString(),
    });
    if (message.idempotencyKey) {
      this.deliveredKeys.set(message.idempotencyKey, result);
    }

    logger.info(
      { to: message.to, subject: message.subject, template: message.template, providerMessageId },
      'Email dispatched via DevLogEmailProvider',
    );
    return result;
  }
}

export class ResendEmailProvider implements EmailProvider {
  private readonly client: Resend;
  private readonly fromAddress: string;
  private readonly timeoutMs: number;

  constructor(config?: {
    apiKey?: string;
    fromEmail?: string;
    fromName?: string;
    timeoutMs?: number;
    client?: Resend;
  }) {
    const apiKey = config?.apiKey ?? env.RESEND_API_KEY ?? '';
    if (!config?.client && !apiKey) {
      throw new AppError('Resend API key is not configured', 'INTERNAL_SERVER_ERROR');
    }
    this.client = config?.client ?? new Resend(apiKey);
    const fromEmail = config?.fromEmail ?? env.EMAIL_FROM_ADDRESS;
    const fromName = config?.fromName ?? env.EMAIL_FROM_NAME;
    this.fromAddress = `${fromName} <${fromEmail}>`;
    this.timeoutMs = config?.timeoutMs ?? 10_000;
  }

  async send(message: EmailMessage): Promise<EmailSendResult> {
    let timer: NodeJS.Timeout | undefined;
    try {
      const sendPromise = this.client.emails.send(
        {
          from: this.fromAddress,
          to: [message.to],
          subject: message.subject,
          text: message.text,
          ...(message.html ? { html: message.html } : {}),
        },
        message.idempotencyKey ? { idempotencyKey: message.idempotencyKey } : undefined,
      );

      const timeoutPromise = new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          reject(new EmailDeliveryError('Resend API request timed out', true, 'RESEND_TIMEOUT'));
        }, this.timeoutMs);
      });

      const response = await Promise.race([sendPromise, timeoutPromise]);
      if (response.error) {
        const statusCode = (response.error as { statusCode?: number }).statusCode ?? 500;
        const retryable = statusCode === 429 || statusCode >= 500;
        throw new EmailDeliveryError(
          response.error.message || 'Resend API rejected email',
          retryable,
          `RESEND_${statusCode}`,
        );
      }

      const id = response.data?.id;
      if (!id) {
        throw new EmailDeliveryError('Resend API returned no message ID', true, 'RESEND_EMPTY_ID');
      }

      return { providerMessageId: id, status: 'ACCEPTED' };
    } catch (err) {
      if (err instanceof EmailDeliveryError) {
        throw err;
      }
      const messageText = err instanceof Error ? err.message : 'Unknown Resend error';
      const status = (err as { statusCode?: number })?.statusCode;
      const retryable = status === undefined || status === 429 || status >= 500;
      throw new EmailDeliveryError(messageText, retryable, status ? `RESEND_${status}` : 'RESEND_NETWORK');
    } finally {
      if (timer) clearTimeout(timer);
    }
  }
}

export function createEmailProvider(): EmailProvider {
  if (env.EMAIL_PROVIDER === 'resend') {
    return new ResendEmailProvider();
  }
  return new DevLogEmailProvider();
}

export const emailProvider: EmailProvider = createEmailProvider();
