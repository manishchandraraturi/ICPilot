import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';

const EVIDENCE_DIR = path.resolve(process.cwd(), 'evidence', 'P11');
const SCREENSHOT_PATH = path.join(EVIDENCE_DIR, 'enrichment-1440x900.png');
const PORT = 3097;
const BASE_URL = `http://localhost:${PORT}`;

async function waitForServer(url: string, timeoutMs = 45000) {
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
  throw new Error(`Server at ${url} did not become ready within ${timeoutMs}ms`);
}

async function main() {
  fs.mkdirSync(EVIDENCE_DIR, { recursive: true });

  const server = spawn('npx.cmd', ['next', 'start', '-p', String(PORT)], {
    stdio: 'inherit',
    shell: true,
  });

  try {
    await waitForServer(`${BASE_URL}/enrichment`);
    const browser = await chromium.launch();
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    await page.goto(`${BASE_URL}/enrichment`, { waitUntil: 'networkidle' });
    await page.screenshot({ path: SCREENSHOT_PATH, fullPage: false });
    await browser.close();
    console.log(`Saved screenshot to ${SCREENSHOT_PATH}`);
  } finally {
    server.kill();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
