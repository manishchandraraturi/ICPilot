import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT_DIR = process.cwd();
const HEX_COLOR_PATTERN = /#[0-9a-fA-F]{3,8}\b/;
const RGB_COLOR_PATTERN = /\brgba?\s*\(/;
const ITALIC_PATTERN = /\bitalic\b/;

function collectComponentFiles(dir: string): string[] {
  const entries = readdirSync(dir);
  const files: string[] = [];
  for (const entry of entries) {
    const fullPath = join(dir, entry);
    if (statSync(fullPath).isDirectory()) {
      files.push(...collectComponentFiles(fullPath));
    } else if (entry.endsWith('.ts') || entry.endsWith('.tsx')) {
      files.push(fullPath);
    }
  }
  return files;
}

function findStyleViolations(source: string): string[] {
  const violations: string[] = [];
  if (HEX_COLOR_PATTERN.test(source)) {
    violations.push('hardcoded hex color');
  }
  if (RGB_COLOR_PATTERN.test(source)) {
    violations.push('hardcoded rgb/rgba color');
  }
  if (ITALIC_PATTERN.test(source)) {
    violations.push('italic style');
  }
  return violations;
}

describe('design tokens and glass.css', () => {
  it('defines all required CSS variables in src/styles/tokens.css', () => {
    const tokensCss = readFileSync(resolve(ROOT_DIR, 'src/styles/tokens.css'), 'utf8');
    const requiredTokens = [
      '--bg-top',
      '--bg-upper',
      '--bg-mid',
      '--bg-lower',
      '--bg-bottom',
      '--bg-base',
      '--page-gradient',
      '--ink-900',
      '--ink-600',
      '--glass-1',
      '--glass-2',
      '--glass-3',
      '--r-card',
      '--r-folder',
      '--r-tile',
      '--r-chip',
      '--r-callout',
      '--sidebar-w',
      '--topnav-h',
      '--header-h',
    ];

    for (const token of requiredTokens) {
      expect(tokensCss).toContain(`${token}:`);
    }
  });

  it('defines glass surface classes and backdrop-filter fallback in src/styles/glass.css', () => {
    const glassCss = readFileSync(resolve(ROOT_DIR, 'src/styles/glass.css'), 'utf8');

    expect(glassCss).toContain('.glass');
    expect(glassCss).toContain('.glass-chip');
    expect(glassCss).toContain('.glass-solid');
    expect(glassCss).toContain('.glass-tile');
    expect(glassCss).toContain('@supports not (backdrop-filter');
  });

  it('contains zero hardcoded hex/rgb colors or italic styles in src/components/** (negative test)', () => {
    const componentFiles = collectComponentFiles(resolve(ROOT_DIR, 'src/components'));
    expect(componentFiles.length).toBeGreaterThan(0);

    for (const filePath of componentFiles) {
      const content = readFileSync(filePath, 'utf8');
      expect(findStyleViolations(content), `Violation in ${filePath}`).toEqual([]);
    }

    // Self-check: prove the detector catches synthetic violations.
    expect(findStyleViolations('const bad = "text-[#173041]";')).toContain('hardcoded hex color');
    expect(findStyleViolations('const bad = "italic";')).toContain('italic style');
    expect(findStyleViolations('const bad = "rgba(255,255,255,0.5)";')).toContain(
      'hardcoded rgb/rgba color',
    );
  });
});
