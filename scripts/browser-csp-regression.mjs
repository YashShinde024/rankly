// Run against a production server: node scripts/browser-csp-regression.mjs
import assert from 'node:assert/strict';
import { chromium } from '@playwright/test';

const browser = await chromium.launch({ executablePath: chromium.executablePath() });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const errors = [];
page.on('pageerror', e => errors.push(e.message));
page.on('console', m => { if (m.type() === 'error' && /content security policy|hydrat/i.test(m.text())) errors.push(m.text()); });
const base = process.env.RANKLY_TEST_URL || 'http://localhost:3015';
const first = await fetch(base + '/');
const second = await fetch(base + '/');
const policy = first.headers.get('content-security-policy') || '';
const nonce = policy.match(/'nonce-([^']+)'/)?.[1];
assert.ok(nonce && policy.includes("'strict-dynamic'"), 'document nonce CSP');
assert.notEqual(policy, second.headers.get('content-security-policy'), 'document nonce must change');
assert.ok((await first.text()).includes(`nonce="${nonce}"`), 'HTML scripts receive the document nonce');
const probe = await browser.newPage();
await probe.goto(base + '/', { waitUntil: 'domcontentloaded' });
const cspProbe = await probe.evaluate(async () => {
  let blocked = false;
  document.addEventListener('securitypolicyviolation', () => { blocked = true; });
  const button = document.createElement('button');
  button.setAttribute('onclick', 'window.__ranklyCspProbe = true');
  document.body.appendChild(button);
  button.click();
  await new Promise(resolve => setTimeout(resolve, 250));
  return { blocked, executed: Boolean(window.__ranklyCspProbe) };
});
assert.deepEqual(cspProbe, { blocked: true, executed: false }, 'CSP must block unauthorized inline event handlers');
await probe.close();
const visit = async path => { await page.goto(base + path, { waitUntil: 'domcontentloaded' }); await page.waitForTimeout(1200); };
const dismiss = async () => {
  const reject = page.getByRole('button', { name: 'Reject Optional' });
  if (await reject.isVisible()) { await reject.click(); await assert.doesNotReject(() => reject.waitFor({ state: 'hidden', timeout: 5000 })); }
};
try {
  await visit('/');
  await dismiss(); // Requires hydration; the pre-rendered button alone cannot pass.
  await page.evaluate(() => { window.__navigationMarker = 'alive'; });
  await page.locator('a[href="/about"]').first().click();
  await page.waitForURL('**/about');
  assert.equal(await page.evaluate(() => window.__navigationMarker), 'alive', 'navigation must be client-side');
  await page.goBack(); await page.waitForURL(base + '/');
  await page.goForward(); await page.waitForURL('**/about');
  await page.reload(); await page.waitForTimeout(2000); await dismiss();
  await visit('/seo-analyzer'); await dismiss();
  const question = page.getByRole('button', {name: 'What is the difference between an SEO analyzer and a ranking tracker?'});
  await question.click();
  assert.equal(await question.getAttribute('aria-expanded'), 'false');
  for (const path of ['/aeo-analyzer', '/aeo-audit', '/ai-visibility', '/geo-analyzer', '/geo-audit', '/seo-audit', '/website-analyzer']) {
    await visit(path);
    const input = page.locator('input').first();
    await input.fill('example.com');
    assert.equal(await input.inputValue(), 'example.com', `${path} input interaction`);
  }
  for (const path of ['/blog', '/resources']) {
    await visit(path);
    assert.ok(await page.locator('h1').first().isVisible(), `${path} heading`);
  }
  await visit('/login');
  await page.getByRole('button', {name: 'Create account'}).click();
  await page.getByRole('button', {name: 'Sign up with Google'}).waitFor();
  await page.evaluate(() => { window.__navigationMarker = 'alive'; });
  await page.getByRole('link', {name: 'Home', exact: true}).click();
  await page.waitForURL(base + '/');
  assert.equal(await page.evaluate(() => window.__navigationMarker), 'alive', 'login-to-home navigation must be client-side');
  await visit('/signup');
  await page.getByRole('button', {name: 'Sign up with Google'}).waitFor();
  await page.waitForTimeout(1000);
  assert.deepEqual(errors, [], 'CSP and hydration errors');
  console.log('PASS: consent, client navigation, history, refresh, analyzer and authentication UI; no CSP/hydration errors');
} catch (error) {
  console.error('Browser errors:', errors);
  throw error;
} finally { await browser.close(); }
