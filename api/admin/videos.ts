import type { IncomingMessage, ServerResponse } from 'node:http';
import { createRequire } from 'node:module';
import { requireAdmin, database } from '../../server/auth/admin.js';
import { readJsonBody, sendJson, setNoCacheJsonHeaders } from '../../server/http/apiHelpers.js';

const media = createRequire(import.meta.url)('../../server/v4/_lib/media.js');

function queryParams(req: IncomingMessage) {
  return new URL(req.url || '', 'http://localhost').searchParams;
}

function normalizeVideoInput(item: Record<string, unknown>) {
  const title = String(item.title || '').trim().slice(0, 160);
  if (!title) throw new Error('Video title is required.');

  const provider = item.provider === 'bunny' ? 'bunny' : 'youtube';
  const rawUrl = String(item.playbackUrl || item.full_ref || '').trim();
  if (!rawUrl) throw new Error('Playback URL is required.');

  let fullRef = rawUrl;
  let autoThumb: string | null = null;
  if (provider === 'youtube') {
    const yt = media.parseYouTubeRef(rawUrl);
    if (!yt) throw new Error('Enter a valid YouTube watch, youtu.be, embed, or live URL.');
    fullRef = yt.id;
    autoThumb = yt.thumbnailUrl;
  } else if (!/^[A-Za-z0-9_-]{4,120}$/.test(rawUrl)) {
    throw new Error('Enter a valid Bunny Stream video ID.');
  }

  const contentType = media.ALLOWED_CONTENT_TYPES.has(String(item.contentType || 'full_match'))
    ? String(item.contentType)
    : 'full_match';

  const deliveryStatus = media.ALLOWED_DELIVERY_STATUSES.has(String(item.deliveryStatus || 'published'))
    ? String(item.deliveryStatus)
    : 'published';

  const thumbRaw = String(item.thumbnailUrl || '').trim();
  const thumbnailUrl = thumbRaw ? media.validateHttpsUrl(thumbRaw) : autoThumb;
  if (thumbRaw && !thumbnailUrl) throw new Error('Thumbnail URL must be a valid public https:// URL.');

  const publishedAt = item.publishedAt
    ? new Date(String(item.publishedAt)).toISOString()
    : deliveryStatus === 'published'
      ? new Date().toISOString()
      : null;

  return {
    title,
    provider,
    full_ref: fullRef,
    content_type: contentType,
    description: String(item.description || '').trim().slice(0, 1000) || null,
    thumbnail_url: thumbnailUrl,
    duration_label: String(item.durationLabel || '').trim().slice(0, 24) || null,
    delivery_status: deliveryStatus,
    published: deliveryStatus === 'published',
    published_at: publishedAt,
    recorded_on: /^\d{4}-\d{2}-\d{2}$/.test(String(item.recordedOn || '')) ? String(item.recordedOn) : null,
  };
}

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  setNoCacheJsonHeaders(res);
  const admin = await requireAdmin(req, res);
  if (!admin) return;

  const db = database();
  const params = queryParams(req);

  try {
    if (req.method === 'GET') {
      const q = String(params.get('q') || '').trim().toLowerCase();
      const ref = String(params.get('ref') || '').trim();

      const [{ data: bookings, error: bErr }, { data: videos, error: vErr }, { data: logs }] =
        await Promise.all([
          db
            .from('bookings')
            .select('id, ref, user_id, kind, status, service, sport, match_date, kickoff, ground, total_amount, amount_paid, details, created_at, profiles(id, name, email, auth_email, phone, team)')
            .order('created_at', { ascending: false })
            .limit(200),
          db
            .from('videos')
            .select('*')
            .order('created_at', { ascending: false })
            .limit(300),
          db
            .from('admin_audit_logs')
            .select('*')
            .eq('entity_type', 'video')
            .order('created_at', { ascending: false })
            .limit(30),
        ]);

      if (bErr) throw bErr;
      if (vErr) throw vErr;

      let filteredBookings = bookings || [];
      if (ref) {
        filteredBookings = filteredBookings.filter((b: { ref: string }) => b.ref === ref);
      } else if (q) {
        filteredBookings = filteredBookings.filter((b: Record<string, unknown>) => {
          const p = (b.profiles || {}) as Record<string, unknown>;
          const d = (b.details || {}) as Record<string, unknown>;
          const hay = [b.ref, b.sport, b.ground, b.service, p.name, p.email, p.auth_email, p.phone, p.team, d.orgName]
            .filter(Boolean)
            .join(' ')
            .toLowerCase();
          return hay.includes(q);
        });
      }

      const videosByBooking = new Map<string, unknown[]>();
      for (const v of videos || []) {
        if (!v.booking_id) continue;
        const list = videosByBooking.get(v.booking_id) || [];
        list.push(v);
        videosByBooking.set(v.booking_id, list);
      }

      const enriched = filteredBookings.slice(0, 60).map((b: Record<string, unknown>) => ({
        ...b,
        videos: videosByBooking.get(String(b.id)) || [],
      }));

      sendJson(res, 200, {
        success: true,
        data: { bookings: enriched, auditLogs: logs || [] },
      });
      return;
    }

    if (req.method === 'POST') {
      const body = (await readJsonBody(req)) as {
        bookingId?: string;
        bookingRef?: string;
        videos?: Record<string, unknown>[];
      };

      const bookingRef = String(body.bookingRef || '').trim();
      const bookingId = String(body.bookingId || '').trim();
      if (!bookingRef && !bookingId) {
        sendJson(res, 400, { success: false, error: 'Select a booking first.' });
        return;
      }

      const q = db.from('bookings').select('id, ref, user_id, match_date, service');
      const { data: booking, error: bErr } = await (bookingId ? q.eq('id', bookingId) : q.eq('ref', bookingRef)).maybeSingle();
      if (bErr) throw bErr;
      if (!booking) {
        sendJson(res, 404, { success: false, error: 'Booking not found.' });
        return;
      }

      const items: Record<string, unknown>[] =
        Array.isArray(body.videos) && body.videos.length ? body.videos : [body as unknown as Record<string, unknown>];
      const rows = items.map((item: Record<string, unknown>) => {
        const norm = normalizeVideoInput(item);
        return {
          ...norm,
          booking_id: booking.id,
          recorded_on: norm.recorded_on || booking.match_date || null,
          created_by: admin.uid,
        };
      });

      const { data: inserted, error: iErr } = await db.from('videos').insert(rows).select('*');
      if (iErr) throw iErr;

      for (const v of inserted || []) {
        await db.from('video_entitlements').upsert(
          {
            video_id: v.id,
            user_id: booking.user_id,
            booking_id: booking.id,
            granted_by: admin.uid,
            revoked_at: v.delivery_status === 'published' ? null : new Date().toISOString(),
          },
          { onConflict: 'video_id,user_id' }
        );
        await media.logAdminAudit(db, {
          adminId: admin.uid,
          adminEmail: admin.email,
          action: v.delivery_status === 'published' ? 'publish_video' : 'create_video_draft',
          entityType: 'video',
          entityId: v.id,
          bookingId: booking.id,
          details: { title: v.title, content_type: v.content_type, provider: v.provider, ref: booking.ref },
        });
      }

      sendJson(res, 200, { success: true, data: { videos: inserted || [] } });
      return;
    }

    if (req.method === 'PATCH') {
      const body = (await readJsonBody(req)) as Record<string, unknown>;
      const id = String(body.id || '').trim();
      if (!id) {
        sendJson(res, 400, { success: false, error: 'Video id is required.' });
        return;
      }

      const { data: existing, error: exErr } = await db.from('videos').select('*').eq('id', id).maybeSingle();
      if (exErr) throw exErr;
      if (!existing) {
        sendJson(res, 404, { success: false, error: 'Video not found.' });
        return;
      }

      const patch: Record<string, unknown> = {};
      if (body.title !== undefined) {
        const t = String(body.title).trim().slice(0, 160);
        if (!t) throw new Error('Video title cannot be empty.');
        patch.title = t;
      }
      if (body.contentType !== undefined && media.ALLOWED_CONTENT_TYPES.has(String(body.contentType))) {
        patch.content_type = String(body.contentType);
      }
      if (body.description !== undefined) {
        patch.description = String(body.description || '').trim().slice(0, 1000) || null;
      }
      if (body.durationLabel !== undefined) {
        patch.duration_label = String(body.durationLabel || '').trim().slice(0, 24) || null;
      }
      if (body.playbackUrl !== undefined) {
        const provider = existing.provider === 'bunny' ? 'bunny' : 'youtube';
        if (provider === 'youtube') {
          const yt = media.parseYouTubeRef(String(body.playbackUrl));
          if (!yt) throw new Error('Enter a valid YouTube URL.');
          patch.full_ref = yt.id;
          if (!body.thumbnailUrl) patch.thumbnail_url = yt.thumbnailUrl;
        } else {
          patch.full_ref = String(body.playbackUrl).trim().slice(0, 120);
        }
      }
      if (body.thumbnailUrl !== undefined) {
        const rawT = String(body.thumbnailUrl || '').trim();
        patch.thumbnail_url = rawT ? media.validateHttpsUrl(rawT) : null;
        if (rawT && !patch.thumbnail_url) throw new Error('Thumbnail URL must be a valid https:// URL.');
      }
      if (body.deliveryStatus !== undefined && media.ALLOWED_DELIVERY_STATUSES.has(String(body.deliveryStatus))) {
        const ds = String(body.deliveryStatus);
        patch.delivery_status = ds;
        patch.published = ds === 'published';
        if (ds === 'published' && !existing.published_at) patch.published_at = new Date().toISOString();
      }

      const { data: updated, error: uErr } = await db.from('videos').update(patch).eq('id', id).select('*').single();
      if (uErr) throw uErr;

      if (patch.delivery_status === 'revoked' || patch.delivery_status === 'draft') {
        await db.from('video_entitlements').update({ revoked_at: new Date().toISOString() }).eq('video_id', id);
      } else if (patch.delivery_status === 'published') {
        await db.from('video_entitlements').update({ revoked_at: null }).eq('video_id', id);
      }

      await media.logAdminAudit(db, {
        adminId: admin.uid,
        adminEmail: admin.email,
        action: patch.delivery_status === 'revoked' ? 'revoke_video' : 'update_video',
        entityType: 'video',
        entityId: id,
        bookingId: existing.booking_id || null,
        details: { patch },
      });

      sendJson(res, 200, { success: true, data: { video: updated } });
      return;
    }

    if (req.method === 'DELETE') {
      const id = String(params.get('id') || '').trim();
      if (!id) {
        sendJson(res, 400, { success: false, error: 'Video id is required.' });
        return;
      }
      const { data: existing } = await db.from('videos').select('id, title, booking_id').eq('id', id).maybeSingle();
      if (!existing) {
        sendJson(res, 404, { success: false, error: 'Video not found.' });
        return;
      }
      const { error: dErr } = await db.from('videos').delete().eq('id', id);
      if (dErr) throw dErr;

      await media.logAdminAudit(db, {
        adminId: admin.uid,
        adminEmail: admin.email,
        action: 'delete_video',
        entityType: 'video',
        entityId: id,
        bookingId: existing.booking_id || null,
        details: { title: existing.title },
      });

      sendJson(res, 200, { success: true, data: { deleted: id } });
      return;
    }

    sendJson(res, 405, { success: false, error: 'Method Not Allowed' });
  } catch (err) {
    sendJson(res, 400, {
      success: false,
      error: err instanceof Error ? err.message : 'Video operation failed.',
    });
  }
}
