export interface NaicsEntry {
  code: string;
  title: string;
  sector: string;
}

export const OFFICIAL_NAICS_CODES: readonly NaicsEntry[] = [
  { code: '513210', title: 'Software Publishers', sector: 'Information' },
  { code: '541511', title: 'Custom Computer Programming Services', sector: 'Professional Services' },
  { code: '541512', title: 'Computer Systems Design Services', sector: 'Professional Services' },
  {
    code: '518210',
    title: 'Computing Infrastructure Providers, Data Processing, Web Hosting, and Related Services',
    sector: 'Information',
  },
  { code: '522110', title: 'Commercial Banking', sector: 'Finance and Insurance' },
  {
    code: '522320',
    title: 'Financial Transactions Processing, Reserve, and Clearinghouse Activities',
    sector: 'Finance and Insurance',
  },
  { code: '523930', title: 'Investment Advice', sector: 'Finance and Insurance' },
  {
    code: '524114',
    title: 'Direct Health and Medical Insurance Carriers',
    sector: 'Finance and Insurance',
  },
  { code: '622110', title: 'General Medical and Surgical Hospitals', sector: 'Health Care' },
  { code: '621111', title: 'Offices of Physicians', sector: 'Health Care' },
  { code: '325412', title: 'Pharmaceutical Preparation Manufacturing', sector: 'Manufacturing' },
  { code: '454110', title: 'Electronic Shopping and Mail-Order Houses', sector: 'Retail Trade' },
  { code: '493110', title: 'General Warehousing and Storage', sector: 'Transportation and Warehousing' },
  {
    code: '484121',
    title: 'General Freight Trucking, Long-Distance, Truckload',
    sector: 'Transportation and Warehousing',
  },
  {
    code: '541614',
    title: 'Process, Physical Distribution, and Logistics Consulting Services',
    sector: 'Professional Services',
  },
  {
    code: '541611',
    title: 'Administrative Management and General Management Consulting Services',
    sector: 'Professional Services',
  },
  { code: '541330', title: 'Engineering Services', sector: 'Professional Services' },
  { code: '334413', title: 'Semiconductor and Related Device Manufacturing', sector: 'Manufacturing' },
  { code: '336390', title: 'Other Motor Vehicle Parts Manufacturing', sector: 'Manufacturing' },
  { code: '336411', title: 'Aircraft Manufacturing', sector: 'Manufacturing' },
  { code: '221118', title: 'Other Electric Power Generation', sector: 'Utilities' },
  { code: '611310', title: 'Colleges, Universities, and Professional Schools', sector: 'Educational Services' },
  { code: '517111', title: 'Wired Telecommunications Carriers', sector: 'Information' },
  { code: '541810', title: 'Advertising Agencies', sector: 'Professional Services' },
  { code: '541110', title: 'Offices of Lawyers', sector: 'Professional Services' },
  { code: '541219', title: 'Other Accounting Services', sector: 'Professional Services' },
  { code: '561311', title: 'Employment Placement Agencies', sector: 'Administrative Services' },
  { code: '531120', title: 'Lessors of Nonresidential Buildings', sector: 'Real Estate' },
  { code: '236220', title: 'Commercial and Institutional Building Construction', sector: 'Construction' },
  { code: '721110', title: 'Hotels and Motels', sector: 'Accommodation and Food Services' },
] as const;

const NAICS_BY_CODE = new Map<string, NaicsEntry>(
  OFFICIAL_NAICS_CODES.map((entry) => [entry.code, entry]),
);

export function isValidNaicsCode(code: string): boolean {
  return NAICS_BY_CODE.has(code.trim());
}

export function lookupNaics(code: string): NaicsEntry | null {
  return NAICS_BY_CODE.get(code.trim()) ?? null;
}
