import { chromium } from 'playwright';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';

const BASE = 'https://192.168.0.54:9000';
const OUT = path.join(process.cwd(), 'docs/ui-testing/screenshots');

const PAGES = [
  { file: 'SNAP-SCN-01-loading.png', url: `${BASE}/pam/scanner/scanners` },
  { file: 'SNAP-SCN-02-login.png', url: `${BASE}/pam/scanner/scanners` },
  { file: 'SNAP-DSC-01-discovery.png', url: `${BASE}/pam/discover/accounts` },
  { file: 'SNAP-FT-01-audit.png', url: `${BASE}/pam/sftp-file-transfer-audit-logs` },
  { file: 'SNAP-SCN-07-file-activity.png', url: `${BASE}/pam/scanner/file-activity` },
  { file: 'SNAP-SCN-09-file-review.png', url: `${BASE}/pam/scanner/file-review` },
];

await mkdir(OUT, { recursive: true });
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({
  ignoreHTTPSErrors: true,
  viewport: { width: 1440, height: 900 },
});
const page = await context.newPage();

for (const { file, url } of PAGES) {
  try {
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 });
    await page.waitForTimeout(3500);
    await page.screenshot({ path: path.join(OUT, file), fullPage: true });
    console.log('ok', file);
  } catch (e) {
    console.error('fail', file, e.message);
  }
}

await browser.close();
