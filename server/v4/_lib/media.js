'use strict';

const ALLOWED_CONTENT_TYPES = new Set([
  'full_match',
  'match_highlights',
  'individual_highlights',
  'team_highlights',
  'performance_analysis',
  'match_replay',
  'other',
]);

const CONTENT_TYPE_LABELS = {
  full_match: 'Full Match Recording',
  match_highlights: 'Match Highlights',
  individual_highlights: 'Individual Highlights',
  team_highlights: 'Team Highlights',
  performance_analysis: 'Performance Analysis',
  match_replay: 'Match Replay',
  other: 'Other Match Content',
};

const ALLOWED_DELIVERY_STATUSES = new Set(['draft', 'published', 'revoked']);
const ALLOWED_STREAM_PROVIDERS = new Set(['xbotgo', 'youtube_live', 'pixellot', 'other']);
const ALLOWED_STREAM_VISIBILITY = new Set(['authenticated_all', 'booking_restricted']);
const ALLOWED_STREAM_STATUSES = new Set(['draft', 'scheduled', 'live', 'ended', 'cancelled', 'archived']);

function isPrivateOrLocalHost(hostname) {
  const h = String(hostname || '').toLowerCase();
  if (!h) return true;
  if (h === 'localhost' || h === '127.0.0.1' || h === '::1' || h.endsWith('.local')) return true;
  if (/^10\./.test(h) || /^192\.168\./.test(h) || /^172\.(1[6-9]|2\d|3[01])\./.test(h)) return true;
  if (/^169\.254\./.test(h) || /^0\./.test(h)) return true;
  return false;
}

/**
 * Extract and normalize a YouTube video ID from standard watch, youtu.be,
 * embed, live, shorts URLs, or a bare video ID.
 */
function parseYouTubeRef(raw) {
  const input = String(raw || '').trim();
  if (!input || input.length > 300) return null;

  // Bare video ID (6-20 chars, alphanumeric + _ -)
  if (/^[A-Za-z0-9_-]{6,20}$/.test(input)) {
    return buildYouTubeMeta(input);
  }

  let url;
  try {
    url = new URL(input);
  } catch {
    return null;
  }

  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
  const host = url.hostname.toLowerCase().replace(/^www\./, '');
  if (host !== 'youtube.com' && host !== 'm.youtube.com' && host !== 'youtu.be' && host !== 'youtube-nocookie.com') {
    return null;
  }

  let id = '';
  if (host === 'youtu.be') {
    id = url.pathname.replace(/^\/+/, '').split('/')[0] || '';
  } else if (url.pathname === '/watch') {
    id = url.searchParams.get('v') || '';
  } else {
    const match = /^\/(?:embed|live|shorts|v)\/([A-Za-z0-9_-]{6,20})/.exec(url.pathname);
    if (match) id = match[1];
  }

  if (!/^[A-Za-z0-9_-]{6,20}$/.test(id)) return null;
  return buildYouTubeMeta(id);
}

function buildYouTubeMeta(id) {
  return {
    id,
    watchUrl: `https://www.youtube.com/watch?v=${encodeURIComponent(id)}`,
    embedUrl: `https://www.youtube-nocookie.com/embed/${encodeURIComponent(id)}?rel=0&modestbranding=1&playsinline=1`,
    thumbnailUrl: `https://i.ytimg.com/vi/${encodeURIComponent(id)}/hqdefault.jpg`,
  };
}

function validateHttpsUrl(raw) {
  const input = String(raw || '').trim();
  if (!input || input.length > 500) return null;
  let url;
  try {
    url = new URL(input);
  } catch {
    return null;
  }
  if (url.protocol !== 'https:') return null;
  if (isPrivateOrLocalHost(url.hostname)) return null;
  return url.toString();
}

function validateLiveStreamUrl(provider, rawUrl) {
  if (!ALLOWED_STREAM_PROVIDERS.has(provider)) {
    return { ok: false, error: 'Unsupported streaming provider.' };
  }
  if (provider === 'youtube_live') {
    const yt = parseYouTubeRef(rawUrl);
    if (!yt) {
      return { ok: false, error: 'Enter a valid YouTube Live, watch, youtu.be, or embed URL.' };
    }
    return {
      ok: true,
      normalizedUrl: yt.watchUrl,
      embedUrl: yt.embedUrl,
      watchUrl: yt.watchUrl,
      thumbnailUrl: yt.thumbnailUrl,
      embedMode: 'youtube_embed',
    };
  }

  const safeUrl = validateHttpsUrl(rawUrl);
  if (!safeUrl) {
    return { ok: false, error: 'Enter a valid public https:// streaming URL.' };
  }

  const host = new URL(safeUrl).hostname.toLowerCase();
  if (provider === 'xbotgo') {
    const allowedXbot =
      host === 'xbotgo.com' ||
      host.endsWith('.xbotgo.com') ||
      host === 'blinktech.us' ||
      host.endsWith('.blinktech.us') ||
      host === 'xbot.live' ||
      host.endsWith('.xbot.live');
    if (!allowedXbot) {
      return {
        ok: false,
        error: 'Enter an official XbotGo viewer URL (xbotgo.com, blinktech.us, or xbot.live).',
      };
    }
    return {
      ok: true,
      normalizedUrl: safeUrl,
      embedUrl: safeUrl,
      watchUrl: safeUrl,
      thumbnailUrl: null,
      embedMode: 'xbotgo_frame_with_fallback',
    };
  }

  if (provider === 'pixellot') {
    return {
      ok: true,
      normalizedUrl: safeUrl,
      embedUrl: null,
      watchUrl: safeUrl,
      thumbnailUrl: null,
      embedMode: 'external_only',
    };
  }

  return {
    ok: true,
    normalizedUrl: safeUrl,
    embedUrl: null,
    watchUrl: safeUrl,
    thumbnailUrl: null,
    embedMode: 'external_only',
  };
}

function isStreamCurrentlyLive(stream, nowMs = Date.now()) {
  if (!stream || stream.status !== 'live' || stream.ended_at) return false;
  const start = Date.parse(stream.starts_at);
  const end = Date.parse(stream.ends_at);
  if (!Number.isFinite(start) || !Number.isFinite(end)) return false;
  return nowMs >= start && nowMs <= end;
}

function isStreamScheduledUpcoming(stream, nowMs = Date.now()) {
  if (!stream || stream.status !== 'scheduled' || stream.ended_at) return false;
  const end = Date.parse(stream.ends_at);
  return Number.isFinite(end) && end > nowMs;
}

async function logAdminAudit(db, { adminId, adminEmail, action, entityType, entityId, bookingId = null, details = {} }) {
  try {
    await db.from('admin_audit_logs').insert({
      admin_id: adminId || null,
      admin_email: adminEmail || null,
      action,
      entity_type: entityType,
      entity_id: String(entityId),
      booking_id: bookingId || null,
      details,
    });
  } catch (err) {
    console.error('Failed to write admin_audit_logs:', err?.message || err);
  }
}

module.exports = {
  ALLOWED_CONTENT_TYPES,
  CONTENT_TYPE_LABELS,
  ALLOWED_DELIVERY_STATUSES,
  ALLOWED_STREAM_PROVIDERS,
  ALLOWED_STREAM_VISIBILITY,
  ALLOWED_STREAM_STATUSES,
  parseYouTubeRef,
  buildYouTubeMeta,
  validateHttpsUrl,
  validateLiveStreamUrl,
  isStreamCurrentlyLive,
  isStreamScheduledUpcoming,
  logAdminAudit,
};
