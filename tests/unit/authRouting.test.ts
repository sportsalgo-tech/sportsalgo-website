import fs from 'fs';
import path from 'path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

interface SAAuthApi {
  enabled: boolean;
  demo: boolean;
  live: boolean;
  sanitizeRedirect: (raw: string | null | undefined, fallback?: string) => string;
  isProtectedRoute: (pathname?: string) => boolean;
  buildLoginUrl: (target?: string) => string;
  getPostLoginTarget: () => string;
  requireAuth: (opts?: { redirect?: string; redirectOnUnauth?: boolean }) => Promise<unknown>;
  oauth: (rawPhone: string) => Promise<string>;
}

function loadAccountModule(): SAAuthApi {
  const code = fs.readFileSync(path.resolve(process.cwd(), 'site/account.js'), 'utf8');
  new Function(code)();
  return (window as unknown as { SA: SAAuthApi }).SA;
}

describe('Centralized Authentication Routing (site/account.js)', () => {
  const originalUrl = window.location.href;

  beforeEach(() => {
    const w = window as unknown as Record<string, unknown>;
    delete w.SA;
    delete w.SA_CONFIG;
    delete w.supabase;
    window.localStorage.clear();
    window.history.replaceState({}, '', '/');
  });

  afterEach(() => {
    vi.restoreAllMocks();
    window.history.replaceState({}, '', originalUrl);
  });

  it('rejects open-redirect payloads, unknown routes, and login loops', () => {
    window.history.replaceState({}, '', '/');
    const sa = loadAccountModule();

    const unsafe = [
      'https://evil.com/phish',
      'http://evil.com',
      '//evil.com/book',
      '///evil.com',
      '/\\evil.com',
      'javascript:alert(1)',
      'data:text/html,hi',
      'user@evil.com/book',
      '/login',
      '/Login.dc.html',
      '/login?redirect=/book',
      '/api/bookings',
      '/not-a-route',
      '',
    ];

    for (const payload of unsafe) {
      expect(sa.sanitizeRedirect(payload, '/account')).toBe('/account');
    }
  });

  it('preserves valid internal destinations and query/hash parameters', () => {
    const sa = loadAccountModule();

    expect(sa.sanitizeRedirect('/book?service=coverage-highlights&sport=cricket')).toBe(
      '/book?service=coverage-highlights&sport=cricket'
    );
    expect(sa.sanitizeRedirect('Book.dc.html?service=0')).toBe('/book?service=0');
    expect(sa.sanitizeRedirect('/Account.dc.html#videos')).toBe('/account#videos');
    expect(sa.sanitizeRedirect('/watch#v=vid-123')).toBe('/watch#v=vid-123');
    expect(sa.sanitizeRedirect('/connect')).toBe('/connect');
    expect(sa.sanitizeRedirect('Main.dc.html')).toBe('/');
  });

  it('distinguishes protected routes from public routes and builds login redirect URLs', () => {
    const sa = loadAccountModule();

    for (const priv of ['/book', '/Book.dc.html', '/account', '/Account.dc.html', '/watch', '/Watch.dc.html']) {
      expect(sa.isProtectedRoute(priv)).toBe(true);
    }

    for (const pub of ['/', '/home', '/connect', '/services', '/process', '/about', '/faq', '/contact', '/login']) {
      expect(sa.isProtectedRoute(pub)).toBe(false);
    }

    expect(sa.buildLoginUrl('/book?service=coverage-highlights')).toBe(
      '/login?redirect=%2Fbook%3Fservice%3Dcoverage-highlights'
    );

    window.history.replaceState({}, '', '/login?redirect=%2Fbook%3Fservice%3D0');
    expect(sa.getPostLoginTarget()).toBe('/book?service=0');

    window.history.replaceState({}, '', '/login?redirect=https%3A%2F%2Fevil.com');
    expect(sa.getPostLoginTarget()).toBe('/account');

    window.history.replaceState({}, '', '/login');
    expect(sa.getPostLoginTarget()).toBe('/account');
  });

  it('never simulates authentication when Supabase credentials are blank', async () => {
    (window as unknown as { SA_CONFIG: Record<string, string> }).SA_CONFIG = {
      SUPABASE_URL: '',
      SUPABASE_PUBLISHABLE_KEY: '',
    };

    window.history.replaceState({}, '', '/?demo=1');
    localStorage.setItem('sa-demo-on','1');
    const sa = loadAccountModule();
    expect(sa.live).toBe(false);
    expect(sa.demo).toBe(false);
    expect(sa.enabled).toBe(false);

    const authResult = await sa.requireAuth({ redirectOnUnauth: false });
    expect(authResult).toBeNull();

    await expect(sa.oauth('9876543210')).rejects.toThrow(/not configured/i);
  });
});
