'use client';

import { useState } from 'react';
import { NavyPill, Surface } from '@/components/glass';
import type { FounderProfileRecord } from '@/lib/graph/founder-profile';

export interface FounderProfileFormProps {
  initialProfile: FounderProfileRecord;
}

export function FounderProfileForm({ initialProfile }: FounderProfileFormProps) {
  const [fullName, setFullName] = useState(initialProfile.fullName ?? '');
  const [linkedinUrl, setLinkedinUrl] = useState(initialProfile.linkedinUrl ?? '');
  const [senderName, setSenderName] = useState(initialProfile.senderName ?? '');
  const [senderEmail, setSenderEmail] = useState(initialProfile.senderEmail ?? '');
  const [physicalAddress, setPhysicalAddress] = useState(initialProfile.physicalAddress ?? '');
  const [employers, setEmployers] = useState(initialProfile.employers);
  const [schools, setSchools] = useState(initialProfile.schools);
  const [saving, setSaving] = useState(false);
  const [statusText, setStatusText] = useState<string | null>(null);
  const [errorText, setErrorText] = useState<string | null>(null);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setStatusText(null);
    setErrorText(null);
    try {
      const res = await fetch('/api/settings/founder-profile', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName: fullName.trim() || null,
          linkedinUrl: linkedinUrl.trim() || null,
          senderName: senderName.trim() || null,
          senderEmail: senderEmail.trim() || null,
          physicalAddress: physicalAddress.trim() || null,
          employers,
          schools,
        }),
      });
      const json = (await res.json()) as { error?: { message?: string } };
      if (!res.ok) {
        setErrorText(json.error?.message ?? 'Failed to save founder profile');
        return;
      }
      setStatusText('Founder profile saved.');
    } catch {
      setErrorText('Network error while saving founder profile');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Surface className="space-y-[var(--s-4)] p-[var(--s-5)]">
      <h2 className="text-[16px] font-medium text-[var(--ink-900)]">
        Founder Profile &amp; Warm-Intro Background
      </h2>
      <form onSubmit={handleSave} className="space-y-[var(--s-4)]">
        <div className="grid gap-[var(--s-3)] md:grid-cols-2">
          <label className="block space-y-1 text-[12px]">
            <span className="text-[var(--ink-600)]">Full Name</span>
            <input
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="w-full rounded-[var(--r-md)] border border-[var(--border)] bg-[var(--surface-solid)] px-3 py-1.5 text-[var(--ink-900)]"
            />
          </label>
          <label className="block space-y-1 text-[12px]">
            <span className="text-[var(--ink-600)]">LinkedIn URL</span>
            <input
              type="url"
              value={linkedinUrl}
              onChange={(e) => setLinkedinUrl(e.target.value)}
              className="w-full rounded-[var(--r-md)] border border-[var(--border)] bg-[var(--surface-solid)] px-3 py-1.5 text-[var(--ink-900)]"
            />
          </label>
          <label className="block space-y-1 text-[12px]">
            <span className="text-[var(--ink-600)]">Sender Name</span>
            <input
              type="text"
              value={senderName}
              onChange={(e) => setSenderName(e.target.value)}
              className="w-full rounded-[var(--r-md)] border border-[var(--border)] bg-[var(--surface-solid)] px-3 py-1.5 text-[var(--ink-900)]"
            />
          </label>
          <label className="block space-y-1 text-[12px]">
            <span className="text-[var(--ink-600)]">Sender Email</span>
            <input
              type="email"
              value={senderEmail}
              onChange={(e) => setSenderEmail(e.target.value)}
              className="w-full rounded-[var(--r-md)] border border-[var(--border)] bg-[var(--surface-solid)] px-3 py-1.5 text-[var(--ink-900)]"
            />
          </label>
        </div>

        <label className="block space-y-1 text-[12px]">
          <span className="text-[var(--ink-600)]">Physical Address (CAN-SPAM)</span>
          <input
            type="text"
            value={physicalAddress}
            onChange={(e) => setPhysicalAddress(e.target.value)}
            className="w-full rounded-[var(--r-md)] border border-[var(--border)] bg-[var(--surface-solid)] px-3 py-1.5 text-[var(--ink-900)]"
          />
        </label>

        <div className="space-y-[var(--s-2)]">
          <div className="flex items-center justify-between">
            <span className="text-[12px] font-medium text-[var(--ink-900)]">Past Employers</span>
            <button
              type="button"
              onClick={() =>
                setEmployers([...employers, { company: '', title: null, start_year: null, end_year: null }])
              }
              className="text-[12px] text-[var(--ink-900)] underline"
            >
              Add Employer
            </button>
          </div>
          {employers.map((emp, idx) => (
            <div key={idx} className="grid grid-cols-3 gap-2">
              <input
                type="text"
                placeholder="Company"
                value={emp.company}
                onChange={(e) => {
                  const next = [...employers];
                  next[idx] = { ...emp, company: e.target.value };
                  setEmployers(next);
                }}
                className="rounded-[var(--r-md)] border border-[var(--border)] bg-[var(--surface-solid)] px-2.5 py-1 text-[12px]"
              />
              <input
                type="text"
                placeholder="Title"
                value={emp.title ?? ''}
                onChange={(e) => {
                  const next = [...employers];
                  next[idx] = { ...emp, title: e.target.value || null };
                  setEmployers(next);
                }}
                className="rounded-[var(--r-md)] border border-[var(--border)] bg-[var(--surface-solid)] px-2.5 py-1 text-[12px]"
              />
              <button
                type="button"
                onClick={() => setEmployers(employers.filter((_, i) => i !== idx))}
                className="text-left text-[11px] text-[var(--ink-600)] underline"
              >
                Remove
              </button>
            </div>
          ))}
        </div>

        <div className="space-y-[var(--s-2)]">
          <div className="flex items-center justify-between">
            <span className="text-[12px] font-medium text-[var(--ink-900)]">Schools</span>
            <button
              type="button"
              onClick={() =>
                setSchools([...schools, { school: '', degree: null, start_year: null, end_year: null }])
              }
              className="text-[12px] text-[var(--ink-900)] underline"
            >
              Add School
            </button>
          </div>
          {schools.map((sch, idx) => (
            <div key={idx} className="grid grid-cols-3 gap-2">
              <input
                type="text"
                placeholder="School"
                value={sch.school}
                onChange={(e) => {
                  const next = [...schools];
                  next[idx] = { ...sch, school: e.target.value };
                  setSchools(next);
                }}
                className="rounded-[var(--r-md)] border border-[var(--border)] bg-[var(--surface-solid)] px-2.5 py-1 text-[12px]"
              />
              <input
                type="text"
                placeholder="Degree"
                value={sch.degree ?? ''}
                onChange={(e) => {
                  const next = [...schools];
                  next[idx] = { ...sch, degree: e.target.value || null };
                  setSchools(next);
                }}
                className="rounded-[var(--r-md)] border border-[var(--border)] bg-[var(--surface-solid)] px-2.5 py-1 text-[12px]"
              />
              <button
                type="button"
                onClick={() => setSchools(schools.filter((_, i) => i !== idx))}
                className="text-left text-[11px] text-[var(--ink-600)] underline"
              >
                Remove
              </button>
            </div>
          ))}
        </div>

        {statusText ? <p className="text-[12px] text-[var(--ink-700)]">{statusText}</p> : null}
        {errorText ? <p className="text-[12px] text-[var(--danger)]">{errorText}</p> : null}

        <div className="flex justify-end">
          <NavyPill type="submit" disabled={saving}>
            {saving ? 'Saving...' : 'Save Founder Profile'}
          </NavyPill>
        </div>
      </form>
    </Surface>
  );
}
