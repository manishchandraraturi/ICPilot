export {
  type DispatchMode,
  type EmailProviderName,
  type MessagingProvider,
  type OutboundEmailPayload,
  type ProviderSendResult,
} from './types';
export {
  createDryRunEmailProvider,
  createGmailEmailProvider,
  createSendGridEmailProvider,
  createSmtpEmailProvider,
} from './providers';
export {
  appendComplianceFooter,
  checkOutboundSendRateLimits,
  isRecipientSuppressed,
  signUnsubscribeToken,
  suppressRecipient,
  validateRecipientForDispatchMode,
  verifyUnsubscribeToken,
} from './compliance';
export { processEmailWebhookEvent, verifyEmailWebhookSignature } from './webhooks';
