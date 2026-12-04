'use client';

import { useState } from 'react';
import { Surface } from '@/components/glass';
import { IntakeForm, MissingFieldsCard } from '@/components/features/intake';
import { AppShell } from '@/components/shell/app-shell';
import type { IntakeRecord } from '@/lib/intake/service';
import type { IntakeData } from '@/lib/intake/schema';

export interface IntakeWorkspaceProps {
  initialRecord: IntakeRecord;
}

export function IntakeWorkspace({ initialRecord }: IntakeWorkspaceProps) {
  const [record, setRecord] = useState<IntakeRecord>(initialRecord);
  const [saving, setSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleSave = async (data: IntakeData) => {
    setSaving(true);
    setErrorMessage(null);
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
        setErrorMessage(json.error?.message ?? 'Failed to save intake');
        return;
      }
      setRecord(json.data);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Network error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <AppShell title="Product Intake" contextLabel="Module 1a">
      <div className="grid grid-cols-1 gap-[var(--panel-gap)] lg:grid-cols-12">
        <div className="lg:col-span-5">
          <Surface variant="card" className="p-[var(--s-5)]">
            <h2 className="type-card-title">Product Intake Chat</h2>
            <p className="mt-2 type-sublabel">
              Conversational intake agent arrives in Slice P4/4b — use the structured form on the
              right now.
            </p>
          </Surface>
        </div>
        <div className="space-y-[var(--panel-gap)] lg:col-span-7">
          <MissingFieldsCard
            completeness={record.completeness}
            missingFields={record.missingFields}
          />
          <IntakeForm
            initialData={record.data}
            saving={saving}
            errorMessage={errorMessage}
            onSave={handleSave}
          />
        </div>
      </div>
    </AppShell>
  );
}
