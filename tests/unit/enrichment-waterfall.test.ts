import { describe, expect, it } from 'vitest';
import { verifyDomainMx } from '@/lib/enrichment';

describe('P11/11c verifyDomainMx', () => {
  it('returns mxValid: true when MX records exist', async () => {
    const res = await verifyDomainMx('acme.example', async () => [
      { exchange: 'mx1.acme.example', priority: 10 },
    ]);
    expect(res.mxValid).toBe(true);
    expect(res.mxRecords).toEqual(['mx1.acme.example']);
  });

  it('returns mxValid: false on NXDOMAIN or error without throwing', async () => {
    const res = await verifyDomainMx('nonexistent.example', async () => {
      throw new Error('queryMx ENOTFOUND');
    });
    expect(res.mxValid).toBe(false);
    expect(res.mxRecords).toEqual([]);
  });
});
