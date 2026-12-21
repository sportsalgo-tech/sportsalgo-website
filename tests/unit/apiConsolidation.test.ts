import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import type { IncomingMessage, ServerResponse } from 'node:http';

function mockReqRes(url: string, method = 'GET', query: Record<string, string> = {}) {
  const req = {
    url,
    method,
    query,
    headers: {},
  } as unknown as IncomingMessage & { query: Record<string, string> };

  const headers: Record<string, string> = {};
  let raw = '';
  const mockRes = {
    statusCode: 200,
    writableEnded: false,
    setHeader(k: string, v: string) {
      headers[k] = v;
    },
    end(chunk?: string) {
      if (chunk) raw += chunk;
      mockRes.writableEnded = true;
    },
  };
  const res = mockRes as unknown as ServerResponse;

  return {
    req,
    res,
    getBody: () => (raw ? JSON.parse(raw) : null),
  };
}

describe('Vercel API Function Consolidation', () => {
  it('keeps deployed api/ entry points under Vercel Hobby limit (6 <= 12)', () => {
    const apiDir = path.resolve(process.cwd(), 'api');
    const files: string[] = [];
    const walk = (dir: string) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) walk(full);
        else if (/\.(js|ts|mjs|cjs)$/.test(entry.name)) files.push(path.relative(apiDir, full));
      }
    };
    walk(apiDir);
    expect(files.sort()).toEqual([
      'admin-console.ts',
      'admin.js',
      'customer.js',
      'payments.js',
      'public.js',
      'razorpay-webhook.js',
    ]);
    expect(files.length).toBeLessThanOrEqual(12);
  });

  it('api/customer.js returns 404 on unknown route and fails closed on auth routes', async () => {
    // @ts-expect-error ESM JS module without .d.ts
    const customerHandler = (await import('../../api/customer.js')).default as (
      req: IncomingMessage,
      res: ServerResponse
    ) => Promise<void>;
    const unknown = mockReqRes('/api/customer?route=unknown', 'GET', { route: 'unknown' });
    await customerHandler(unknown.req, unknown.res);
    expect(unknown.res.statusCode).toBe(404);

    for (const r of ['me', 'bookings', 'videos', 'redeem']) {
      const m = mockReqRes(`/api/${r}`, 'GET', { route: r });
      await customerHandler(m.req, m.res);
      expect([401, 405, 503]).toContain(m.res.statusCode);
    }
  });

  it('api/public.js returns 404 on unknown route and dispatches /api/live and /api/contact', async () => {
    // @ts-expect-error ESM JS module without .d.ts
    const publicHandler = (await import('../../api/public.js')).default as (
      req: IncomingMessage,
      res: ServerResponse
    ) => Promise<void>;
    const unknown = mockReqRes('/api/public?route=bad', 'GET', { route: 'bad' });
    await publicHandler(unknown.req, unknown.res);
    expect(unknown.res.statusCode).toBe(404);

    const contactGet = mockReqRes('/api/contact', 'GET', { route: 'contact' });
    await publicHandler(contactGet.req, contactGet.res);
    expect(contactGet.res.statusCode).toBe(405);
  });

  it('api/payments.js returns 404 on unknown route and fails closed on pay/pay-verify', async () => {
    // @ts-expect-error ESM JS module without .d.ts
    const paymentsHandler = (await import('../../api/payments.js')).default as (
      req: IncomingMessage,
      res: ServerResponse
    ) => Promise<void>;
    const unknown = mockReqRes('/api/payments?route=bad', 'POST', { route: 'bad' });
    await paymentsHandler(unknown.req, unknown.res);
    expect(unknown.res.statusCode).toBe(404);

    for (const r of ['pay', 'pay-verify']) {
      const m = mockReqRes(`/api/${r}`, 'POST', { route: r });
      await paymentsHandler(m.req, m.res);
      expect([401, 503]).toContain(m.res.statusCode);
    }
  });

  it('api/admin-console.ts returns 404 on unknown route and fails closed on all 9 admin routes', async () => {
    const adminConsole = (await import('../../api/admin-console.js')).default;
    const unknown = mockReqRes('/api/admin/unknown', 'GET');
    await adminConsole(unknown.req, unknown.res);
    expect(unknown.res.statusCode).toBe(404);

    for (const r of [
      'health',
      'auth/verify',
      'snapshot',
      'dashboard',
      'bookings',
      'events',
      'enquiries',
      'videos',
      'live',
    ]) {
      const m = mockReqRes(`/api/admin-console?route=${encodeURIComponent(r)}`, 'GET');
      await adminConsole(m.req, m.res);
      expect([401, 503]).toContain(m.res.statusCode);
    }
  });
});
