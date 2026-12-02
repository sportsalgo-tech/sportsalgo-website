import { EventEmitter } from 'events';
import type { IncomingMessage, ServerResponse } from 'http';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import healthHandler from '../../api/admin/health';
import snapshotHandler from '../../api/admin/snapshot';
import dashboardHandler from '../../api/admin/dashboard';
import bookingsHandler from '../../api/admin/bookings';

function createMockReq(method: string, headers: Record<string, string> = {}, body?: unknown): IncomingMessage {
  const req = new EventEmitter() as IncomingMessage;
  req.method = method;
  req.headers = headers;
  req.url = '/api/admin/test';

  if (body !== undefined) {
    queueMicrotask(() => {
      req.emit('data', Buffer.from(JSON.stringify(body), 'utf8'));
      req.emit('end');
    });
  } else {
    queueMicrotask(() => {
      req.emit('end');
    });
  }
  return req;
}

function createMockRes() {
  const headers: Record<string, string | string[]> = {};
  let rawBody = '';

  const resObj = {
    statusCode: 200,
    setHeader(name: string, val: string | string[]) {
      headers[name.toLowerCase()] = val;
      return resObj;
    },
    getHeader(name: string) {
      return headers[name.toLowerCase()];
    },
    writeHead(code: number) {
      resObj.statusCode = code;
      return resObj;
    },
    end(chunk?: string | Buffer) {
      if (chunk) rawBody += chunk.toString();
      return resObj;
    },
    status(code: number) {
      resObj.statusCode = code;
      return resObj;
    },
    json(data: unknown) {
      rawBody = JSON.stringify(data);
      return resObj;
    },
  };

  const res = resObj as unknown as ServerResponse;

  return {
    res,
    getStatus: () => resObj.statusCode,
    getHeaders: () => headers,
    getJson: () => (rawBody ? JSON.parse(rawBody) : null),
  };
}

describe('Admin API endpoints (/api/admin/*)', () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    process.env = { ...originalEnv };
    delete process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
    delete process.env.FIREBASE_SERVICE_ACCOUNT_PATH;
    delete process.env.FIREBASE_PROJECT_ID;
    delete process.env.FIREBASE_CLIENT_EMAIL;
    delete process.env.FIREBASE_PRIVATE_KEY;
    delete process.env.ADMIN_ALLOWED_EMAILS;
    delete process.env.ADMIN_ALLOWED_EMAIL;
    delete process.env.ADMIN_ALLOWED_UID;
  });

  afterEach(() => {
    process.env = originalEnv;
    vi.restoreAllMocks();
  });

  it('health endpoint returns safe boolean readiness without leaking secrets and enforces no-store', async () => {
    process.env.APPS_SCRIPT_ADMIN_URL = 'https://script.google.com/macros/s/test/exec';
    process.env.APPS_SCRIPT_ADMIN_SECRET = 'super_secret_do_not_expose';
    process.env.ENABLE_SHEETS_WRITES = 'false';

    const { res, getStatus, getHeaders, getJson } = createMockRes();
    await healthHandler(createMockReq('GET'), res);

    expect(getStatus()).toBe(200);
    expect(String(getHeaders()['cache-control'])).toContain('no-store');
    const body = getJson();
    expect(body.success).toBe(true);
    expect(body.data.appsScriptUrlConfigured).toBe(true);
    expect(body.data.appsScriptSecretConfigured).toBe(true);
    expect(body.data.writeMode).toBe('disabled');
    expect(JSON.stringify(body)).not.toContain('super_secret_do_not_expose');
    expect(JSON.stringify(body)).not.toContain('script.google.com');
  });

  it('rejects unauthenticated requests on snapshot, dashboard, and bookings with 503/401', async () => {
    // When Firebase Admin is not configured -> 503
    for (const handler of [snapshotHandler, dashboardHandler, bookingsHandler]) {
      const { res, getStatus, getJson } = createMockRes();
      await handler(createMockReq('GET'), res);
      expect(getStatus()).toBe(503);
      expect(getJson().success).toBe(false);
    }

    // When Firebase Admin env vars are set + allowlist configured, missing Bearer token -> 401
    process.env.FIREBASE_PROJECT_ID = 'sportsalgo-pwa';
    process.env.FIREBASE_CLIENT_EMAIL = 'admin@sportsalgo-pwa.iam.gserviceaccount.com';
    process.env.FIREBASE_PRIVATE_KEY = '-----BEGIN PRIVATE KEY-----\\nabc\\n-----END PRIVATE KEY-----';
    process.env.ADMIN_ALLOWED_EMAILS = 'Sehgal.piyush.91@gmail.com,sanidhya494@gmail.com,bhomeruturaj@gmail.com';

    for (const handler of [snapshotHandler, dashboardHandler, bookingsHandler]) {
      const { res, getStatus, getJson } = createMockRes();
      await handler(createMockReq('GET'), res);
      expect(getStatus()).toBe(401);
      expect(getJson().success).toBe(false);
    }
  });
});
