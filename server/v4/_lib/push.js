'use strict';

let _webpush = null;
function getWebPush() {
  if (!_webpush) {
    _webpush = require('web-push');
  }
  return _webpush;
}

const MAX_ATTEMPTS = 5;
const TEST_COOLDOWN_MS = 15000;
const testRateMap = new Map();

let _senderOverride = null;

function env(name, fallback = '') {
  const v = process.env[name];
  return v === undefined || v === '' ? fallback : String(v).trim();
}

function getPushConfig() {
  const enabled = env('PUSH_NOTIFICATIONS_ENABLED', 'true').toLowerCase() !== 'false';
  const publicKey = env('VAPID_PUBLIC_KEY');
  const privateKey = env('VAPID_PRIVATE_KEY');
  const subject = env('VAPID_SUBJECT', 'mailto:admin@sportsalgo.in');
  const validKeys =
    /^[A-Za-z0-9_-]{40,140}$/.test(publicKey) &&
    /^[A-Za-z0-9_-]{20,120}$/.test(privateKey);
  const validSubject = /^(mailto:[^\s@]+@[^\s@]+\.[^\s@]+|https:\/\/[^\s]+)$/i.test(subject);
  const configured = enabled && validKeys && validSubject;
  return {
    enabled,
    configured,
    publicKey: configured ? publicKey : null,
    privateKey: configured ? privateKey : null,
    subject,
  };
}

function isPrivateOrLocalHost(hostname) {
  const h = String(hostname || '').toLowerCase();
  if (!h) return true;
  if (h === 'localhost' || h === '127.0.0.1' || h === '::1' || h.endsWith('.local') || h.endsWith('.internal')) return true;
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(h) || h.includes(':')) return true;
  return false;
}

function isApprovedPushHost(hostname) {
  const h = String(hostname || '').toLowerCase();
  if (h === 'fcm.googleapis.com') return true;
  if (h === 'push.services.mozilla.com' || h.endsWith('.push.services.mozilla.com')) return true;
  if (h === 'web.push.apple.com' || h.endsWith('.push.apple.com')) return true;
  if (h.endsWith('.notify.windows.com')) return true;
  return false;
}

function validatePushSubscription(sub) {
  if (!sub || typeof sub !== 'object') return { ok: false, error: 'Subscription payload is required.' };
  const endpointRaw = String(sub.endpoint || '').trim();
  if (!endpointRaw || endpointRaw.length > 1000) return { ok: false, error: 'Invalid push endpoint.' };

  let url;
  try {
    url = new URL(endpointRaw);
  } catch {
    return { ok: false, error: 'Invalid push endpoint URL.' };
  }
  if (url.protocol !== 'https:') return { ok: false, error: 'Push endpoint must use HTTPS.' };
  if (url.username || url.password) return { ok: false, error: 'Push endpoint must not include credentials.' };
  if (url.port && url.port !== '443') return { ok: false, error: 'Push endpoint port is not permitted.' };
  if (isPrivateOrLocalHost(url.hostname) || !isApprovedPushHost(url.hostname)) {
    return { ok: false, error: 'Push endpoint host is not an approved Web Push service.' };
  }

  const keys = sub.keys && typeof sub.keys === 'object' ? sub.keys : {};
  const p256dh = String(keys.p256dh || '').trim();
  const auth = String(keys.auth || '').trim();
  if (!/^[A-Za-z0-9+/_-]{20,200}={0,2}$/.test(p256dh)) {
    return { ok: false, error: 'Invalid p256dh encryption key.' };
  }
  if (!/^[A-Za-z0-9+/_-]{12,100}={0,2}$/.test(auth)) {
    return { ok: false, error: 'Invalid auth encryption key.' };
  }

  const label = sub.deviceLabel ? String(sub.deviceLabel).trim().slice(0, 80) : null;
  const expiresAt =
    sub.expirationTime && Number.isFinite(Number(sub.expirationTime))
      ? new Date(Number(sub.expirationTime)).toISOString()
      : null;

  return {
    ok: true,
    endpoint: url.toString(),
    p256dh,
    auth,
    deviceLabel: label,
    expiresAt,
  };
}

function redactEndpoint(endpoint) {
  try {
    const u = new URL(endpoint);
    return `${u.origin}/...${u.pathname.slice(-8)}`;
  } catch {
    return '[invalid-endpoint]';
  }
}

async function sendWebPush(subscription, payloadObj, cfg) {
  const payload = JSON.stringify(payloadObj);
  if (Buffer.byteLength(payload, 'utf8') > 3800) {
    throw new Error('Push payload exceeds safe 3800-byte limit.');
  }
  if (_senderOverride) {
    return _senderOverride(subscription, payload, cfg);
  }
  return getWebPush().sendNotification(
    {
      endpoint: subscription.endpoint,
      keys: { p256dh: subscription.p256dh, auth: subscription.auth },
    },
    payload,
    {
      vapidDetails: {
        subject: cfg.subject,
        publicKey: cfg.publicKey,
        privateKey: cfg.privateKey,
      },
      TTL: 60 * 60 * 12,
      timeout: 8000,
    }
  );
}

async function registerSubscription(D, adminUserId, payload) {
  const val = validatePushSubscription(payload);
  if (!val.ok) {
    const e = new Error(val.error);
    e.status = 400;
    throw e;
  }

  const { data: existing, error: exErr } = await D.from('admin_push_subscriptions')
    .select('id, user_id, active')
    .eq('endpoint', val.endpoint)
    .maybeSingle();
  if (exErr) throw exErr;

  if (existing && existing.user_id !== adminUserId && existing.active) {
    const e = new Error('This device endpoint is already registered to another administrator.');
    e.status = 409;
    throw e;
  }

  const row = {
    user_id: adminUserId,
    endpoint: val.endpoint,
    p256dh: val.p256dh,
    auth: val.auth,
    device_label: val.deviceLabel,
    active: true,
    expires_at: val.expiresAt,
  };

  if (existing) {
    const { data, error } = await D.from('admin_push_subscriptions')
      .update(row)
      .eq('id', existing.id)
      .select('id, active, device_label, created_at, updated_at')
      .single();
    if (error) throw error;
    return data;
  }

  const { data, error } = await D.from('admin_push_subscriptions')
    .insert(row)
    .select('id, active, device_label, created_at, updated_at')
    .single();
  if (error) throw error;
  return data;
}

async function deactivateSubscription(D, adminUserId, endpoint) {
  let q = D.from('admin_push_subscriptions').update({ active: false }).eq('user_id', adminUserId);
  if (endpoint) {
    q = q.eq('endpoint', String(endpoint).trim());
  }
  const { error } = await q;
  if (error) throw error;
  return { deactivated: true };
}

async function getDeviceStatus(D, adminUserId, endpoint) {
  const cfg = getPushConfig();
  const { data: subs, error } = await D.from('admin_push_subscriptions')
    .select('id, endpoint, active, device_label, last_accepted_at')
    .eq('user_id', adminUserId)
    .eq('active', true);
  if (error) throw error;
  const activeList = subs || [];
  const current = endpoint ? activeList.find((s) => s.endpoint === String(endpoint).trim()) : null;
  return {
    enabled: cfg.enabled,
    configured: cfg.configured,
    registered: Boolean(current),
    activeDeviceCount: activeList.length,
    lastAcceptedAt: current?.last_accepted_at || null,
  };
}

async function sendTestNotification(D, adminUserId, endpoint) {
  const cfg = getPushConfig();
  if (!cfg.configured) {
    const e = new Error('VAPID push notifications are not configured on the server.');
    e.status = 503;
    throw e;
  }

  const lastTs = testRateMap.get(adminUserId) || 0;
  const now = Date.now();
  if (now - lastTs < TEST_COOLDOWN_MS) {
    const waitSec = Math.ceil((TEST_COOLDOWN_MS - (now - lastTs)) / 1000);
    const e = new Error(`Please wait ${waitSec}s before sending another test notification.`);
    e.status = 429;
    throw e;
  }

  const ep = String(endpoint || '').trim();
  if (!ep) {
    const e = new Error('Current device endpoint is required.');
    e.status = 400;
    throw e;
  }

  const { data: sub, error } = await D.from('admin_push_subscriptions')
    .select('*')
    .eq('user_id', adminUserId)
    .eq('endpoint', ep)
    .eq('active', true)
    .maybeSingle();
  if (error) throw error;
  if (!sub) {
    const e = new Error('This device is not registered for push notifications.');
    e.status = 404;
    throw e;
  }

  testRateMap.set(adminUserId, now);
  try {
    const resp = await sendWebPush(
      sub,
      {
        title: 'SportsAlgo Test Alert',
        body: 'Push notifications are active on this device.',
        tag: 'sa-push-test',
        url: '/admin/settings',
      },
      cfg
    );
    await D.from('admin_push_subscriptions')
      .update({ last_accepted_at: new Date().toISOString() })
      .eq('id', sub.id);
    return { accepted: true, statusCode: resp?.statusCode || 201 };
  } catch (err) {
    const code = Number(err?.statusCode || 0);
    if (code === 404 || code === 410) {
      await D.from('admin_push_subscriptions').update({ active: false }).eq('id', sub.id);
    }
    const e = new Error(
      code === 404 || code === 410
        ? 'Push subscription expired on provider. Re-enable notifications on this device.'
        : 'Push provider rejected or failed test delivery.'
    );
    e.status = code >= 400 && code < 500 ? 400 : 502;
    throw e;
  }
}

function computeNextRetryIso(attempts, retryAfterHeader) {
  const secFromHeader = Number(retryAfterHeader);
  if (Number.isFinite(secFromHeader) && secFromHeader > 0) {
    return new Date(Date.now() + Math.min(3600, secFromHeader) * 1000).toISOString();
  }
  const baseSec = Math.min(1800, 30 * Math.pow(4, Math.max(0, attempts - 1)));
  const jitterMs = Math.floor(Math.random() * 5000);
  return new Date(Date.now() + baseSec * 1000 + jitterMs).toISOString();
}

async function dispatchDueEvents(D, opts = {}) {
  const cfg = getPushConfig();
  if (!cfg.configured) {
    return { skipped: 'not_configured', processed: 0, sent: 0, failed: 0, expired: 0 };
  }

  let events = [];
  if (typeof D.rpc === 'function') {
    const { data, error } = await D.rpc('claim_due_notification_events', {
      p_limit: opts.limit || 10,
      p_lease_seconds: opts.leaseSeconds || 60,
    });
    if (error) throw error;
    events = data || [];
  }
  if (!events.length) {
    return { processed: 0, sent: 0, failed: 0, expired: 0 };
  }

  // Resolve currently authorized administrators (never notify revoked admins)
  const { data: admins, error: admErr } = await D.from('profiles')
    .select('id')
    .eq('is_admin', true);
  if (admErr) throw admErr;
  const adminIds = (admins || []).map((a) => a.id);

  let subs = [];
  if (adminIds.length) {
    const { data: sData, error: sErr } = await D.from('admin_push_subscriptions')
      .select('*')
      .in('user_id', adminIds)
      .eq('active', true);
    if (sErr) throw sErr;
    subs = sData || [];
  }

  let totalSent = 0;
  let totalFailed = 0;
  let totalExpired = 0;

  for (const ev of events) {
    const ref = ev.payload?.ref || '';
    const targetUrl =
      typeof ev.payload?.url === 'string' && ev.payload.url.startsWith('/admin/')
        ? ev.payload.url
        : '/admin/bookings';
    const notifPayload = {
      title: 'New Booking Request',
      body: 'A new SportsAlgo booking requires your review.',
      ref,
      url: targetUrl,
      tag: ref ? `booking-${ref}` : `booking-${ev.id}`,
    };

    if (!subs.length) {
      await D.from('notification_events')
        .update({ status: 'completed', completed_at: new Date().toISOString(), lease_expires_at: null })
        .eq('id', ev.id)
        .eq('claim_token', ev.claim_token);
      continue;
    }

    let retryCount = 0;
    let maxNextRetry = null;

    for (const sub of subs) {
      const { data: existingDel } = await D.from('notification_deliveries')
        .select('*')
        .eq('event_id', ev.id)
        .eq('subscription_id', sub.id)
        .maybeSingle();

      if (existingDel && (existingDel.status === 'sent' || existingDel.status === 'expired')) {
        continue;
      }

      const delAttempts = (existingDel?.attempts || 0) + 1;
      let delId = existingDel?.id;
      if (!delId) {
        const { data: createdDel } = await D.from('notification_deliveries')
          .insert({
            event_id: ev.id,
            subscription_id: sub.id,
            channel: 'web_push',
            status: 'processing',
            attempts: 1,
            last_attempt_at: new Date().toISOString(),
          })
          .select('id')
          .single();
        delId = createdDel?.id;
      } else {
        await D.from('notification_deliveries')
          .update({ status: 'processing', attempts: delAttempts, last_attempt_at: new Date().toISOString() })
          .eq('id', delId);
      }

      try {
        const resp = await sendWebPush(sub, notifPayload, cfg);
        const nowIso = new Date().toISOString();
        await D.from('notification_deliveries')
          .update({
            status: 'sent',
            provider_status: resp?.statusCode || 201,
            accepted_at: nowIso,
            error_summary: null,
          })
          .eq('id', delId);
        await D.from('admin_push_subscriptions')
          .update({ last_accepted_at: nowIso })
          .eq('id', sub.id);
        totalSent++;
      } catch (err) {
        const statusCode = Number(err?.statusCode || 0);
        const summary = `HTTP ${statusCode || 'ERR'}: ${String(err?.message || 'Push failed').slice(0, 120)}`;
        console.warn('[push] delivery failed', redactEndpoint(sub.endpoint), summary);

        if (statusCode === 404 || statusCode === 410) {
          await D.from('notification_deliveries')
            .update({ status: 'expired', provider_status: statusCode, error_summary: summary })
            .eq('id', delId);
          await D.from('admin_push_subscriptions').update({ active: false }).eq('id', sub.id);
          totalExpired++;
        } else if ((statusCode === 429 || statusCode >= 500 || statusCode === 0) && delAttempts < MAX_ATTEMPTS) {
          const nextIso = computeNextRetryIso(delAttempts, err?.headers?.['retry-after']);
          if (!maxNextRetry || nextIso > maxNextRetry) maxNextRetry = nextIso;
          await D.from('notification_deliveries')
            .update({
              status: 'retry',
              provider_status: statusCode || null,
              next_retry_at: nextIso,
              error_summary: summary,
            })
            .eq('id', delId);
          retryCount++;
        } else {
          await D.from('notification_deliveries')
            .update({
              status: 'failed',
              provider_status: statusCode || null,
              error_summary: summary,
            })
            .eq('id', delId);
          totalFailed++;
        }
      }
    }

    const finalStatus =
      retryCount > 0 ? (ev.attempts >= MAX_ATTEMPTS ? 'failed' : 'partial') : 'completed';
    await D.from('notification_events')
      .update({
        status: finalStatus,
        next_retry_at: maxNextRetry || new Date().toISOString(),
        lease_expires_at: null,
        completed_at: finalStatus === 'completed' ? new Date().toISOString() : null,
      })
      .eq('id', ev.id)
      .eq('claim_token', ev.claim_token);
  }

  return { processed: events.length, sent: totalSent, failed: totalFailed, expired: totalExpired };
}

module.exports = {
  __setSender: (fn) => { _senderOverride = fn; },
  __resetRateLimit: () => { testRateMap.clear(); },
  getPushConfig,
  validatePushSubscription,
  redactEndpoint,
  registerSubscription,
  deactivateSubscription,
  getDeviceStatus,
  sendTestNotification,
  dispatchDueEvents,
};
