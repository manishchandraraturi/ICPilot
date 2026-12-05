import { spawn } from 'node:child_process';
import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { chromium } from 'playwright';

const PORT = 3099;
const BASE_URL = `http://127.0.0.1:${PORT}`;
const OUT_DIR = resolve(process.cwd(), 'evidence', 'P8');

async function waitForServer(url: string, timeoutMs = 45_000): Promise<void> {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.status < 500) return;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`Timed out waiting for ${url}`);
}

async function main() {
  await mkdir(OUT_DIR, { recursive: true });
  const server = spawn('npx.cmd', ['next', 'start', '-p', String(PORT), '-H', '127.0.0.1'], {
    stdio: 'ignore',
    shell: true,
  });

  try {
    await waitForServer(`${BASE_URL}/api/health`);
    const browser = await chromium.launch();
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.goto(`${BASE_URL}/competitors`, { waitUntil: 'load' });
    await page.evaluate(() => document.fonts.ready);

    const fontCheck = await page.evaluate(() => {
      const bodyStyle = getComputedStyle(document.body);
      const hasItalic = Array.from(document.querySelectorAll('*')).some(
        (el) => getComputedStyle(el).fontStyle === 'italic',
      );
      return {
        fontFamily: bodyStyle.fontFamily,
        hasItalic,
      };
    });

    const outPath = resolve(OUT_DIR, 'competitors-1440x900.png');
    await page.screenshot({ path: outPath, fullPage: true });
    await browser.close();

    console.log(
      JSON.stringify({
        screenshot: outPath,
        fontFamily: fontCheck.fontFamily,
        hasItalic: fontCheck.hasItalic,
        pageErrors: pageErrors.length,
      }),
    );
  } finally {
    server.kill();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
