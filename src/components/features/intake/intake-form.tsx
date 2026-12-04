'use client';

import { useState, type FormEvent } from 'react';
import { NavyPill, Surface } from '@/components/glass';
import type { IntakeData, ReferenceCustomer } from '@/lib/intake/schema';

export interface IntakeFormProps {
  initialData: IntakeData;
  saving?: boolean;
  errorMessage?: string | null;
  onSave: (data: IntakeData) => Promise<void> | void;
}

function StringListField({
  label,
  items,
  placeholder,
  onChange,
}: {
  label: string;
  items: string[];
  placeholder: string;
  onChange: (next: string[]) => void;
}) {
  const [draft, setDraft] = useState('');

  const addItem = () => {
    const trimmed = draft.trim();
    if (!trimmed) return;
    onChange([...items, trimmed]);
    setDraft('');
  };

  return (
    <div className="space-y-2">
      <label className="block text-[13px] font-medium text-[var(--ink-900)]">{label}</label>
      <div className="flex gap-2">
        <input
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder={placeholder}
          className="glass-input flex-1 px-3 py-1.5 text-[13px] text-[var(--ink-900)]"
        />
        <NavyPill type="button" onClick={addItem}>
          Add
        </NavyPill>
      </div>
      {items.length === 0 ? (
        <p className="type-sublabel">Not set (missing)</p>
      ) : (
        <div className="flex flex-wrap gap-1.5">
          {items.map((item, idx) => (
            <span
              key={`${item}-${idx}`}
              className="glass-tile inline-flex items-center gap-1.5 px-2.5 py-1 text-[12px] text-[var(--ink-900)]"
            >
              {item}
              <button
                type="button"
                aria-label={`Remove ${item}`}
                onClick={() => onChange(items.filter((_, i) => i !== idx))}
                className="text-[var(--ink-600)] hover:text-[var(--ink-900)]"
              >
                ×
              </button>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

export function IntakeForm({ initialData, saving = false, errorMessage, onSave }: IntakeFormProps) {
  const [data, setData] = useState<IntakeData>(initialData);
  const [custName, setCustName] = useState('');
  const [custOutcome, setCustOutcome] = useState('');

  const addCustomer = () => {
    if (!custName.trim() || !custOutcome.trim()) return;
    const next: ReferenceCustomer = {
      name: custName.trim(),
      industry: null,
      size: null,
      outcome: custOutcome.trim(),
    };
    setData((prev) => ({
      ...prev,
      reference_customers: [...prev.reference_customers, next],
    }));
    setCustName('');
    setCustOutcome('');
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void onSave(data);
  };

  return (
    <Surface variant="card" className="p-[var(--s-5)]">
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="flex items-center justify-between gap-3">
          <h2 className="type-card-title">Structured Product Intake</h2>
          <NavyPill type="submit" disabled={saving}>
            {saving ? 'Saving...' : 'Save intake'}
          </NavyPill>
        </div>

        {errorMessage ? (
          <p className="text-[13px] text-[var(--bad)]">{errorMessage}</p>
        ) : null}

        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <div>
            <label className="block text-[13px] font-medium text-[var(--ink-900)]">
              Product name
            </label>
            <input
              type="text"
              value={data.product_name ?? ''}
              placeholder="Not set (missing)"
              onChange={(e) =>
                setData((prev) => ({ ...prev, product_name: e.target.value.trim() || null }))
              }
              className="glass-input mt-1 w-full px-3 py-1.5 text-[13px] text-[var(--ink-900)]"
            />
          </div>
          <div>
            <label className="block text-[13px] font-medium text-[var(--ink-900)]">
              One-liner
            </label>
            <input
              type="text"
              value={data.one_liner ?? ''}
              placeholder="Not set (missing)"
              onChange={(e) =>
                setData((prev) => ({ ...prev, one_liner: e.target.value.trim() || null }))
              }
              className="glass-input mt-1 w-full px-3 py-1.5 text-[13px] text-[var(--ink-900)]"
            />
          </div>
        </div>

        <StringListField
          label="Core features"
          items={data.features}
          placeholder="Add a product feature"
          onChange={(features) => setData((prev) => ({ ...prev, features }))}
        />
        <StringListField
          label="Capabilities"
          items={data.capabilities}
          placeholder="Add a capability"
          onChange={(capabilities) => setData((prev) => ({ ...prev, capabilities }))}
        />
        <StringListField
          label="Technical constraints"
          items={data.constraints}
          placeholder="Add a technical constraint"
          onChange={(constraints) => setData((prev) => ({ ...prev, constraints }))}
        />

        <div className="space-y-2">
          <label className="block text-[13px] font-medium text-[var(--ink-900)]">
            Reference customers
          </label>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            <input
              type="text"
              value={custName}
              onChange={(e) => setCustName(e.target.value)}
              placeholder="Customer name"
              className="glass-input px-3 py-1.5 text-[13px] text-[var(--ink-900)]"
            />
            <input
              type="text"
              value={custOutcome}
              onChange={(e) => setCustOutcome(e.target.value)}
              placeholder="Measured outcome"
              className="glass-input px-3 py-1.5 text-[13px] text-[var(--ink-900)]"
            />
            <NavyPill type="button" onClick={addCustomer}>
              Add customer
            </NavyPill>
          </div>
          {data.reference_customers.map((c, idx) => (
            <div
              key={`${c.name}-${idx}`}
              className="glass-tile flex items-center justify-between px-3 py-1.5 text-[12px]"
            >
              <span className="text-[var(--ink-900)]">
                {c.name} — {c.outcome}
              </span>
              <button
                type="button"
                aria-label={`Remove ${c.name}`}
                onClick={() =>
                  setData((prev) => ({
                    ...prev,
                    reference_customers: prev.reference_customers.filter((_, i) => i !== idx),
                  }))
                }
                className="text-[var(--ink-600)] hover:text-[var(--ink-900)]"
              >
                ×
              </button>
            </div>
          ))}
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
          <div>
            <label className="block text-[13px] font-medium text-[var(--ink-900)]">
              Pricing model
            </label>
            <input
              type="text"
              value={data.pricing.model ?? ''}
              placeholder="e.g. Seat + Usage"
              onChange={(e) =>
                setData((prev) => ({
                  ...prev,
                  pricing: { ...prev.pricing, model: e.target.value.trim() || null },
                }))
              }
              className="glass-input mt-1 w-full px-3 py-1.5 text-[13px] text-[var(--ink-900)]"
            />
          </div>
          <div>
            <label className="block text-[13px] font-medium text-[var(--ink-900)]">
              ACV min
            </label>
            <input
              type="number"
              min={0}
              value={data.pricing.acv_min ?? ''}
              onChange={(e) =>
                setData((prev) => ({
                  ...prev,
                  pricing: {
                    ...prev.pricing,
                    acv_min: e.target.value === '' ? null : Number(e.target.value),
                  },
                }))
              }
              className="glass-input mt-1 w-full px-3 py-1.5 text-[13px] text-[var(--ink-900)]"
            />
          </div>
          <div>
            <label className="block text-[13px] font-medium text-[var(--ink-900)]">
              ACV max
            </label>
            <input
              type="number"
              min={0}
              value={data.pricing.acv_max ?? ''}
              onChange={(e) =>
                setData((prev) => ({
                  ...prev,
                  pricing: {
                    ...prev.pricing,
                    acv_max: e.target.value === '' ? null : Number(e.target.value),
                  },
                }))
              }
              className="glass-input mt-1 w-full px-3 py-1.5 text-[13px] text-[var(--ink-900)]"
            />
          </div>
          <div>
            <label className="block text-[13px] font-medium text-[var(--ink-900)]">
              Geography notes
            </label>
            <input
              type="text"
              value={data.geography_notes ?? ''}
              placeholder="Optional"
              onChange={(e) =>
                setData((prev) => ({
                  ...prev,
                  geography_notes: e.target.value.trim() || null,
                }))
              }
              className="glass-input mt-1 w-full px-3 py-1.5 text-[13px] text-[var(--ink-900)]"
            />
          </div>
        </div>
      </form>
    </Surface>
  );
}
