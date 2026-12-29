import { describe, it, expect, beforeEach } from 'vitest';
import { createRequire } from 'node:module';
import type { IncomingMessage, ServerResponse } from 'node:http';

const reqCjs = createRequire(import.meta.url);
const push = reqCjs('../../server/v4/_lib/push.js') as {
  validatePushSubscription: (sub: unknown) => { ok: boolean; error?: string };
  getPushConfig: () => { enabled: boolean; configured: boolean; publicKey: string | null };
  sendTestNotification: (db: unknown, uid: string, ep: string) => Promise<unknown>;
  __setSender: (fn: unknown) => void;
  __resetRateLimit: () => void;
};

function mockReqRes(url: string, method = 'GET') {
  const req = { url, method, headers: {} } as unknown as IncomingMessage;
  let raw = '';
  const mockRes = {
    statusCode: 200,
    writableEnded: false,
    setHeader() {},
    end(chunk?: string) {
      if (chunk) raw += chunk;
      mockRes.writableEnded = true;
    },
  };
  return { req, res: mockRes as unknown as ServerResponse, getBody: () => (raw ? JSON.parse(raw) : null) };
}

describe('Admin PWA VAPID Push Security & Validation', () => {
  beforeEach(() => {
    push.__resetRateLimit();
  });

  it('rejects SSRF / private / unapproved push endpoints and accepts major browser push services', () => {
    const validKeys = { p256dh: 'BOr7_valid_p256dh_key_value_1234567890', auth: 'valid_auth_123456' };
    expect(push.validatePushSubscription({ endpoint: 'http://fcm.googleapis.com/fcm/send/1', keys: validKeys }).ok).toBe(false);
    expect(push.validatePushSubscription({ endpoint: 'https://localhost/push', keys: validKeys }).ok).toBe(false);
    expect(push.validatePushSubscription({ endpoint: 'https://127.0.0.1/push', keys: validKeys }).ok).toBe(false);
    expect(push.validatePushSubscription({ endpoint: 'https://169.254.169.254/latest/meta-data', keys: validKeys }).ok).toBe(false);
    expect(push.validatePushSubscription({ endpoint: 'https://evil.example.com/push', keys: validKeys }).ok).toBe(false);

    expect(push.validatePushSubscription({ endpoint: 'https://fcm.googleapis.com/fcm/send/abc', keys: validKeys }).ok).toBe(true);
    expect(push.validatePushSubscription({ endpoint: 'https://updates.push.services.mozilla.com/wpush/v2/abc', keys: validKeys }).ok).toBe(true);
    expect(push.validatePushSubscription({ endpoint: 'https://web.push.apple.com/Q123', keys: validKeys }).ok).toBe(true);
  });

  it('gracefully reports unconfigured when VAPID keys are absent', () => {
    const origPub = process.env.VAPID_PUBLIC_KEY;
    const origPriv = process.env.VAPID_PRIVATE_KEY;
    delete process.env.VAPID_PUBLIC_KEY;
    delete process.env.VAPID_PRIVATE_KEY;
    const cfg = push.getPushConfig();
    expect(cfg.configured).toBe(false);
    expect(cfg.publicKey).toBeNull();
    if (origPub !== undefined) process.env.VAPID_PUBLIC_KEY = origPub;
    if (origPriv !== undefined) process.env.VAPID_PRIVATE_KEY = origPriv;
  });

  it('rejects unauthenticated access to all /api/admin/push/* endpoints including dispatch', async () => {
    const adminConsole = (await import('../../api/admin-console.js')).default;
    for (const [route, method] of [
      ['public-key', 'GET'],
      ['status', 'GET'],
      ['subscribe', 'POST'],
      ['subscribe', 'DELETE'],
      ['test', 'POST'],
      ['dispatch', 'POST'],
    ]) {
      const m = mockReqRes(`/api/admin/push/${route}`, method);
      await adminConsole(m.req, m.res);
      expect([401, 503]).toContain(m.res.statusCode);
    }
  });

  it('rate-limits repeated test notifications per administrator', async () => {
    process.env.VAPID_PUBLIC_KEY = 'B'.padEnd(65, 'A');
    process.env.VAPID_PRIVATE_KEY = 'P'.padEnd(43, 'B');
    process.env.VAPID_SUBJECT = 'mailto:admin@sportsalgo.in';
    push.__setSender(async () => ({ statusCode: 201 }));

    const fakeDb = {
      from: () => ({
        select: () => ({
          eq: () => ({
            eq: () => ({
              eq: () => ({
                maybeSingle: async () => ({
                  data: {
                    id: 's1',
                    endpoint: 'https://fcm.googleapis.com/fcm/send/1',
                    p256dh: 'BOr7_valid_p256dh_key_value_1234567890',
                    auth: 'valid_auth_123456',
                  },
                  error: null,
                }),
              }),
            }),
          }),
        }),
        update: () => ({ eq: async () => ({ error: null }) }),
      }),
    };

    const first = await push.sendTestNotification(fakeDb, 'adm-1', 'https://fcm.googleapis.com/fcm/send/1');
    expect(first).toEqual({ accepted: true, statusCode: 201 });
    await expect(
      push.sendTestNotification(fakeDb, 'adm-1', 'https://fcm.googleapis.com/fcm/send/1')
    ).rejects.toMatchObject({ status: 429 });
  });
});
