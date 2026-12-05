export type DispatchMode = 'dry_run' | 'sandbox' | 'live';

export type EmailProviderName = 'smtp' | 'gmail' | 'sendgrid';

export interface DispatchEmailPayload {
  to: string;
  subject: string;
  body: string;
  headers: Record<string, string>;
}

export interface DispatchSendResult {
  messageId: string;
  mode: DispatchMode;
  provider: EmailProviderName;
  status: 'sent' | 'dry_run' | 'not_configured';
  recipient: string;
}
