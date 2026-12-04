import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { chromium } from '@playwright/test';

const PORT = 3099;
const BASE_URL = `http://127.0.0.1:${PORT}`;

async function waitForServer(url: string, timeoutMs = 20_000): Promise<void> {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {
      // Server still starting
    }
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new Error(`Timed out waiting for ${url}`);
}

async function main(): Promise<void> {
  const outDir = resolve(process.cwd(), 'evidence', 'P4');
  mkdirSync(outDir, { recursive: true });

  const server = spawn('npx.cmd', ['next', 'start', '-p', String(PORT)], {
    stdio: 'ignore',
    shell: true,
  });

  try {
    await waitForServer(`${BASE_URL}/api/health`);
    const browser = await chromium.launch();
    try {
      const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
      const consoleErrors: string[] = [];
      const pageErrors: string[] = [];

      page.on('console', (msg) => {
        if (msg.type() === 'error') consoleErrors.push(msg.text());
      });
      page.on('pageerror', (err) => {
        pageErrors.push(err.message);
      });

      await page.goto(`${BASE_URL}/intake`, { waitUntil: 'load' });
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(300);

      const fontInfo = await page.evaluate(() => {
        const bodyStyle = window.getComputedStyle(document.body);
        const hasItalic = Array.from(document.querySelectorAll('*')).some(
          (el) => window.getComputedStyle(el).fontStyle === 'italic',
        );
        return { fontFamily: bodyStyle.fontFamily, hasItalic };
      });

      const outPath = resolve(outDir, 'intake-1440x900.png');
      await page.screenshot({ path: outPath, fullPage: false });

      console.log(
        JSON.stringify({
          screenshot: 'evidence/P4/intake-1440x900.png',
          fontFamily: fontInfo.fontFamily,
          hasItalic: fontInfo.hasItalic,
          consoleErrors: consoleErrors.length,
          pageErrors: pageErrors.length,
        }),
      );
    } finally {
      await browser.close();
    }
  } finally {
    server.kill();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
