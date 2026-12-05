import { randomUUID } from 'node:crypto';
import nodemailer from 'nodemailer';
import { getServerEnv } from '@/lib/env';
import type { MessagingProvider, OutboundEmailPayload, ProviderSendResult } from './types';

export function createDryRunEmailProvider(): MessagingProvider {
  return {
    name: 'dry_run',
    async send(): Promise<ProviderSendResult> {
      return { ok: true, provider: 'dry_run', providerMsgId: `dry_${randomUUID()}` };
    },
  };
}

export function createSmtpEmailProvider(): MessagingProvider {
  return {
    name: 'smtp',
    async send(payload: OutboundEmailPayload): Promise<ProviderSendResult> {
      const env = getServerEnv();
      if (!env.SMTP_HOST || !env.SMTP_PORT || !env.SMTP_USER || !env.SMTP_PASS || !env.SMTP_FROM) {
        return { ok: false, code: 'NOT_CONFIGURED', message: 'SMTP credentials not configured' };
      }
      try {
        const transport = nodemailer.createTransport({
          host: env.SMTP_HOST,
          port: Number(env.SMTP_PORT),
          auth: { user: env.SMTP_USER, pass: env.SMTP_PASS },
        });
        const info = await transport.sendMail({
          from: payload.from || env.SMTP_FROM,
          to: payload.to,
          subject: payload.subject,
          text: payload.text,
          headers: payload.headers,
        });
        return { ok: true, provider: 'smtp', providerMsgId: info.messageId || randomUUID() };
      } catch (error) {
        return { ok: false, code: 'UPSTREAM', message: String(error) };
      }
    },
  };
}

export function createGmailEmailProvider(): MessagingProvider {
  return {
    name: 'gmail',
    async send(payload: OutboundEmailPayload): Promise<ProviderSendResult> {
      const env = getServerEnv();
      if (!env.GMAIL_CLIENT_ID || !env.GMAIL_CLIENT_SECRET || !env.GMAIL_REFRESH_TOKEN) {
        return { ok: false, code: 'NOT_CONFIGURED', message: 'Gmail OAuth not configured' };
      }
      try {
        const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({
            client_id: env.GMAIL_CLIENT_ID,
            client_secret: env.GMAIL_CLIENT_SECRET,
            refresh_token: env.GMAIL_REFRESH_TOKEN,
            grant_type: 'refresh_token',
          }),
          signal: AbortSignal.timeout(10000),
        });
        if (!tokenRes.ok) {
          return { ok: false, code: 'UPSTREAM', message: `Gmail token HTTP ${tokenRes.status}` };
        }
        const tokenJson = (await tokenRes.json()) as { access_token?: string };
        const rawMime = Buffer.from(
          `To: ${payload.to}\r\nSubject: ${payload.subject}\r\n\r\n${payload.text}`,
          'utf8',
        ).toString('base64url');
        const sendRes = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${tokenJson.access_token ?? ''}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ raw: rawMime }),
          signal: AbortSignal.timeout(10000),
        });
        if (!sendRes.ok) {
          return { ok: false, code: 'UPSTREAM', message: `Gmail send HTTP ${sendRes.status}` };
        }
        const sent = (await sendRes.json()) as { id?: string };
        return { ok: true, provider: 'gmail', providerMsgId: sent.id ?? randomUUID() };
      } catch (error) {
        return { ok: false, code: 'UPSTREAM', message: String(error) };
      }
    },
  };
}

export function createSendGridEmailProvider(): MessagingProvider {
  return {
    name: 'sendgrid',
    async send(payload: OutboundEmailPayload): Promise<ProviderSendResult> {
      const env = getServerEnv();
      if (!env.SENDGRID_API_KEY) {
        return { ok: false, code: 'NOT_CONFIGURED', message: 'SendGrid API key not configured' };
      }
      try {
        const res = await fetch('https://api.sendgrid.com/v3/mail/send', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${env.SENDGRID_API_KEY}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            personalizations: [{ to: [{ email: payload.to }] }],
            from: { email: payload.from },
            subject: payload.subject,
            headers: payload.headers,
            content: [{ type: 'text/plain', value: payload.text }],
          }),
          signal: AbortSignal.timeout(10000),
        });
        if (!res.ok) {
          return { ok: false, code: 'UPSTREAM', message: `SendGrid HTTP ${res.status}` };
        }
        const msgId = res.headers.get('x-message-id') ?? randomUUID();
        return { ok: true, provider: 'sendgrid', providerMsgId: msgId };
      } catch (error) {
        return { ok: false, code: 'UPSTREAM', message: String(error) };
      }
    },
  };
}
