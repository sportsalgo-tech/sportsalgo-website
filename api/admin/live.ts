import type { IncomingMessage, ServerResponse } from 'node:http';
import { createRequire } from 'node:module';
import { requireAdmin, database } from '../../server/auth/admin.js';
import { readJsonBody, sendJson, setNoCacheJsonHeaders } from '../../server/http/apiHelpers.js';

const media = createRequire(import.meta.url)('../../server/v4/_lib/media.js');

async function syncBookingNotification(
  db: ReturnType<typeof database>,
  stream: Record<string, unknown>,
  active: boolean
) {
  const streamId = String(stream.id);
  const bookingId = stream.booking_id ? String(stream.booking_id) : null;
  if (!bookingId) return;

  if (!active) {
    await db.from('live_notifications').update({ active: false }).eq('stream_id', streamId);
    return;
  }

  const { data: booking } = await db.from('bookings').select('id, user_id').eq('id', bookingId).maybeSingle();
  if (!booking) return;

  await db.from('live_notifications').upsert(
    {
      stream_id: streamId,
      booking_id: booking.id,
      user_id: booking.user_id,
      message: 'Your game is now live!',
      active: true,
      delivery_channel: 'in_app',
      external_status: 'pending',
    },
    { onConflict: 'stream_id,user_id' }
  );
}

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  setNoCacheJsonHeaders(res);
  const admin = await requireAdmin(req, res);
  if (!admin) return;

  const db = database();

  try {
    if (req.method === 'GET') {
      const [{ data: streams, error: sErr }, { data: bookings }, { data: events }, { data: logs }] =
        await Promise.all([
          db.from('live_streams').select('*').order('created_at', { ascending: false }).limit(100),
          db
            .from('bookings')
            .select('id, ref, sport, ground, match_date, status, user_id, profiles(name, email)')
            .neq('status', 'cancelled')
            .order('created_at', { ascending: false })
            .limit(100),
          db.from('events').select('id, name, venue, event_date').order('created_at', { ascending: false }).limit(50),
          db
            .from('admin_audit_logs')
            .select('*')
            .eq('entity_type', 'live_stream')
            .order('created_at', { ascending: false })
            .limit(30),
        ]);

      if (sErr) throw sErr;

      sendJson(res, 200, {
        success: true,
        data: {
          serverTime: new Date().toISOString(),
          streams: streams || [],
          bookings: bookings || [],
          events: events || [],
          auditLogs: logs || [],
        },
      });
      return;
    }

    if (req.method === 'POST') {
      const body = (await readJsonBody(req)) as Record<string, unknown>;
      const title = String(body.title || '').trim().slice(0, 160);
      if (!title) throw new Error('Match title is required.');

      const provider = String(body.provider || 'xbotgo');
      const urlCheck = media.validateLiveStreamUrl(provider, String(body.playbackUrl || ''));
      if (!urlCheck.ok) throw new Error(urlCheck.error);

      const visibility = media.ALLOWED_STREAM_VISIBILITY.has(String(body.visibility || 'authenticated_all'))
        ? String(body.visibility)
        : 'authenticated_all';

      const durationMinutes = Math.min(720, Math.max(15, Math.round(Number(body.durationMinutes) || 120)));
      const mode = String(body.publishMode || 'live'); // 'live' | 'scheduled' | 'draft'
      const startsAt =
        mode === 'live'
          ? new Date()
          : body.startsAt
            ? new Date(String(body.startsAt))
            : new Date();
      if (Number.isNaN(startsAt.getTime())) throw new Error('Invalid start date/time.');
      const endsAt = new Date(startsAt.getTime() + durationMinutes * 60 * 1000);

      const status = mode === 'live' ? 'live' : mode === 'scheduled' ? 'scheduled' : 'draft';
      const thumbRaw = String(body.thumbnailUrl || '').trim();
      const thumbnailUrl = thumbRaw ? media.validateHttpsUrl(thumbRaw) : urlCheck.thumbnailUrl;
      if (thumbRaw && !thumbnailUrl) throw new Error('Thumbnail URL must be a valid https:// URL.');

      const row = {
        booking_id: body.bookingId ? String(body.bookingId) : null,
        event_id: body.eventId ? String(body.eventId) : null,
        title,
        home_team: String(body.homeTeam || '').trim().slice(0, 100) || null,
        away_team: String(body.awayTeam || '').trim().slice(0, 100) || null,
        sport: String(body.sport || '').trim().slice(0, 60) || null,
        competition: String(body.competition || '').trim().slice(0, 120) || null,
        venue: String(body.venue || '').trim().slice(0, 160) || null,
        provider,
        playback_url: urlCheck.normalizedUrl,
        thumbnail_url: thumbnailUrl,
        visibility,
        status,
        provider_status: status === 'live' ? 'admin_published' : null,
        starts_at: startsAt.toISOString(),
        ends_at: endsAt.toISOString(),
        created_by: admin.uid,
      };

      const { data: created, error: cErr } = await db.from('live_streams').insert(row).select('*').single();
      if (cErr) throw cErr;

      if (status === 'live') {
        await syncBookingNotification(db, created, true);
      }

      await media.logAdminAudit(db, {
        adminId: admin.uid,
        adminEmail: admin.email,
        action: `live_${status}`,
        entityType: 'live_stream',
        entityId: created.id,
        bookingId: created.booking_id || null,
        details: { title: created.title, provider: created.provider, visibility: created.visibility, ends_at: created.ends_at },
      });

      sendJson(res, 200, { success: true, data: { stream: created } });
      return;
    }

    if (req.method === 'PATCH') {
      const body = (await readJsonBody(req)) as Record<string, unknown>;
      const id = String(body.id || '').trim();
      if (!id) throw new Error('Stream id is required.');

      const { data: existing, error: exErr } = await db.from('live_streams').select('*').eq('id', id).maybeSingle();
      if (exErr) throw exErr;
      if (!existing) {
        sendJson(res, 404, { success: false, error: 'Live stream not found.' });
        return;
      }

      const action = String(body.action || 'update');
      const patch: Record<string, unknown> = {};

      if (body.title !== undefined) patch.title = String(body.title).trim().slice(0, 160);
      if (body.homeTeam !== undefined) patch.home_team = String(body.homeTeam || '').trim().slice(0, 100) || null;
      if (body.awayTeam !== undefined) patch.away_team = String(body.awayTeam || '').trim().slice(0, 100) || null;
      if (body.sport !== undefined) patch.sport = String(body.sport || '').trim().slice(0, 60) || null;
      if (body.competition !== undefined) patch.competition = String(body.competition || '').trim().slice(0, 120) || null;
      if (body.venue !== undefined) patch.venue = String(body.venue || '').trim().slice(0, 160) || null;
      if (body.visibility !== undefined && media.ALLOWED_STREAM_VISIBILITY.has(String(body.visibility))) {
        patch.visibility = String(body.visibility);
      }
      if (body.playbackUrl !== undefined) {
        const provider = String(body.provider || existing.provider);
        const urlCheck = media.validateLiveStreamUrl(provider, String(body.playbackUrl));
        if (!urlCheck.ok) throw new Error(urlCheck.error);
        patch.provider = provider;
        patch.playback_url = urlCheck.normalizedUrl;
      }
      if (body.startsAt !== undefined && body.durationMinutes !== undefined) {
        const s = new Date(String(body.startsAt));
        const dur = Math.min(720, Math.max(15, Math.round(Number(body.durationMinutes) || 120)));
        if (!Number.isNaN(s.getTime())) {
          patch.starts_at = s.toISOString();
          patch.ends_at = new Date(s.getTime() + dur * 60 * 1000).toISOString();
        }
      } else if (body.durationMinutes !== undefined) {
        const dur = Math.min(720, Math.max(15, Math.round(Number(body.durationMinutes) || 120)));
        const baseStart = new Date(String(patch.starts_at || existing.starts_at));
        patch.ends_at = new Date(baseStart.getTime() + dur * 60 * 1000).toISOString();
      }

      if (action === 'publish') {
        const now = new Date();
        const dur = Math.min(720, Math.max(15, Math.round(Number(body.durationMinutes) || 120)));
        patch.status = 'live';
        patch.provider_status = 'admin_published';
        patch.ended_at = null;
        if (!patch.starts_at) patch.starts_at = now.toISOString();
        if (!patch.ends_at) patch.ends_at = new Date(now.getTime() + dur * 60 * 1000).toISOString();
      } else if (action === 'end') {
        patch.status = 'ended';
        patch.ended_at = new Date().toISOString();
      } else if (action === 'cancel') {
        patch.status = 'cancelled';
        patch.ended_at = new Date().toISOString();
      } else if (action === 'archive') {
        patch.status = 'archived';
        if (!existing.ended_at) patch.ended_at = new Date().toISOString();
      }

      const { data: updated, error: uErr } = await db.from('live_streams').update(patch).eq('id', id).select('*').single();
      if (uErr) throw uErr;

      await syncBookingNotification(db, updated, updated.status === 'live' && !updated.ended_at);

      await media.logAdminAudit(db, {
        adminId: admin.uid,
        adminEmail: admin.email,
        action: `live_${action}`,
        entityType: 'live_stream',
        entityId: id,
        bookingId: updated.booking_id || null,
        details: { status: updated.status, starts_at: updated.starts_at, ends_at: updated.ends_at },
      });

      sendJson(res, 200, { success: true, data: { stream: updated } });
      return;
    }

    sendJson(res, 405, { success: false, error: 'Method Not Allowed' });
  } catch (err) {
    sendJson(res, 400, {
      success: false,
      error: err instanceof Error ? err.message : 'Live stream operation failed.',
    });
  }
}
