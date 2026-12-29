import crypto from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { createRequire } from 'node:module';
import 'web-push';
import { requireAdmin, database } from '../auth/admin.js';
import { readJsonBody, sendJson, setNoCacheJsonHeaders } from '../http/apiHelpers.js';

let _pushModule: ReturnType<NodeRequire> | null = null;
function getPush() {
  if (!_pushModule) {
    _pushModule = createRequire(import.meta.url)('../v4/_lib/push.js');
  }
  return _pushModule;
}

function timingSafeMatch(a: string, b: string): boolean {
  const x = Buffer.from(a, 'utf8');
  const y = Buffer.from(b, 'utf8');
  return x.length > 0 && x.length === y.length && crypto.timingSafeEqual(x, y);
}

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  setNoCacheJsonHeaders(res);

  const url = new URL(req.url || '/', 'http://localhost');
  const qRoute = url.searchParams.get('route') || '';
  const subRoute = qRoute.startsWith('push/')
    ? qRoute.slice('push/'.length)
    : url.pathname.replace(/^\/api\/admin\/push\/?/, '').replace(/\/+$/, '');

  // Scheduled/external retry dispatcher: requires PUSH_DISPATCH_SECRET or admin JWT
  if (subRoute === 'dispatch') {
    if (req.method !== 'POST') {
      sendJson(res, 405, { success: false, error: 'Method Not Allowed' });
      return;
    }
    const dispatchSecret = process.env.PUSH_DISPATCH_SECRET || '';
    const authHeader = String(req.headers.authorization || '');
    const bearer = /^Bearer\s+(.+)$/i.exec(authHeader)?.[1] || '';
    const secretOk = dispatchSecret && bearer && timingSafeMatch(bearer, dispatchSecret);
    if (!secretOk) {
      const admin = await requireAdmin(req, res);
      if (!admin) return;
    }
    try {
      const result = await getPush().dispatchDueEvents(database(), { limit: 10 });
      sendJson(res, 200, { success: true, data: result });
    } catch (err) {
      sendJson(res, 500, {
        success: false,
        error: err instanceof Error ? err.message : 'Push dispatch failed.',
      });
    }
    return;
  }

  const admin = await requireAdmin(req, res);
  if (!admin) return;
  const db = database();

  try {
    if (subRoute === 'public-key') {
      if (req.method !== 'GET') {
        sendJson(res, 405, { success: false, error: 'Method Not Allowed' });
        return;
      }
      const cfg = getPush().getPushConfig();
      sendJson(res, 200, {
        success: true,
        data: { enabled: cfg.enabled, configured: cfg.configured, publicKey: cfg.publicKey },
      });
      return;
    }

    if (subRoute === 'status') {
      if (req.method !== 'GET') {
        sendJson(res, 405, { success: false, error: 'Method Not Allowed' });
        return;
      }
      const endpoint = url.searchParams.get('endpoint') || '';
      const status = await getPush().getDeviceStatus(db, admin.uid, endpoint);
      sendJson(res, 200, { success: true, data: status });
      return;
    }

    if (subRoute === 'subscribe') {
      if (req.method === 'POST') {
        const body = (await readJsonBody(req)) as Record<string, unknown>;
        const sub = await getPush().registerSubscription(db, admin.uid, body);
        sendJson(res, 200, { success: true, data: { subscription: sub } });
        return;
      }
      if (req.method === 'DELETE') {
        const body = (await readJsonBody(req).catch(() => ({}))) as Record<string, unknown>;
        const endpoint = body?.endpoint ? String(body.endpoint) : url.searchParams.get('endpoint') || '';
        const out = await getPush().deactivateSubscription(db, admin.uid, endpoint || null);
        sendJson(res, 200, { success: true, data: out });
        return;
      }
      sendJson(res, 405, { success: false, error: 'Method Not Allowed' });
      return;
    }

    if (subRoute === 'test') {
      if (req.method !== 'POST') {
        sendJson(res, 405, { success: false, error: 'Method Not Allowed' });
        return;
      }
      const body = (await readJsonBody(req)) as Record<string, unknown>;
      const out = await getPush().sendTestNotification(db, admin.uid, String(body?.endpoint || ''));
      sendJson(res, 200, { success: true, data: out });
      return;
    }

    sendJson(res, 404, { success: false, error: 'Push route not found' });
  } catch (err) {
    const status = (err as { status?: number }).status || 400;
    sendJson(res, status, {
      success: false,
      error: err instanceof Error ? err.message : 'Push operation failed.',
    });
  }
}
