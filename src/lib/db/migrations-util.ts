import { createHash } from 'node:crypto';
import { AppError } from '@/lib/errors';

/** Computes a deterministic SHA-256 hex checksum for a SQL migration file. */
export function computeMigrationChecksum(sqlContent: string): string {
  return createHash('sha256').update(sqlContent, 'utf8').digest('hex');
}

/** Ensures an already-applied migration has not been modified on disk. */
export function verifyMigrationChecksum(
  filename: string,
  expectedChecksum: string,
  actualChecksum: string,
): void {
  if (expectedChecksum !== actualChecksum) {
    throw new AppError(
      'INTERNAL',
      `Applied migration "${filename}" was modified on disk (checksum mismatch). Migrations are append-only.`,
    );
  }
}
