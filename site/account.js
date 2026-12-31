(function () {
  'use strict';
  var C = window.SA_CONFIG || {};
  var SB_KEY = C.SUPABASE_PUBLISHABLE_KEY || '';
  var LIVE = !!(
    C.SUPABASE_URL &&
    SB_KEY &&
    window.supabase &&
    window.supabase.createClient
  );
  var sb = LIVE
    ? window.supabase.createClient(C.SUPABASE_URL, SB_KEY, {
        auth: {
          persistSession: true,
          autoRefreshToken: true,
          storageKey: 'sa-auth',
          flowType: 'pkce',
          detectSessionInUrl: false,
        },
      })
    : null;

  // ───────────────────────── helpers
  function validEmail(v) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(v || ''));
  }
  function inr(n) {
    return '₹' + Math.round(Number(n) || 0).toLocaleString('en-IN');
  }
  function niceDate(s) {
    if (!s) return '';
    var d = new Date(String(s).length <= 10 ? s + 'T00:00:00' : s);
    return isNaN(d)
      ? String(s)
      : d.toLocaleDateString('en-IN', {
          weekday: 'short',
          day: 'numeric',
          month: 'short',
          year: 'numeric',
        });
  }
  function normPhone(p) {
    var d = String(p || '').replace(/[^0-9]/g, '');
    if (d.length === 10) return '+91' + d;
    if (d.length === 12 && d.indexOf('91') === 0) return '+' + d;
    if (d.length === 11 && d[0] === '0') return '+91' + d.slice(1);
    return d ? '+' + d : '';
  }
  function prettyPhone(p) {
    var d = normPhone(p).replace('+91', '');
    return d.length === 10 ? '+91 ' + d.slice(0, 5) + ' ' + d.slice(5) : p;
  }
  function err(code, message) {
    var e = new Error(message || code);
    e.code = code;
    return e;
  }
  var STATUS = {
    requested: ['Request received', 'We are checking availability'],
    awaiting_advance: ['Confirmed · advance due', 'Pay the advance to lock in the slot'],
    booked: ['Booked', 'Advance paid. See you at the ground'],
    awaiting_balance: ['Balance due', 'Pay the balance to unlock your video'],
    completed: ['Paid in full', 'Your video unlocks as soon as it is ready'],
    cancelled: ['Cancelled', ''],
  };

  // ───────────────────────── notification styles
  function css() {
    if (document.getElementById('sa-acc-css')) return;
    var s = document.createElement('style');
    s.id = 'sa-acc-css';
    s.textContent = [
      '.sa-toast{position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:210;max-width:calc(100vw - 32px);padding:14px 20px;border-radius:14px;background-color:#111;color:#fff;font:14px/1.4 Inter,sans-serif;box-shadow:0 12px 32px rgba(0,0,0,.35)}',
    ].join('\n');
    document.head.appendChild(s);
  }
  function toast(msg) {
    css();
    var t = document.createElement('div');
    t.className = 'sa-toast';
    t.setAttribute('role', 'status');
    t.textContent = msg;
    document.body.appendChild(t);
    setTimeout(function () {
      t.remove();
    }, 3600);
  }
  function payableOf(b) {
    var total = b.total_amount || 0,
      paid = b.amount_paid || 0,
      rest = Math.max(0, total - paid);
    if (b.status === 'awaiting_advance') {
      var adv = Math.max(0, (b.advance_amount || 0) - paid);
      return adv > 0 ? { advance: adv, full: rest } : { full: rest };
    }
    if ((b.status === 'booked' || b.status === 'awaiting_balance') && rest > 0)
      return { balance: rest };
    return {};
  }

  // ───────────────────────── centralized auth routing & open-redirect guard
  var AUTH_ROUTE_MAP = {
    '/': '/',
    '/admin': '/admin/',
    '/admin-v4': '/admin-v4',
    '/admin.dc.html': '/admin-v4',
    '/home': '/',
    '/index.html': '/',
    '/main.dc.html': '/',
    '/services': '/services',
    '/services.dc.html': '/services',
    '/process': '/process',
    '/process.dc.html': '/process',
    '/about': '/about',
    '/about.dc.html': '/about',
    '/faq': '/faq',
    '/faq.dc.html': '/faq',
    '/contact': '/contact',
    '/contact.dc.html': '/contact',
    '/connect': '/connect',
    '/connect.dc.html': '/connect',
    '/book': '/book',
    '/book.dc.html': '/book',
    '/account': '/account',
    '/account.dc.html': '/account',
    '/watch': '/watch',
    '/watch.dc.html': '/watch',
    '/live': '/live',
    '/live.dc.html': '/live',
    '/admin': '/admin/',
    '/admin/': '/admin/',
  };
  var PROTECTED_ROUTES = {
    '/admin-v4': true,
    '/book': true,
    '/account': true,
    '/watch': true,
  };

  function normalizePathname(rawPath) {
    var p = String(rawPath || '')
      .trim()
      .toLowerCase()
      .replace(/\/+$/, '');
    return p || '/';
  }

  function sanitizeRedirect(raw, fallback) {
    var fb = typeof fallback === 'string' ? fallback : '/account';
    if (!raw || typeof raw !== 'string') return fb;
    var s = raw.trim();
    if (!s || /[\x00-\x1f\x7f\\]/.test(s)) return fb;
    if (s.indexOf('//') === 0 || /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(s)) return fb;
    if (s.charAt(0) !== '/') {
      if (s.indexOf('./') === 0) s = s.slice(2);
      s = '/' + s;
    }
    if (s.indexOf('//') === 0) return fb;
    try {
      var parsed = new URL(s, 'https://sportsalgo.local');
      if (
        parsed.origin !== 'https://sportsalgo.local' ||
        parsed.username ||
        parsed.password
      )
        return fb;
      var mapped = AUTH_ROUTE_MAP[normalizePathname(parsed.pathname)];
      if (typeof mapped !== 'string') return fb;
      return mapped + (parsed.search || '') + (parsed.hash || '');
    } catch (e) {
      return fb;
    }
  }

  function isProtectedRoute(pathname) {
    var p = normalizePathname(pathname == null ? location.pathname : pathname);
    return !!PROTECTED_ROUTES[AUTH_ROUTE_MAP[p] || p];
  }

  function getCurrentReturnPath() {
    var cur =
      (location.pathname || '/') + (location.search || '') + (location.hash || '');
    return sanitizeRedirect(cur, '/account');
  }

  function buildLoginUrl(target) {
    var safeTarget = sanitizeRedirect(target || getCurrentReturnPath(), '');
    return safeTarget ? '/login?redirect=' + encodeURIComponent(safeTarget) : '/login';
  }

  function getPostLoginTarget() {
    var params;
    try {
      params = new URLSearchParams(location.search || '');
    } catch (e) {
      params = null;
    }
    var raw = params ? params.get('redirect') : null;
    return sanitizeRedirect(raw, '/account');
  }

  // ───────────────────────── session + API
  async function getSession() {
    if (!sb) return null;
    // The SDK refreshes expiring sessions under its storage lock.
    const { data, error } = await sb.auth.getSession();
    if (error)
      throw err('session_error', 'Could not restore your session. Please retry.');
    return data.session;
  }
  var _meInFlight = null;
  var _meCache = null;
  var _meGen = 0;

  function clearMeCache() {
    _meGen++;
    _meInFlight = null;
    _meCache = null;
  }

  function api(path, opts) {
    if (!/^\/api\/[a-z-]+(?:\?|$)/.test(path)) throw err('invalid_path');
    opts = opts || {};
    if (!sb)
      return Promise.reject(err('not_configured', 'Accounts are not switched on yet.'));
    var timeoutMs = Number(opts.timeoutMs) > 0 ? Number(opts.timeoutMs) : 12000;
    return (path === '/api/contact' ? Promise.resolve(null) : getSession())
      .then(function (session) {
        var headers = { 'Content-Type': 'application/json' };
        if (session) headers.Authorization = 'Bearer ' + session.access_token;
        var ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
        var timer = ctrl
          ? setTimeout(function () {
              ctrl.abort();
            }, timeoutMs)
          : null;
        return fetch(path, {
          method: opts.method || 'GET',
          headers: headers,
          body: opts.body ? JSON.stringify(opts.body) : undefined,
          signal: ctrl ? ctrl.signal : undefined,
        })
          .catch(function (fetchErr) {
            if (fetchErr && fetchErr.name === 'AbortError') {
              throw err('timeout', 'Request timed out. Please check your connection and try again.');
            }
            throw err('network_error', 'Network error. Please check your connection and try again.');
          })
          .finally(function () {
            if (timer) clearTimeout(timer);
          });
      })
      .then(function (r) {
        return r.json().catch(function () {
          return {};
        }).then(function (j) {
          if (!r.ok) {
            if (r.status === 401) {
              clearMeCache();
              if (isProtectedRoute(location.pathname)) {
                window.dispatchEvent(new Event('sa-reauth'));
                location.replace(buildLoginUrl(getCurrentReturnPath()));
              }
            }
            throw err(
              j.error || 'http_' + r.status,
              j.message || 'Something went wrong. Please try again.'
            );
          }
          if (path === '/api/me' && (opts.method || 'GET').toUpperCase() === 'POST') {
            clearMeCache();
          }
          return j;
        });
      });
  }

  async function fetchMe(force) {
    const session = await getSession();
    if (!session) {
      clearMeCache();
      return null;
    }
    const uid = session.user && session.user.id;
    if (!force && _meCache && _meCache.uid === uid && _meCache.expires > Date.now()) {
      return _meCache.data;
    }
    if (!force && _meInFlight && _meInFlight.uid === uid) {
      return _meInFlight.promise;
    }
    const gen = _meGen;
    const promise = api('/api/me')
      .then(function (data) {
        if (gen === _meGen) {
          _meCache = { uid: uid, data: data, expires: Date.now() + 15000 };
        }
        return data;
      })
      .finally(function () {
        if (_meInFlight && _meInFlight.promise === promise) _meInFlight = null;
      });
    _meInFlight = { uid: uid, promise: promise };
    return promise;
  }

  async function profile(force) {
    const data = await fetchMe(force);
    return data ? data.profile : null;
  }
  const complete = (p) =>
    p && p.name && validEmail(p.email) && /^\+[1-9]\d{7,14}$/.test(p.phone);
  async function logout(opts) {
    signingOut = true;
    clearMeCache();
    sessionStorage.removeItem('sa-return');
    sessionStorage.removeItem('sa-draft');
    if (sb) {
      const { error } = await sb.auth.signOut({ scope: 'local' });
      if (error) throw error;
    }
    if (opts?.redirect)
      location.replace(
        opts.redirect === '/login' ? '/login' : sanitizeRedirect(opts.redirect)
      );
  }
  async function requireAuth(opts = {}) {
    const session = await getSession().catch(() => null);
    if (session) {
      try {
        const me = await fetchMe(!!opts.force);
        const p = me && me.profile;
        if (complete(p)) return { session, profile: p, me };
      } catch (e) {
        const msg = (e && e.message) || 'Account unavailable. Refresh to retry.';
        toast(msg);
        return opts.returnError ? { error: msg } : null;
      }
    }
    if (opts.redirectOnUnauth !== false) location.replace(buildLoginUrl(opts.redirect));
    return null;
  }
  let identity,
    signingOut = false;
  if (sb)
    sb.auth.onAuthStateChange((event, session) => {
      const next = session?.user?.id || null;
      if (identity && identity !== next) {
        clearMeCache();
        if (location.pathname === '/admin' || location.pathname.startsWith('/admin/') || isProtectedRoute() || location.pathname === '/login') {
          if (!next && !signingOut) window.dispatchEvent(new Event('sa-reauth'));
          document.body?.replaceChildren();
          if (!next && isProtectedRoute()) location.replace(buildLoginUrl());
          else location.reload();
        }
      }
      identity = next;
    });
  window.addEventListener('pageshow', (e) => {
    if (e.persisted) location.reload();
  });
  const providers = { google: { prompt: 'select_account' } };
  async function oauth(target, provider = 'google') {
    if (!sb || !Object.hasOwn(providers, provider))
      throw err('not_configured', 'Sign-in is not configured.');
    sessionStorage.setItem(
      'sa-return',
      JSON.stringify({ path: sanitizeRedirect(target), expires: Date.now() + 900000 })
    );
    const { error } = await sb.auth.signInWithOAuth({
      provider,
      options: {
        redirectTo: location.origin + '/auth/callback',
        queryParams: providers[provider],
      },
    });
    if (error) throw error;
  }
  let exchange;
  function callback() {
    return (exchange ||= (async () => {
      const params = new URLSearchParams(location.search);
      const hash = new URLSearchParams(location.hash.slice(1));
      history.replaceState(null, '', '/auth/callback');
      const saved = JSON.parse(sessionStorage.getItem('sa-return') || 'null');
      sessionStorage.removeItem('sa-return');
      const path = sanitizeRedirect(saved?.expires > Date.now() ? saved.path : null);
      const retry = document.getElementById('retry');
      retry.href = buildLoginUrl(path);
      if (params.has('error') || hash.has('error') || !params.get('code'))
        throw err('cancelled', 'Sign-in was cancelled or expired.');
      if (!sb) throw err('not_configured');
      const result = await sb.auth.exchangeCodeForSession(params.get('code'));
      if (result.error || !result.data.session) throw err('expired');
      const authType = params.get('type') || hash.get('type');
      if (authType === 'recovery') {
        location.replace('/login?mode=reset');
        return;
      }
      location.replace(complete(await profile()) ? path : buildLoginUrl(path));
    })());
  }
  function validatePassword(pw) {
    var s = String(pw || '');
    if (s.length < 8) return 'Password must be at least 8 characters.';
    if (!/[A-Za-z]/.test(s) || !/[0-9]/.test(s))
      return 'Password must include at least one letter and one number.';
    return null;
  }
  function mapAuthError(e, fallback) {
    var msg = String((e && e.message) || '');
    var low = msg.toLowerCase();
    if (low.includes('rate limit') || low.includes('too many') || e?.status === 429)
      return err('rate_limited', 'Too many requests. Please wait a minute before trying again.');
    if (low.includes('expired'))
      return err('otp_expired', 'This code has expired. Request a new code.');
    if (low.includes('invalid login credentials'))
      return err('invalid_credentials', 'Incorrect email or password.');
    if (low.includes('token') && (low.includes('invalid') || low.includes('otp')))
      return err('invalid_otp', 'Invalid verification code. Please check and try again.');
    if (low.includes('email not confirmed'))
      return err('email_not_confirmed', 'Please confirm your email address before signing in.');
    if (low.includes('user already registered'))
      return err('already_registered', 'An account with this email already exists. Try logging in.');
    return err(e?.code || 'auth_error', msg || fallback || 'Authentication failed. Please try again.');
  }
  async function signUpWithPassword({ name, email, password }) {
    if (!sb) throw err('not_configured', 'Sign-in is not configured.');
    const cleanName = String(name || '').trim().slice(0, 80);
    const cleanEmail = String(email || '').trim().toLowerCase();
    if (!cleanName) throw err('bad_name', 'Please enter your full name.');
    if (!validEmail(cleanEmail)) throw err('bad_email', 'Please enter a valid email address.');
    const pwErr = validatePassword(password);
    if (pwErr) throw err('weak_password', pwErr);
    const { data, error } = await sb.auth.signUp({
      email: cleanEmail,
      password: String(password),
      options: {
        data: { full_name: cleanName },
        emailRedirectTo: location.origin + '/auth/callback',
      },
    });
    if (error) throw mapAuthError(error, 'Could not create your account.');
    return {
      user: data.user,
      session: data.session,
      needsEmailConfirm: !data.session,
    };
  }
  async function signInWithPassword({ email, password }) {
    if (!sb) throw err('not_configured', 'Sign-in is not configured.');
    const cleanEmail = String(email || '').trim().toLowerCase();
    if (!validEmail(cleanEmail)) throw err('bad_email', 'Please enter a valid email address.');
    if (!password) throw err('bad_password', 'Please enter your password.');
    const { data, error } = await sb.auth.signInWithPassword({
      email: cleanEmail,
      password: String(password),
    });
    if (error) throw mapAuthError(error, 'Incorrect email or password.');
    return data;
  }
  async function sendEmailOtp({ email, mode, name }) {
    if (!sb) throw err('not_configured', 'Sign-in is not configured.');
    const cleanEmail = String(email || '').trim().toLowerCase();
    if (!validEmail(cleanEmail)) throw err('bad_email', 'Please enter a valid email address.');
    const isSignup = mode === 'signup';
    const cleanName = String(name || '').trim().slice(0, 80);
    if (isSignup && !cleanName) throw err('bad_name', 'Please enter your full name.');
    const { error } = await sb.auth.signInWithOtp({
      email: cleanEmail,
      options: {
        shouldCreateUser: isSignup,
        data: isSignup && cleanName ? { full_name: cleanName } : undefined,
        emailRedirectTo: location.origin + '/auth/callback',
      },
    });
    if (error) throw mapAuthError(error, 'Could not send verification code.');
    return { sent: true, email: cleanEmail };
  }
  async function verifyEmailOtp({ email, token, type }) {
    if (!sb) throw err('not_configured', 'Sign-in is not configured.');
    const cleanEmail = String(email || '').trim().toLowerCase();
    const cleanToken = String(token || '').replace(/\D/g, '').slice(0, 6);
    if (!validEmail(cleanEmail)) throw err('bad_email', 'Please enter a valid email address.');
    if (cleanToken.length !== 6) throw err('bad_otp', 'Enter the 6-digit verification code.');
    const { data, error } = await sb.auth.verifyOtp({
      email: cleanEmail,
      token: cleanToken,
      type: type || 'email',
    });
    if (error) throw mapAuthError(error, 'Invalid or expired verification code.');
    return data;
  }
  async function resetPasswordForEmail(email) {
    if (!sb) throw err('not_configured', 'Sign-in is not configured.');
    const cleanEmail = String(email || '').trim().toLowerCase();
    if (!validEmail(cleanEmail)) throw err('bad_email', 'Please enter a valid email address.');
    const { error } = await sb.auth.resetPasswordForEmail(cleanEmail, {
      redirectTo: location.origin + '/login?mode=reset',
    });
    if (error) throw mapAuthError(error, 'Could not send password recovery email.');
    return { sent: true };
  }
  async function updatePassword(newPassword) {
    if (!sb) throw err('not_configured', 'Sign-in is not configured.');
    const pwErr = validatePassword(newPassword);
    if (pwErr) throw err('weak_password', pwErr);
    const { data, error } = await sb.auth.updateUser({ password: String(newPassword) });
    if (error) throw mapAuthError(error, 'Could not update password.');
    return data;
  }
  async function getAuthUser() {
    const s = await getSession();
    return s?.user || null;
  }
  function login() {
    location.assign(buildLoginUrl());
  }
  let pending, last;
  async function book(payload) {
    if (pending) throw err('busy', 'Already sending your request.');
    const fingerprint = JSON.stringify(payload);
    if (last?.fingerprint !== fingerprint)
      last = { fingerprint, id: crypto.randomUUID() };
    pending = true;
    try {
      const result = await api('/api/bookings', {
        method: 'POST',
        body: { ...payload, requestId: last.id },
      });
      if (!result.ref) throw err('invalid_response', 'Booking confirmation unavailable.');
      last = null;
      sessionStorage.removeItem('sa-draft');
      return result;
    } finally {
      pending = false;
    }
  }
  // ───────────────────────── payments (Razorpay Checkout)
  function loadScript(src) {
    return new Promise(function (res, rej) {
      if (document.querySelector('script[src="' + src + '"]')) return res();
      var s = document.createElement('script');
      s.src = src;
      s.onload = res;
      s.onerror = function () {
        rej(
          err(
            'script_failed',
            'Could not load the payment window. Check your connection.'
          )
        );
      };
      document.head.appendChild(s);
    });
  }
  function pay(opts) {
    return api('/api/pay', { method: 'POST', body: opts }).then(function (o) {
      return loadScript('https://checkout.razorpay.com/v1/checkout.js').then(function () {
        return new Promise(function (resolve, reject) {
          var rz = new window.Razorpay({
            key: o.key,
            amount: o.amount,
            currency: o.currency,
            name: o.name,
            description: o.description,
            order_id: o.order_id,
            prefill: o.prefill,
            theme: { color: '#C41E1E' },
            handler: function (resp) {
              api('/api/pay-verify', { method: 'POST', body: resp }).then(
                function () {
                  resolve('paid');
                },
                function (e) {
                  // The webhook will still record it; tell the person what happened.
                  reject(
                    err(
                      'pending',
                      'Payment not confirmed. Check your account before trying again.'
                    )
                  );
                }
              );
            },
            modal: {
              ondismiss: function () {
                resolve('cancelled');
              },
            },
          });
          rz.on('payment.failed', function (r) {
            toast(
              (r && r.error && r.error.description) ||
                'Payment failed. You have not been charged.'
            );
          });
          rz.open();
        });
      });
    });
  }
  // Fill empty form fields from the account (name, email, phone, team).
  function prefill(root) {
    return profile().then(function (p) {
      if (!p) return;
      var set = function (name, val) {
        (root || document)
          .querySelectorAll('input[name="' + name + '"]')
          .forEach(function (i) {
            if (!i.value && val) {
              i.value = val;
            }
          });
      };
      set('name', p.name);
      set('contact_name', p.name);
      set('email', p.email);
      set('team', p.team);
      set('phone', String(p.phone || '').replace(/^\+91/, ''));
    });
  }

  window.SA = {
    enabled: !!sb,
    demo: false,
    live: !!sb,
    api: api,
    login: login,
    logout: logout,
    profile: profile,
    getSession: getSession,
    getAuthUser: getAuthUser,
    oauth,
    callback,
    complete,
    validatePassword: validatePassword,
    signUpWithPassword: signUpWithPassword,
    signInWithPassword: signInWithPassword,
    sendEmailOtp: sendEmailOtp,
    verifyEmailOtp: verifyEmailOtp,
    resetPasswordForEmail: resetPasswordForEmail,
    updatePassword: updatePassword,
    validEmail: validEmail,
    requireAuth: requireAuth,
    sanitizeRedirect: sanitizeRedirect,
    buildLoginUrl: buildLoginUrl,
    getPostLoginTarget: getPostLoginTarget,
    isProtectedRoute: isProtectedRoute,
    getCurrentReturnPath: getCurrentReturnPath,
    book: book,
    pay: pay,
    prefill: prefill,
    toast: toast,
    inr: inr,
    niceDate: niceDate,
    normPhone: normPhone,
    prettyPhone: prettyPhone,
    STATUS: STATUS,
    payableOf: payableOf,
    getPricing: loadPublicPricing,
  };

  var _saPricingPromise = null;
  function formatInrPlain(n) {
    return '₹' + Math.round(Number(n) || 0).toLocaleString('en-IN');
  }
  function applyDomPricing(p) {
    if (!p || typeof document === 'undefined') return;
    var els = document.querySelectorAll('[data-sa-price]');
    for (var i = 0; i < els.length; i++) {
      var el = els[i];
      var key = el.getAttribute('data-sa-price');
      if (!key || !(key in p)) continue;
      if (key === 'partnerDiscountPct') {
        el.textContent = String(p[key]) + '%';
      } else {
        var suffix = el.getAttribute('data-sa-price-suffix') || '';
        el.textContent = formatInrPlain(p[key]) + suffix;
      }
    }
  }
  function loadPublicPricing() {
    if (_saPricingPromise) return _saPricingPromise;
    _saPricingPromise = fetch('/api/public?route=pricing', { credentials: 'omit' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (d) {
        if (!d || !d.pricing) return null;
        window.SA_PRICING = d.pricing;
        applyDomPricing(d.pricing);
        try {
          window.dispatchEvent(new CustomEvent('sa:pricing-loaded', { detail: d.pricing }));
        } catch (e) {}
        return d.pricing;
      })
      .catch(function () { return null; });
    return _saPricingPromise;
  }
  if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', loadPublicPricing);
    } else {
      loadPublicPricing();
    }
  }
})();
