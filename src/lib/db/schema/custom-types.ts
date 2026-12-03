import { customType } from 'drizzle-orm/pg-core';

/** Custom pgvector Drizzle column type mapping vector(768) <-> number[]. */
export const vector768 = customType<{ data: number[]; driverData: string }>({
  dataType() {
    return 'vector(768)';
  },
  toDriver(value: number[]): string {
    return `[${value.join(',')}]`;
  },
  fromDriver(value: string): number[] {
    return value
      .replace(/^\[|\]$/g, '')
      .split(',')
      .filter((s) => s.length > 0)
      .map(Number);
  },
});
