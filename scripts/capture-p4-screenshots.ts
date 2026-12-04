import { spawn } from 'node:child_process';
import fs from 'node:fs';
import { chromium } from 'playwright';

async function waitForHealth(url: string, timeoutMs = 20_000): Promise<void> {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new Error(`Server did not become ready at ${url}`);
}

async function main() {
  fs.mkdirSync('evidence/P4', { recursive: true });
  const srv = spawn('npx', ['next', 'start', '-p', '3099'], {
    shell: true,
    stdio: 'ignore',
  });

  try {
    await waitForHealth('http://localhost:3099/api/health');
    const browser = await chromium.launch();
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });

    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.goto('http://localhost:3099/intake', { waitUntil: 'networkidle' });
    await page.waitForTimeout(300);

    const fontInfo = await page.evaluate(() => {
      const bodyStyle = window.getComputedStyle(document.body);
      const hasItalic = Array.from(document.querySelectorAll('*')).some(
        (el) => window.getComputedStyle(el).fontStyle === 'italic',
      );
      return { fontFamily: bodyStyle.fontFamily, hasItalic };
    });

    await page.screenshot({ path: 'evidence/P4/intake-1440x900.png', fullPage: false });
    await browser.close();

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
    srv.kill();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
