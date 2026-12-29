import React, { useCallback, useEffect, useState } from 'react';
import { Bell, BellOff, Send, RefreshCw, AlertTriangle, CheckCircle2 } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { apiClient } from '@/services/apiClient';

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

function arrayBufferToBase64Url(buf: ArrayBuffer | null): string {
  if (!buf) return '';
  const bytes = new Uint8Array(buf);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return window.btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export const PushNotificationsCard: React.FC = () => {
  const { getIdToken } = useAuth();
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [endpoint, setEndpoint] = useState<string | null>(null);
  const [status, setStatus] = useState<{
    enabled: boolean;
    configured: boolean;
    registered: boolean;
    activeDeviceCount: number;
  } | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; msg: string } | null>(null);

  const isSupported =
    typeof window !== 'undefined' &&
    window.isSecureContext &&
    'Notification' in window &&
    'serviceWorker' in navigator &&
    'PushManager' in window;

  const permission: NotificationPermission =
    typeof window !== 'undefined' && 'Notification' in window
      ? window.Notification.permission
      : 'denied';

  const isIosBrowser =
    typeof navigator !== 'undefined' &&
    /iPad|iPhone|iPod/.test(navigator.userAgent) &&
    !(navigator as Navigator & { standalone?: boolean }).standalone;

  const refreshState = useCallback(async () => {
    setLoading(true);
    try {
      let currentEndpoint = '';
      if (isSupported) {
        const reg =
          (await navigator.serviceWorker.getRegistration('/admin/')) ||
          (await navigator.serviceWorker.register('/admin/sw.js', { scope: '/admin/' }));
        const sub = await reg.pushManager.getSubscription();
        currentEndpoint = sub?.endpoint || '';
        setEndpoint(currentEndpoint || null);
      }
      const token = await getIdToken();
      if (token) {
        const s = await apiClient.getPushStatus(token, currentEndpoint || undefined);
        setStatus(s);
      }
    } catch (e) {
      setFeedback({
        type: 'err',
        msg: e instanceof Error ? e.message : 'Could not check notification status.',
      });
    } finally {
      setLoading(false);
    }
  }, [getIdToken, isSupported]);

  useEffect(() => {
    void refreshState();
  }, [refreshState]);

  const handleEnable = async () => {
    setBusy(true);
    setFeedback(null);
    try {
      if (!isSupported) throw new Error('Web Push is not supported in this browser.');
      const perm = await window.Notification.requestPermission();
      if (perm !== 'granted') {
        throw new Error('Notification permission was denied. Enable notifications in browser site settings.');
      }

      const token = await getIdToken();
      const keyRes = await apiClient.getPushPublicKey(token);
      if (!keyRes.configured || !keyRes.publicKey) {
        throw new Error('VAPID keys are not configured on the server yet.');
      }

      const reg =
        (await navigator.serviceWorker.getRegistration('/admin/')) ||
        (await navigator.serviceWorker.register('/admin/sw.js', { scope: '/admin/' }));
      await navigator.serviceWorker.ready;

      let sub = await reg.pushManager.getSubscription();
      if (!sub) {
        sub = await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(keyRes.publicKey),
        });
      }

      const p256dh = arrayBufferToBase64Url(sub.getKey('p256dh'));
      const auth = arrayBufferToBase64Url(sub.getKey('auth'));
      await apiClient.subscribePush(token, {
        endpoint: sub.endpoint,
        keys: { p256dh, auth },
        expirationTime: sub.expirationTime,
        deviceLabel: navigator.userAgent.slice(0, 80),
      });

      setEndpoint(sub.endpoint);
      setFeedback({ type: 'ok', msg: 'Booking notifications enabled on this device.' });
      await refreshState();
    } catch (e) {
      setFeedback({
        type: 'err',
        msg: e instanceof Error ? e.message : 'Could not enable push notifications.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleDisable = async () => {
    setBusy(true);
    setFeedback(null);
    try {
      const token = await getIdToken();
      let ep = endpoint || '';
      if (isSupported) {
        const reg = await navigator.serviceWorker.getRegistration('/admin/');
        const sub = await reg?.pushManager.getSubscription();
        if (sub) {
          ep = sub.endpoint;
          await sub.unsubscribe().catch(() => {});
        }
      }
      await apiClient.unsubscribePush(token, ep || undefined);
      setEndpoint(null);
      setFeedback({ type: 'ok', msg: 'Notifications disabled for this device.' });
      await refreshState();
    } catch (e) {
      setFeedback({
        type: 'err',
        msg: e instanceof Error ? e.message : 'Failed to disable notifications.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleTest = async () => {
    if (!endpoint) return;
    setBusy(true);
    setFeedback(null);
    try {
      const token = await getIdToken();
      await apiClient.sendTestPush(token, endpoint);
      setFeedback({
        type: 'ok',
        msg: 'Test notification accepted by push service. Check your device.',
      });
    } catch (e) {
      setFeedback({
        type: 'err',
        msg: e instanceof Error ? e.message : 'Test notification failed.',
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="rounded-3xl border border-white/10 bg-dark-card/90 p-6 space-y-4 md:col-span-2">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 text-brand-red">
          <Bell className="h-5 w-5" />
          <h3 className="font-heading text-lg font-bold text-white tracking-wide">
            BOOKING NOTIFICATIONS (WEB PUSH)
          </h3>
        </div>
        <button
          type="button"
          onClick={() => void refreshState()}
          disabled={loading || busy}
          className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 px-3 py-1.5 font-mono text-[11px] text-typography-muted hover:text-white"
        >
          <RefreshCw className="h-3 w-3" /> Refresh
        </button>
      </div>

      <div className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-3">
        <div className="flex items-center justify-between rounded-xl border border-white/5 bg-white/[0.02] px-3.5 py-2.5">
          <span className="text-typography-muted">Server VAPID:</span>
          <span className={`font-mono font-bold ${status?.configured ? 'text-emerald-400' : 'text-amber-400'}`}>
            {loading ? 'Checking…' : status?.configured ? 'Configured' : 'Not Configured'}
          </span>
        </div>
        <div className="flex items-center justify-between rounded-xl border border-white/5 bg-white/[0.02] px-3.5 py-2.5">
          <span className="text-typography-muted">Browser Permission:</span>
          <span className="font-mono font-bold text-white">{permission}</span>
        </div>
        <div className="flex items-center justify-between rounded-xl border border-white/5 bg-white/[0.02] px-3.5 py-2.5">
          <span className="text-typography-muted">This Device:</span>
          <span className={`font-mono font-bold ${status?.registered ? 'text-emerald-400' : 'text-typography-muted'}`}>
            {status?.registered ? `Active (${status.activeDeviceCount} total)` : 'Not Registered'}
          </span>
        </div>
      </div>

      {!isSupported && (
        <p className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200">
          Web Push requires an HTTPS context and a supported browser (Chrome, Edge, Firefox, or iOS 16.4+ Home Screen PWA).
        </p>
      )}

      {isIosBrowser && (
        <p className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200">
          On iPhone/iPad, tap Share → <strong>Add to Home Screen</strong>, then open SportsAlgo Admin from your Home Screen to enable push notifications.
        </p>
      )}

      {permission === 'denied' && (
        <p className="rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-300">
          Notifications are blocked in your browser settings for this site. Allow notifications in site permissions, then click Retry.
        </p>
      )}

      {feedback && (
        <div
          className={`flex items-center gap-2 rounded-xl border p-3 text-xs ${
            feedback.type === 'ok'
              ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
              : 'border-red-500/30 bg-red-500/10 text-red-300'
          }`}
        >
          {feedback.type === 'ok' ? <CheckCircle2 className="h-4 w-4 shrink-0" /> : <AlertTriangle className="h-4 w-4 shrink-0" />}
          <span>{feedback.msg}</span>
        </div>
      )}

      <div className="flex flex-wrap gap-2.5">
        {!status?.registered ? (
          <button
            type="button"
            disabled={!isSupported || busy || loading}
            onClick={() => void handleEnable()}
            className="inline-flex items-center gap-2 rounded-xl bg-brand-red px-4 py-2.5 font-mono text-xs font-semibold text-white hover:bg-brand-redHover disabled:opacity-40"
          >
            <Bell className="h-3.5 w-3.5" />
            {busy ? 'Enabling…' : 'Enable Notifications'}
          </button>
        ) : (
          <>
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleTest()}
              className="inline-flex items-center gap-2 rounded-xl bg-brand-red px-4 py-2.5 font-mono text-xs font-semibold text-white hover:bg-brand-redHover disabled:opacity-40"
            >
              <Send className="h-3.5 w-3.5" />
              Send Test Notification
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleDisable()}
              className="inline-flex items-center gap-2 rounded-xl border border-white/15 px-4 py-2.5 font-mono text-xs font-semibold text-typography-muted hover:text-white disabled:opacity-40"
            >
              <BellOff className="h-3.5 w-3.5" />
              Disable Notifications
            </button>
          </>
        )}
      </div>
    </div>
  );
};
