export type DispatchMode = 'dry_run' | 'sandbox' | 'live';

export type EmailProviderName = 'dry_run' | 'smtp' | 'gmail' | 'sendgrid';

export interface OutboundEmailPayload {
  to: string;
  from: string;
  subject: string;
  text: string;
  headers: Record<string, string>;
}

export type ProviderSendResult =
  | { ok: true; provider: EmailProviderName; providerMsgId: string }
  | {
      ok: false;
      code: 'NOT_CONFIGURED' | 'UPSTREAM' | 'VALIDATION';
      message: string;
    };

export interface MessagingProvider {
  readonly name: EmailProviderName;
  send(payload: OutboundEmailPayload): Promise<ProviderSendResult>;
}
