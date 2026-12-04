export interface SicEntry {
  code: string;
  title: string;
  division: string;
}

export const OFFICIAL_SIC_CODES: readonly SicEntry[] = [
  { code: '7372', title: 'Prepackaged Software', division: 'Services' },
  { code: '7371', title: 'Computer Programming Services', division: 'Services' },
  { code: '7373', title: 'Computer Integrated Systems Design', division: 'Services' },
  { code: '7374', title: 'Computer Processing and Data Preparation', division: 'Services' },
  { code: '6021', title: 'National Commercial Banks', division: 'Finance, Insurance, and Real Estate' },
  { code: '6099', title: 'Functions Related to Depository Banking', division: 'Finance, Insurance, and Real Estate' },
  { code: '6282', title: 'Investment Advice', division: 'Finance, Insurance, and Real Estate' },
  { code: '6324', title: 'Hospital and Medical Service Plans', division: 'Finance, Insurance, and Real Estate' },
  { code: '8062', title: 'General Medical and Surgical Hospitals', division: 'Services' },
  { code: '8011', title: 'Offices and Clinics of Doctors of Medicine', division: 'Services' },
  { code: '2834', title: 'Pharmaceutical Preparations', division: 'Manufacturing' },
  { code: '5961', title: 'Catalog and Mail-Order Houses', division: 'Retail Trade' },
  { code: '4225', title: 'General Warehousing and Storage', division: 'Transportation and Public Utilities' },
  { code: '4213', title: 'Trucking, Except Local', division: 'Transportation and Public Utilities' },
  { code: '8742', title: 'Management Consulting Services', division: 'Services' },
  { code: '8711', title: 'Engineering Services', division: 'Services' },
  { code: '3674', title: 'Semiconductors and Related Devices', division: 'Manufacturing' },
  { code: '3714', title: 'Motor Vehicle Parts and Accessories', division: 'Manufacturing' },
  { code: '3721', title: 'Aircraft', division: 'Manufacturing' },
  { code: '4911', title: 'Electric Services', division: 'Transportation and Public Utilities' },
  { code: '8221', title: 'Colleges, Universities, and Professional Schools', division: 'Services' },
  { code: '4813', title: 'Telephone Communications', division: 'Transportation and Public Utilities' },
  { code: '7311', title: 'Advertising Agencies', division: 'Services' },
  { code: '8111', title: 'Legal Services', division: 'Services' },
  { code: '8721', title: 'Accounting, Auditing, and Bookkeeping Services', division: 'Services' },
  { code: '7361', title: 'Employment Agencies', division: 'Services' },
  { code: '6512', title: 'Operators of Nonresidential Buildings', division: 'Finance, Insurance, and Real Estate' },
  { code: '1542', title: 'General Contractors-Nonresidential Buildings', division: 'Construction' },
  { code: '7011', title: 'Hotels and Motels', division: 'Services' },
] as const;

const SIC_BY_CODE = new Map<string, SicEntry>(
  OFFICIAL_SIC_CODES.map((entry) => [entry.code, entry]),
);

export function isValidSicCode(code: string): boolean {
  return SIC_BY_CODE.has(code.trim());
}

export function lookupSic(code: string): SicEntry | null {
  return SIC_BY_CODE.get(code.trim()) ?? null;
}
