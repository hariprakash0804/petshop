import { logger } from '../../utils/logger';

export type EmailTemplateName =
  | 'WELCOME'
  | 'EMAIL_VERIFICATION'
  | 'PASSWORD_RESET'
  | 'ORDER_CONFIRMATION'
  | 'ORDER_STATUS'
  | 'SELLER_REGISTRATION'
  | 'SELLER_VERIFICATION'
  | 'PET_ENQUIRY'
  | 'PAYOUT_UPDATE';

export interface EmailMessage {
  to: string;
  subject: string;
  text: string;
  html?: string;
  template?: EmailTemplateName;
  idempotencyKey?: string;
}

export interface EmailProvider {
  send(message: EmailMessage): Promise<void>;
}

export function renderEmailTemplate(
  template: EmailTemplateName,
  vars: Record<string, string>,
): { subject: string; text: string } {
  switch (template) {
    case 'WELCOME':
      return {
        subject: 'Welcome to PetShop 2.0!',
        text: `Hi ${vars.name ?? 'Pet Parent'}, welcome to PetShop 2.0.`,
      };
    case 'ORDER_CONFIRMATION':
      return {
        subject: `Order #${vars.orderNumber ?? ''} Confirmed`,
        text: `Your order #${vars.orderNumber ?? ''} of ${vars.total ?? ''} has been confirmed.`,
      };
    case 'SELLER_VERIFICATION':
      return {
        subject: `Seller Verification Update: ${vars.status ?? ''}`,
        text: `Your seller account "${vars.businessName ?? ''}" status is now ${vars.status ?? ''}.`,
      };
    case 'PAYOUT_UPDATE':
      return {
        subject: `Payout Released: ${vars.amount ?? ''}`,
        text: `A payout of ${vars.amount ?? ''} (Ref: ${vars.reference ?? ''}) has been processed.`,
      };
    default:
      return {
        subject: vars.subject ?? 'PetShop 2.0 Notification',
        text: vars.text ?? 'You have a new update from PetShop 2.0.',
      };
  }
}

export class DevLogEmailProvider implements EmailProvider {
  public readonly sentMessages: Array<{
    to: string;
    subject: string;
    template?: EmailTemplateName;
    timestamp: string;
  }> = [];

  private readonly deliveredKeys = new Set<string>();

  async send(message: EmailMessage): Promise<void> {
    if (message.idempotencyKey && this.deliveredKeys.has(message.idempotencyKey)) {
      return;
    }

    const maxAttempts = 3;
    let lastErr: unknown;

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        this.sentMessages.push({
          to: message.to,
          subject: message.subject,
          template: message.template,
          timestamp: new Date().toISOString(),
        });
        if (message.idempotencyKey) {
          this.deliveredKeys.add(message.idempotencyKey);
        }
        logger.info(
          { to: message.to, subject: message.subject, template: message.template },
          'Email dispatched via DevLogEmailProvider',
        );
        return;
      } catch (err) {
        lastErr = err;
        logger.warn({ attempt, err }, 'Email dispatch attempt failed, retrying');
      }
    }

    logger.error({ err: lastErr, to: message.to }, 'Email dispatch permanently failed');
  }
}

export const emailProvider = new DevLogEmailProvider();
