'use client';

import { useState } from 'react';
import { IntakeChat, IntakeForm, MissingFieldsCard } from '@/components/features/intake';
import { AppShell } from '@/components/shell/app-shell';
import type { IntakeData } from '@/lib/intake/schema';
import type { IntakeMessageRecord, IntakeRecord } from '@/lib/intake/service';

export interface IntakeWorkspaceProps {
  initialRecord: IntakeRecord;
  initialMessages?: IntakeMessageRecord[];
}

export function IntakeWorkspace({
  initialRecord,
  initialMessages = [],
}: IntakeWorkspaceProps) {
  const [record, setRecord] = useState<IntakeRecord>(initialRecord);
  const [messages, setMessages] = useState<IntakeMessageRecord[]>(initialMessages);
  const [saving, setSaving] = useState(false);
  const [sending, setSending] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [chatError, setChatError] = useState<string | null>(null);

  const handleSave = async (data: IntakeData) => {
    setSaving(true);
    setFormError(null);
    try {
      const res = await fetch('/api/intake', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ productId: record.productId || undefined, data }),
      });
      const json = (await res.json()) as {
        ok: boolean;
        data?: IntakeRecord;
        error?: { message: string };
      };
      if (!res.ok || !json.ok || !json.data) {
        setFormError(json.error?.message ?? 'Failed to save intake');
        return;
      }
      setRecord(json.data);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Network error');
    } finally {
      setSaving(false);
    }
  };

  const handleSendChat = async (message: string) => {
    setSending(true);
    setChatError(null);
    try {
      const res = await fetch('/api/intake/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ message }),
      });
      const json = (await res.json()) as {
        ok: boolean;
        data?: { messages: IntakeMessageRecord[]; record: IntakeRecord };
        error?: { code: string; message: string };
      };
      if (!res.ok || !json.ok || !json.data) {
        setChatError(
          json.error ? `${json.error.code}: ${json.error.message}` : 'Failed to process chat turn',
        );
        return;
      }
      setMessages(json.data.messages);
      setRecord(json.data.record);
    } catch (err) {
      setChatError(err instanceof Error ? err.message : 'Network error');
    } finally {
      setSending(false);
    }
  };

  return (
    <AppShell title="Product Intake" contextLabel="Module 1a">
      <div className="grid grid-cols-1 gap-[var(--panel-gap)] lg:grid-cols-12">
        <div className="lg:col-span-5">
          <IntakeChat
            messages={messages}
            sending={sending}
            errorMessage={chatError}
            onSend={handleSendChat}
          />
        </div>
        <div className="space-y-[var(--panel-gap)] lg:col-span-7">
          <MissingFieldsCard
            completeness={record.completeness}
            missingFields={record.missingFields}
          />
          <IntakeForm
            key={record.updatedAt}
            initialData={record.data}
            saving={saving}
            errorMessage={formError}
            onSave={handleSave}
          />
        </div>
      </div>
    </AppShell>
  );
}
