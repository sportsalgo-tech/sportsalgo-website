import React, { useState, useEffect, useCallback } from 'react';
import { useAuth } from '@/context/AuthContext';
import { apiClient } from '@/services/apiClient';
import {
  Search,
  Video,
  Plus,
  Trash2,
  CheckCircle2,
  AlertTriangle,
  Eye,
  Ban,
  RefreshCw,
} from 'lucide-react';

interface VideoDraft {
  title: string;
  contentType: string;
  provider: 'youtube' | 'bunny';
  playbackUrl: string;
  thumbnailUrl: string;
  description: string;
  durationLabel: string;
  deliveryStatus: 'published' | 'draft';
  publishedAt: string;
}

const CONTENT_TYPES = [
  { value: 'full_match', label: 'Full Match Recording' },
  { value: 'match_highlights', label: 'Match Highlights' },
  { value: 'individual_highlights', label: 'Individual Highlights' },
  { value: 'team_highlights', label: 'Team Highlights' },
  { value: 'performance_analysis', label: 'Performance Analysis' },
  { value: 'match_replay', label: 'Match Replay' },
  { value: 'other', label: 'Other Match Content' },
];

const emptyDraft = (): VideoDraft => ({
  title: '',
  contentType: 'full_match',
  provider: 'youtube',
  playbackUrl: '',
  thumbnailUrl: '',
  description: '',
  durationLabel: '',
  deliveryStatus: 'published',
  publishedAt: '',
});

export const VideosPage: React.FC = () => {
  const { getIdToken } = useAuth();
  const [search, setSearch] = useState('');
  const [bookings, setBookings] = useState<Record<string, unknown>[]>([]);
  const [auditLogs, setAuditLogs] = useState<Record<string, unknown>[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<VideoDraft[]>([emptyDraft()]);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [editingVideoId, setEditingVideoId] = useState<string | null>(null);
  const [editPatch, setEditPatch] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; msg: string } | null>(null);

  const loadData = useCallback(
    async (q = search) => {
      setLoading(true);
      try {
        const token = await getIdToken();
        const data = await apiClient.getAdminVideos(token, q);
        setBookings(data.bookings || []);
        setAuditLogs(data.auditLogs || []);
        if (!selectedId && data.bookings?.length) {
          setSelectedId(String(data.bookings[0].id));
        }
      } catch (e) {
        setFeedback({ type: 'err', msg: e instanceof Error ? e.message : 'Failed to load videos.' });
      } finally {
        setLoading(false);
      }
    },
    [getIdToken, search, selectedId]
  );

  useEffect(() => {
    void loadData('');
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const selectedBooking = bookings.find((b) => String(b.id) === selectedId) || null;
  const selectedProfile = (selectedBooking?.profiles || {}) as Record<string, unknown>;
  const assignedVideos = ((selectedBooking?.videos || []) as Record<string, unknown>[]);

  const updateDraft = (idx: number, field: keyof VideoDraft, val: string) => {
    setDrafts((prev) => prev.map((d, i) => (i === idx ? { ...d, [field]: val } : d)));
  };

  const handlePublishBatch = async () => {
    if (!selectedBooking) return;
    setSaving(true);
    setFeedback(null);
    try {
      const token = await getIdToken();
      await apiClient.assignAdminVideos(token, {
        bookingId: String(selectedBooking.id),
        videos: drafts as unknown as Record<string, unknown>[],
      });
      setDrafts([emptyDraft()]);
      setPreviewOpen(false);
      setFeedback({ type: 'ok', msg: `Published ${drafts.length} video(s) to ${String(selectedBooking.ref)}.` });
      await loadData(search);
    } catch (e) {
      setFeedback({ type: 'err', msg: e instanceof Error ? e.message : 'Failed to publish videos.' });
    } finally {
      setSaving(false);
    }
  };

  const handleToggleRevoke = async (v: Record<string, unknown>) => {
    const nextStatus = v.delivery_status === 'revoked' ? 'published' : 'revoked';
    setSaving(true);
    setFeedback(null);
    try {
      const token = await getIdToken();
      await apiClient.updateAdminVideo(token, { id: v.id, deliveryStatus: nextStatus });
      setFeedback({ type: 'ok', msg: nextStatus === 'revoked' ? 'Video access revoked.' : 'Video republished.' });
      await loadData(search);
    } catch (e) {
      setFeedback({ type: 'err', msg: e instanceof Error ? e.message : 'Update failed.' });
    } finally {
      setSaving(false);
    }
  };

  const handleSaveEdit = async (id: string) => {
    setSaving(true);
    setFeedback(null);
    try {
      const token = await getIdToken();
      await apiClient.updateAdminVideo(token, { id, ...editPatch });
      setEditingVideoId(null);
      setEditPatch({});
      setFeedback({ type: 'ok', msg: 'Video updated.' });
      await loadData(search);
    } catch (e) {
      setFeedback({ type: 'err', msg: e instanceof Error ? e.message : 'Failed to update video.' });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    setSaving(true);
    setFeedback(null);
    try {
      const token = await getIdToken();
      await apiClient.deleteAdminVideo(token, id);
      setFeedback({ type: 'ok', msg: 'Video assignment removed.' });
      await loadData(search);
    } catch (e) {
      setFeedback({ type: 'err', msg: e instanceof Error ? e.message : 'Failed to delete video.' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-heading text-2xl font-bold tracking-wide text-white">
            Booking &amp; Video Delivery
          </h1>
          <p className="text-xs text-typography-muted">
            Assign unlisted YouTube or Bunny videos to verified customer bookings. Unlisted YouTube URLs remain shareable outside SportsAlgo once delivered and do not provide DRM.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadData(search)}
          className="inline-flex items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-3.5 py-2 text-xs font-medium text-white hover:bg-white/10"
        >
          <RefreshCw className="h-3.5 w-3.5" /> Refresh
        </button>
      </div>

      {feedback && (
        <div
          className={`flex items-center gap-2 rounded-2xl border p-3.5 text-xs ${
            feedback.type === 'ok'
              ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
              : 'border-red-500/30 bg-red-500/10 text-red-300'
          }`}
        >
          {feedback.type === 'ok' ? <CheckCircle2 className="h-4 w-4" /> : <AlertTriangle className="h-4 w-4" />}
          <span>{feedback.msg}</span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: Search & Booking Selector */}
        <div className="space-y-3 lg:col-span-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void loadData(search);
            }}
            className="flex gap-2"
          >
            <div className="relative flex-1">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-typography-subtle" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search customer, email, or SA-ref..."
                className="w-full rounded-xl border border-white/10 bg-dark-card py-2 pl-9 pr-3 text-xs text-white placeholder:text-typography-subtle focus:border-brand-red focus:outline-none"
              />
            </div>
            <button
              type="submit"
              className="rounded-xl bg-brand-red px-3.5 py-2 text-xs font-semibold text-white hover:bg-brand-redHover"
            >
              Find
            </button>
          </form>

          <div className="max-h-[540px] space-y-2 overflow-y-auto pr-1">
            {loading && !bookings.length ? (
              <p className="p-4 text-xs text-typography-muted">Loading bookings...</p>
            ) : !bookings.length ? (
              <p className="p-4 text-xs text-typography-muted">No matching bookings found.</p>
            ) : (
              bookings.map((b) => {
                const prof = (b.profiles || {}) as Record<string, unknown>;
                const vids = (b.videos || []) as Record<string, unknown>[];
                const isSel = String(b.id) === selectedId;
                return (
                  <button
                    key={String(b.id)}
                    type="button"
                    onClick={() => {
                      setSelectedId(String(b.id));
                      setPreviewOpen(false);
                    }}
                    className={`w-full rounded-2xl border p-3.5 text-left transition ${
                      isSel
                        ? 'border-brand-red bg-brand-red/10'
                        : 'border-white/10 bg-dark-card hover:border-white/25'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-semibold text-white">{String(b.ref)}</span>
                      <span className="rounded-full bg-white/10 px-2 py-0.5 font-mono text-[10px] text-typography-muted">
                        {vids.length} video{vids.length === 1 ? '' : 's'}
                      </span>
                    </div>
                    <p className="mt-1 truncate text-xs font-medium text-white">
                      {String(prof.name || prof.email || 'Customer')} · {String(b.sport || b.service || '')}
                    </p>
                    <p className="truncate text-[11px] text-typography-subtle">
                      {String(prof.auth_email || prof.email || '')} · {String(b.status)}
                    </p>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Right: Selected Booking Workspace */}
        <div className="space-y-6 lg:col-span-8">
          {!selectedBooking ? (
            <div className="rounded-2xl border border-white/10 bg-dark-card p-6 text-xs text-typography-muted">
              Select a booking from the left to manage its delivered videos.
            </div>
          ) : (
            <>
              {/* Recipient & Package Summary */}
              <div className="rounded-2xl border border-white/10 bg-dark-card p-5">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <span className="font-mono text-[10px] uppercase tracking-widest text-brand-red">
                      Selected Booking · {String(selectedBooking.ref)}
                    </span>
                    <h2 className="mt-1 text-base font-semibold text-white">
                      {String(selectedProfile.name || 'Customer')} ({String(selectedProfile.auth_email || selectedProfile.email || '')})
                    </h2>
                    <p className="mt-0.5 text-xs text-typography-muted">
                      Package: {String(selectedBooking.service || '—')} · Sport: {String(selectedBooking.sport || '—')} · Ground: {String(selectedBooking.ground || '—')}
                    </p>
                  </div>
                  <div className="text-right font-mono text-xs">
                    <div className="text-white">Status: {String(selectedBooking.status)}</div>
                    <div className="text-typography-muted">
                      Paid: ₹{Number(selectedBooking.amount_paid || 0)} / ₹{Number(selectedBooking.total_amount || 0)}
                    </div>
                  </div>
                </div>
              </div>

              {/* Assigned Videos */}
              <div className="rounded-2xl border border-white/10 bg-dark-card p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="font-mono text-xs uppercase tracking-wider text-typography-muted">
                    Assigned Match Content ({assignedVideos.length})
                  </h3>
                </div>
                {!assignedVideos.length ? (
                  <p className="text-xs text-typography-subtle">No videos assigned to this booking yet.</p>
                ) : (
                  <div className="space-y-3">
                    {assignedVideos.map((v) => {
                      const vidId = String(v.id);
                      const isEditing = editingVideoId === vidId;
                      return (
                        <div key={vidId} className="rounded-xl border border-white/10 bg-white/[0.02] p-3.5 space-y-2">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div>
                              <span className="font-mono text-[10px] uppercase text-brand-red">
                                {String(v.content_type || 'full_match').replace(/_/g, ' ')} · {String(v.provider)}
                              </span>
                              <p className="text-sm font-medium text-white">{String(v.title)}</p>
                              <p className="font-mono text-[11px] text-typography-subtle">
                                Ref: {String(v.full_ref)} · Delivery: {String(v.delivery_status || 'published')}
                              </p>
                            </div>
                            <div className="flex flex-wrap items-center gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingVideoId(isEditing ? null : vidId);
                                  setEditPatch({
                                    title: String(v.title || ''),
                                    contentType: String(v.content_type || 'full_match'),
                                    playbackUrl: String(v.full_ref || ''),
                                    description: String(v.description || ''),
                                  });
                                }}
                                className="rounded-lg border border-white/15 px-2.5 py-1 text-[11px] text-white hover:bg-white/10"
                              >
                                {isEditing ? 'Close' : 'Edit'}
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleToggleRevoke(v)}
                                disabled={saving}
                                className="inline-flex items-center gap-1 rounded-lg border border-amber-500/30 px-2.5 py-1 text-[11px] text-amber-300 hover:bg-amber-500/10"
                              >
                                <Ban className="h-3 w-3" />
                                {v.delivery_status === 'revoked' ? 'Republish' : 'Revoke'}
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleDelete(vidId)}
                                disabled={saving}
                                className="inline-flex items-center gap-1 rounded-lg border border-red-500/30 px-2.5 py-1 text-[11px] text-red-300 hover:bg-red-500/10"
                              >
                                <Trash2 className="h-3 w-3" /> Remove
                              </button>
                            </div>
                          </div>

                          {isEditing && (
                            <div className="grid grid-cols-1 gap-2 border-t border-white/10 pt-3 sm:grid-cols-2">
                              <input
                                value={editPatch.title || ''}
                                onChange={(e) => setEditPatch((p) => ({ ...p, title: e.target.value }))}
                                placeholder="Title"
                                className="rounded-lg border border-white/10 bg-dark-bg px-3 py-1.5 text-xs text-white"
                              />
                              <select
                                value={editPatch.contentType || 'full_match'}
                                onChange={(e) => setEditPatch((p) => ({ ...p, contentType: e.target.value }))}
                                className="rounded-lg border border-white/10 bg-dark-bg px-3 py-1.5 text-xs text-white"
                              >
                                {CONTENT_TYPES.map((ct) => (
                                  <option key={ct.value} value={ct.value}>{ct.label}</option>
                                ))}
                              </select>
                              <input
                                value={editPatch.playbackUrl || ''}
                                onChange={(e) => setEditPatch((p) => ({ ...p, playbackUrl: e.target.value }))}
                                placeholder="Replace YouTube URL or ID"
                                className="rounded-lg border border-white/10 bg-dark-bg px-3 py-1.5 text-xs text-white sm:col-span-2"
                              />
                              <button
                                type="button"
                                onClick={() => void handleSaveEdit(vidId)}
                                disabled={saving}
                                className="rounded-lg bg-brand-red px-3 py-1.5 text-xs font-semibold text-white sm:col-span-2"
                              >
                                Save Changes
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Batch Video Assignment Form */}
              <div className="rounded-2xl border border-white/10 bg-dark-card p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="flex items-center gap-2 font-mono text-xs uppercase tracking-wider text-white">
                    <Video className="h-4 w-4 text-brand-red" /> Assign New Video(s)
                  </h3>
                  <button
                    type="button"
                    onClick={() => setDrafts((prev) => [...prev, emptyDraft()])}
                    className="inline-flex items-center gap-1 rounded-xl border border-white/15 px-3 py-1.5 text-xs text-white hover:bg-white/10"
                  >
                    <Plus className="h-3.5 w-3.5" /> Add Another Video
                  </button>
                </div>

                {drafts.map((d, idx) => (
                  <div key={idx} className="space-y-3 rounded-xl border border-white/10 bg-white/[0.02] p-4">
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-[10px] text-typography-subtle">VIDEO #{idx + 1}</span>
                      {drafts.length > 1 && (
                        <button
                          type="button"
                          onClick={() => setDrafts((prev) => prev.filter((_, i) => i !== idx))}
                          className="text-xs text-red-400 hover:underline"
                        >
                          Remove row
                        </button>
                      )}
                    </div>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <input
                        value={d.title}
                        onChange={(e) => updateDraft(idx, 'title', e.target.value)}
                        placeholder="Video title (e.g. Full Match Recording)"
                        className="rounded-xl border border-white/10 bg-dark-bg px-3 py-2 text-xs text-white"
                      />
                      <select
                        value={d.contentType}
                        onChange={(e) => updateDraft(idx, 'contentType', e.target.value)}
                        className="rounded-xl border border-white/10 bg-dark-bg px-3 py-2 text-xs text-white"
                      >
                        {CONTENT_TYPES.map((ct) => (
                          <option key={ct.value} value={ct.value}>{ct.label}</option>
                        ))}
                      </select>
                      <select
                        value={d.provider}
                        onChange={(e) => updateDraft(idx, 'provider', e.target.value)}
                        className="rounded-xl border border-white/10 bg-dark-bg px-3 py-2 text-xs text-white"
                      >
                        <option value="youtube">YouTube (Unlisted)</option>
                        <option value="bunny">Bunny Stream</option>
                      </select>
                      <input
                        value={d.playbackUrl}
                        onChange={(e) => updateDraft(idx, 'playbackUrl', e.target.value)}
                        placeholder="YouTube URL (watch, youtu.be, live, embed) or ID"
                        className="rounded-xl border border-white/10 bg-dark-bg px-3 py-2 text-xs text-white"
                      />
                      <input
                        value={d.thumbnailUrl}
                        onChange={(e) => updateDraft(idx, 'thumbnailUrl', e.target.value)}
                        placeholder="Optional Thumbnail URL (https://...)"
                        className="rounded-xl border border-white/10 bg-dark-bg px-3 py-2 text-xs text-white"
                      />
                      <input
                        value={d.durationLabel}
                        onChange={(e) => updateDraft(idx, 'durationLabel', e.target.value)}
                        placeholder="Duration (e.g. 1:32:00)"
                        className="rounded-xl border border-white/10 bg-dark-bg px-3 py-2 text-xs text-white"
                      />
                      <select
                        value={d.deliveryStatus}
                        onChange={(e) => updateDraft(idx, 'deliveryStatus', e.target.value)}
                        className="rounded-xl border border-white/10 bg-dark-bg px-3 py-2 text-xs text-white"
                      >
                        <option value="published">Publish Immediately</option>
                        <option value="draft">Save as Draft</option>
                      </select>
                      <input
                        type="date"
                        value={d.publishedAt}
                        onChange={(e) => updateDraft(idx, 'publishedAt', e.target.value)}
                        className="rounded-xl border border-white/10 bg-dark-bg px-3 py-2 text-xs text-white"
                      />
                    </div>
                    <textarea
                      value={d.description}
                      onChange={(e) => updateDraft(idx, 'description', e.target.value)}
                      placeholder="Optional description"
                      rows={2}
                      className="w-full rounded-xl border border-white/10 bg-dark-bg px-3 py-2 text-xs text-white"
                    />
                  </div>
                ))}

                {!previewOpen ? (
                  <button
                    type="button"
                    onClick={() => setPreviewOpen(true)}
                    className="inline-flex items-center gap-2 rounded-xl bg-brand-red px-4 py-2.5 text-xs font-semibold text-white hover:bg-brand-redHover"
                  >
                    <Eye className="h-4 w-4" /> Preview &amp; Confirm
                  </button>
                ) : (
                  <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 space-y-3">
                    <p className="text-xs font-semibold text-white">
                      Confirm delivery to {String(selectedProfile.name || selectedProfile.email)} ({String(selectedBooking.ref)})
                    </p>
                    <ul className="list-disc pl-5 text-xs text-amber-100 space-y-1">
                      {drafts.map((d, i) => (
                        <li key={i}>
                          <strong>{d.title || '(Untitled)'}</strong> · {d.contentType} · {d.playbackUrl}
                        </li>
                      ))}
                    </ul>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => void handlePublishBatch()}
                        className="rounded-xl bg-brand-red px-4 py-2 text-xs font-semibold text-white hover:bg-brand-redHover disabled:opacity-50"
                      >
                        {saving ? 'Publishing...' : 'Publish Content'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setPreviewOpen(false)}
                        className="rounded-xl border border-white/15 px-4 py-2 text-xs text-white"
                      >
                        Back to Edit
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </>
          )}

          {/* Audit Log */}
          <div className="rounded-2xl border border-white/10 bg-dark-card p-5 space-y-3">
            <h3 className="font-mono text-xs uppercase tracking-wider text-typography-muted">
              Recent Video Delivery Audit Log
            </h3>
            {!auditLogs.length ? (
              <p className="text-xs text-typography-subtle">No video audit events recorded yet.</p>
            ) : (
              <div className="space-y-2 text-xs">
                {auditLogs.slice(0, 8).map((log) => (
                  <div key={String(log.id)} className="flex flex-wrap justify-between gap-2 border-t border-white/5 pt-2">
                    <span className="text-white">
                      <strong className="font-mono text-brand-red">{String(log.action)}</strong> · {String(log.admin_email || 'admin')}
                    </span>
                    <span className="font-mono text-[11px] text-typography-subtle">
                      {new Date(String(log.created_at)).toLocaleString()}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
