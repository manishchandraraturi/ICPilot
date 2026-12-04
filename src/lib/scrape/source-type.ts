import type { SourceType } from './types';

export function classifySourceType(args: {
  url: string;
  title?: string;
  text?: string;
}): SourceType {
  const u = args.url.toLowerCase();
  const combined = `${u} ${(args.title ?? '').toLowerCase()} ${(args.text ?? '').slice(0, 500).toLowerCase()}`;

  if (
    u.includes('sec.gov') ||
    u.includes('mca.gov.in') ||
    u.includes('sedar') ||
    u.includes('companieshouse.gov.uk') ||
    /\/(10-k|10-q|8-k|s-1|filings)\b/.test(u) ||
    combined.includes('form 10-k') ||
    combined.includes('annual filing')
  ) {
    return 'filing';
  }

  if (
    u.includes('greenhouse.io') ||
    u.includes('lever.co') ||
    u.includes('workable.com') ||
    u.includes('ashbyhq.com') ||
    u.includes('myworkdayjobs.com') ||
    u.includes('smartrecruiters.com') ||
    (/\/(careers|jobs)\b/.test(u) &&
      (combined.includes('responsibilities') ||
        combined.includes('qualifications') ||
        combined.includes('apply now')))
  ) {
    return 'job_posting';
  }

  if (
    u.includes('prnewswire.com') ||
    u.includes('businesswire.com') ||
    u.includes('globenewswire.com') ||
    /\/(press-release|newsroom|press)\b/.test(u) ||
    combined.includes('for immediate release')
  ) {
    return 'press';
  }

  if (u.startsWith('http://') || u.startsWith('https://')) {
    return 'website';
  }

  return 'other';
}
