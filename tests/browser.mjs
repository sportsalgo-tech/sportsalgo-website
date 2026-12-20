import { chromium } from 'playwright-core';
import { createServer } from 'vite';
import assert from 'node:assert/strict';
const app = await createServer({ server: { host: '127.0.0.1', port: 0 } });
await app.listen();
const base = 'http://127.0.0.1:' + app.httpServer.address().port;
let browser;
try {
  for (const path of [
    '/api/me',
    '/api/admin',
    '/api/admin/auth/verify',
    '/api/admin/snapshot',
    '/api/admin/health',
  ]) {
    const response = await fetch(base + path);
    console.log(path, response.status);
    assert.equal(response.status, 401);
  }
  browser = await chromium.launch({
    channel: process.env.BROWSER_CHANNEL || 'msedge',
    headless: true,
  });
  const page = await browser.newPage({ serviceWorkers: 'block' });
  page.setDefaultTimeout(5000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message.slice(0, 140)));
  let exchanges = 0;
  const user = {
    id: '00000000-0000-4000-8000-000000000001',
    email: 'test@example.org',
    user_metadata: {},
  };
  const profile = { ...user, name: 'Player', phone: null };
  await page.route('**/*', async (route) => {
    const req = route.request(),
      url = new URL(req.url());
    if (url.pathname === '/auth/v1/authorize') {
      assert.equal(url.searchParams.get('provider'), 'google');
      assert.ok(url.searchParams.get('code_challenge'));
      assert.equal(url.searchParams.get('redirect_to'), base + '/auth/callback');
      return route.fulfill({
        status: 302,
        headers: { location: base + '/auth/callback?code=test' },
      });
    }
    if (url.pathname === '/auth/v1/token') {
      exchanges++;
      return route.fulfill({
        json: {
          access_token: 'mock-access',
          refresh_token: 'mock-refresh',
          expires_in: 3600,
          token_type: 'bearer',
          user,
        },
      });
    }
    if (url.pathname === '/auth/v1/logout') return route.fulfill({ status: 204 });
    if (url.origin !== base) return route.abort();
    if (url.pathname === '/api/me') {
      if (req.method() === 'POST') Object.assign(profile, req.postDataJSON());
      return route.fulfill({ json: { profile } });
    }
    if (url.pathname.startsWith('/api/'))
      return route.fulfill({ json: { bookings: [], videos: [] } });
    return route.continue();
  });
  const visit = async (path) => {
    await page.goto(base + path, { waitUntil: 'domcontentloaded' });
  };
  await visit('/auth/callback?error=access_denied');
  await page.waitForSelector('#retry:visible');
  assert.ok(page.url().endsWith('/auth/callback'));
  await visit('/auth/callback?code=invalid');
  await page.waitForSelector('#retry:visible');
  await visit('/book?service=coverage&demo=1');
  const google = page.getByText('Continue with Google', { exact: true });
  await google.waitFor();
  await google.click();
  await page.waitForSelector('input[name=phone]');
  await page.fill('input[name=phone]', '+919999999999');
  await page.getByText('SAVE AND CONTINUE', { exact: false }).click();
  await page.waitForURL('**/book?service=coverage&demo=1');
  assert.equal(exchanges, 1);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForSelector('form');
  assert.equal(await page.evaluate(async () => !!(await window.SA.getSession())), true);
  const widths = [320, 360, 375, 390, 412, 430, 768, 1024, 1440];
  async function check(path) {
    await visit(path);
    await page.waitForTimeout(250);
    for (const width of widths) {
      await page.setViewportSize({ width, height: 860 });
      await page.waitForTimeout(75);
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - innerWidth
      );
      if (overflow > 1)
        console.log(
          await page.evaluate(() =>
            [...document.querySelectorAll('body *')]
              .filter((el) => el.getBoundingClientRect().right > innerWidth + 2)
              .slice(0, 5)
              .map(
                (el) =>
                  el.tagName + ' ' + el.className + ' ' + el.textContent.slice(0, 20)
              )
          )
        );
      if (overflow > 1) errors.push(path + ' overflow ' + width + ' by ' + overflow);
    }
    console.log(path, 'checked', widths.length);
  }
  for (const path of [
    '/book',
    '/account',
    '/contact',
    '/connect',
    '/home',
    '/about',
    '/process',
    '/faq',
    '/services',
    '/watch',
    '/admin-v4',
  ])
    await check(path);
  await page.evaluate(() => window.SA.logout().catch(() => {})).catch(() => {});
  await page.waitForTimeout(300);
  assert.equal(await page.evaluate(() => localStorage.getItem('sa-auth')), null);
  await check('/login');
  await google.waitFor();
  await check('/admin/');
  await page.getByText(/Continue with Google/i).waitFor();
  assert.deepEqual(errors, []);
  console.log('Browser checks passed with intercepted OAuth and APIs.');
} catch (e) {
  console.error(e.message.slice(0, 900));
  process.exitCode = 1;
} finally {
  await browser?.close();
  await app.close();
}
