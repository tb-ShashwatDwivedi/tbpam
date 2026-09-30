import { chromium } from 'playwright';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';

const BASE = 'https://192.168.0.54:9000';
const TARGET = `${BASE}/pam/scanner/scanners`;
const USER = 'guacadmin';
const PASS = 'Admin@12345';
const OUT = path.join(process.cwd(), 'docs/ui-testing/screenshots');

const shots = [];

async function snap(page, name) {
  const file = path.join(OUT, `${name}.png`);
  await page.screenshot({ path: file, fullPage: true });
  shots.push({ name, file });
  console.log('saved', file);
}

await mkdir(OUT, { recursive: true });

const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ ignoreHTTPSErrors: true });
const page = await context.newPage();

try {
  await page.goto(TARGET, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForTimeout(2000);
  await snap(page, '01-initial-page');

  const userField = page.locator('input[type="text"], input[name="username"], input#username, input[placeholder*="user" i]').first();
  const passField = page.locator('input[type="password"]').first();
  if (await userField.count() && await passField.count()) {
    await userField.fill(USER);
    await passField.fill(PASS);
    await snap(page, '02-login-filled');
    const submit = page.locator('button[type="submit"], button:has-text("Sign"), button:has-text("Log")').first();
    if (await submit.count()) {
      await submit.click();
      await page.waitForTimeout(5000);
      await snap(page, '03-after-login');
    }
  }

  await page.goto(TARGET, { waitUntil: 'networkidle', timeout: 60000 }).catch(() => {});
  await page.waitForTimeout(3000);
  await snap(page, '04-scanner-integration');

  const checkHealth = page.getByRole('button', { name: /check health/i });
  if (await checkHealth.count()) {
    await checkHealth.click();
    await page.waitForTimeout(8000);
    await snap(page, '05-after-health-check');
  }
} catch (err) {
  console.error(err);
  await snap(page, '99-error-state');
}

await browser.close();
console.log(JSON.stringify(shots, null, 2));
