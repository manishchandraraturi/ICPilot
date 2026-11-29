import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

function parseEnvKeys(exampleContent: string): string[] {
  const keys: string[] = [];
  for (const rawLine of exampleContent.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) {
      continue;
    }
    const match = /^([A-Z][A-Z0-9_]*)=/.exec(line);
    if (match?.[1]) {
      keys.push(match[1]);
    }
  }
  return keys;
}

function stripQuotes(value: string): string {
  const trimmed = value.trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return trimmed.slice(1, -1);
  }
  return trimmed.replace(/\s+#.*$/, '').trim();
}

function parseDotEnvFile(content: string): Record<string, string> {
  const result: Record<string, string> = {};
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) {
      continue;
    }
    const normalized = line.startsWith('export ') ? line.slice('export '.length).trim() : line;
    const eqIndex = normalized.indexOf('=');
    if (eqIndex <= 0) {
      continue;
    }
    const key = normalized.slice(0, eqIndex).trim();
    const rawValue = normalized.slice(eqIndex + 1);
    result[key] = stripQuotes(rawValue);
  }
  return result;
}

function main(): void {
  const rootDir = process.cwd();
  const examplePath = resolve(rootDir, '.env.example');
  const localPath = resolve(rootDir, '.env.local');

  if (!existsSync(examplePath)) {
    console.error('Missing .env.example in repository root.');
    process.exitCode = 0;
    return;
  }

  const expectedKeys = parseEnvKeys(readFileSync(examplePath, 'utf8'));
  const hasLocalFile = existsSync(localPath);
  const localValues = hasLocalFile ? parseDotEnvFile(readFileSync(localPath, 'utf8')) : {};

  const setKeys: string[] = [];
  const missingKeys: string[] = [];

  for (const key of expectedKeys) {
    const value = process.env[key] ?? localValues[key];
    if (typeof value === 'string' && value.trim().length > 0) {
      setKeys.push(key);
    } else {
      missingKeys.push(key);
    }
  }

  console.log('Environment check (variable names only; values are never printed)');
  console.log(
    `Source: .env.example (${expectedKeys.length} variables) | .env.local: ${hasLocalFile ? 'present' : 'not found'}`,
  );

  console.log(`\nSet (${setKeys.length}):`);
  for (const key of setKeys) {
    console.log(`  - ${key}`);
  }
  if (setKeys.length === 0) {
    console.log('  (none)');
  }

  console.log(`\nMissing (${missingKeys.length}):`);
  for (const key of missingKeys) {
    console.log(`  - ${key}`);
  }
  if (missingKeys.length === 0) {
    console.log('  (none)');
  }
}

main();
