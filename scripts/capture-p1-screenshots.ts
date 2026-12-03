import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { chromium } from '@playwright/test';

const PORT = 3099;
const BASE_URL = `http://127.0.0.1:${PORT}`;
const VIEWPORTS = [
  { name: '1440x900', width: 1440, height: 900 },
  { name: '1280x800', width: 1280, height: 800 },
  { name: '1024x768', width: 1024, height: 768 },
  { name: '768x1024', width: 768, height: 1024 },
] as const;

async function waitForServer(url: string, timeoutMs = 20000): Promise<void> {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.ok) {
        return;
      }
    } catch {
      // Server still starting
    }
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new Error(`Timed out waiting for ${url}`);
}

async function main(): Promise<void> {
  const outDir = resolve(process.cwd(), 'evidence', 'P1');
  mkdirSync(outDir, { recursive: true });

  const server = spawn('npx.cmd', ['next', 'start', '-p', String(PORT)], {
    stdio: 'ignore',
    shell: true,
  });

  try {
    await waitForServer(`${BASE_URL}/design-preview`);
    const browser = await chromium.launch();
    try {
      for (const vp of VIEWPORTS) {
        const page = await browser.newPage({ viewport: { width: vp.width, height: vp.height } });
        const consoleErrors: string[] = [];
        const pageErrors: string[] = [];

        page.on('console', (msg) => {
          if (msg.type() === 'error') {
            consoleErrors.push(msg.text());
          }
        });
        page.on('pageerror', (err) => {
          pageErrors.push(err.message);
        });

        await page.goto(`${BASE_URL}/design-preview`, { waitUntil: 'load' });
        await page.evaluate(() => document.fonts.ready);
        await page.waitForTimeout(300);

        const fontCheck = await page.evaluate(() => {
          const bodyStyle = getComputedStyle(document.body);
          const allElements = Array.from(document.querySelectorAll('*'));
          const hasItalic = allElements.some((el) => getComputedStyle(el).fontStyle === 'italic');
          return { fontFamily: bodyStyle.fontFamily, hasItalic };
        });

        const filePath = resolve(outDir, `design-preview-${vp.name}.png`);
        await page.screenshot({ path: filePath, fullPage: false });

        console.log(
          `${vp.name}: saved=${filePath} | font=${fontCheck.fontFamily} | hasItalic=${fontCheck.hasItalic} | consoleErrors=${consoleErrors.length} | pageErrors=${pageErrors.length}`,
        );

        if (fontCheck.hasItalic || consoleErrors.length > 0 || pageErrors.length > 0) {
          throw new Error(
            `Verification failed at ${vp.name}: hasItalic=${fontCheck.hasItalic}, consoleErrors=${consoleErrors.join('; ')}, pageErrors=${pageErrors.join('; ')}`,
          );
        }
        await page.close();
      }
    } finally {
      await browser.close();
    }
  } finally {
    if (server.pid) {
      spawn('taskkill', ['/PID', String(server.pid), '/T', '/F'], { stdio: 'ignore' });
    }
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
