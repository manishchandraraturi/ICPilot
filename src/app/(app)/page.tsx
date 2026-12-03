import Link from 'next/link';
import { Surface } from '@/components/glass';

export default function HomePage() {
  return (
    <Surface className="p-[var(--s-6)]">
      <h2 className="type-card-title">Welcome to ICPilot</h2>
      <p className="mt-2 max-w-xl type-sublabel">
        No product intake or discovered leads yet. Start by describing your product to generate a
        verified Ideal Customer Profile.
      </p>
      <div className="mt-[var(--s-5)]">
        <Link
          href="/intake"
          className="focus-ring inline-flex h-[44px] items-center justify-center rounded-[var(--r-chip)] bg-[var(--ink-900)] px-[var(--s-5)] text-[14px] font-medium text-[var(--ink-on-navy)] hover:bg-[var(--ink-800)]"
        >
          Start Product Intake
        </Link>
      </div>
    </Surface>
  );
}
