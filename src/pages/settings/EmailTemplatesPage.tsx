import React, { useCallback, useEffect, useState } from 'react';
import { Mail, RotateCcw, Save, Send, Eye, CheckCircle2, AlertCircle } from 'lucide-react';
import clsx from 'clsx';
import { useAuth } from '@/context/AuthContext';
import { apiClient, EmailTemplateItem } from '@/services/apiClient';
import { LoadingSkeleton } from '@/components/common/LoadingSkeleton';

export const EmailTemplatesPage: React.FC = () => {
  const { getIdToken } = useAuth();
  const [templates, setTemplates] = useState<EmailTemplateItem[]>([]);
  const [selectedKey, setSelectedKey] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; msg: string } | null>(null);

  const [subjectTemplate, setSubjectTemplate] = useState('');
  const [eyebrow, setEyebrow] = useState('');
  const [titleTemplate, setTitleTemplate] = useState('');
  const [leadTemplate, setLeadTemplate] = useState('');
  const [ctaLabel, setCtaLabel] = useState('');

  const syncForm = (item: EmailTemplateItem) => {
    setSubjectTemplate(item.subjectTemplate);
    setEyebrow(item.eyebrow);
    setTitleTemplate(item.titleTemplate);
    setLeadTemplate(item.leadTemplate);
    setCtaLabel(item.ctaLabel);
  };

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const token = await getIdToken();
      const res = await apiClient.getEmailTemplates(token);
      setTemplates(res.templates);
      if (res.templates.length > 0) {
        const first = res.templates.find((t) => t.key === selectedKey) || res.templates[0];
        setSelectedKey(first.key);
        syncForm(first);
      }
    } catch (e) {
      setFeedback({
        type: 'err',
        msg: e instanceof Error ? e.message : 'Unable to load email templates.',
      });
    } finally {
      setLoading(false);
    }
  }, [getIdToken, selectedKey]);

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const current = templates.find((t) => t.key === selectedKey) || null;

  const handleSelect = (item: EmailTemplateItem) => {
    setSelectedKey(item.key);
    syncForm(item);
    setFeedback(null);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!current) return;
    setBusy(true);
    setFeedback(null);
    try {
      const token = await getIdToken();
      const res = await apiClient.updateEmailTemplate(token, {
        key: current.key,
        subjectTemplate,
        eyebrow,
        titleTemplate,
        leadTemplate,
        ctaLabel,
      });
      setTemplates((prev) => prev.map((t) => (t.key === current.key ? res.template : t)));
      syncForm(res.template);
      setFeedback({ type: 'ok', msg: `Saved "${res.template.name}" template.` });
    } catch (err) {
      setFeedback({
        type: 'err',
        msg: err instanceof Error ? err.message : 'Could not save template.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleReset = async () => {
    if (!current) return;
    setBusy(true);
    setFeedback(null);
    try {
      const token = await getIdToken();
      const res = await apiClient.updateEmailTemplate(token, {
        key: current.key,
        reset: true,
      });
      setTemplates((prev) => prev.map((t) => (t.key === current.key ? res.template : t)));
      syncForm(res.template);
      setFeedback({ type: 'ok', msg: `Reset "${res.template.name}" to default.` });
    } catch (err) {
      setFeedback({
        type: 'err',
        msg: err instanceof Error ? err.message : 'Could not reset template.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleTest = async () => {
    if (!current) return;
    setBusy(true);
    setFeedback(null);
    try {
      const token = await getIdToken();
      const res = await apiClient.sendTestEmailTemplate(token, current.key);
      setFeedback({
        type: 'ok',
        msg: res.sent
          ? `Sample test email sent to ${res.recipient}.`
          : `Test request processed for ${res.recipient}.`,
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        msg: err instanceof Error ? err.message : 'Could not send test email.',
      });
    } finally {
      setBusy(false);
    }
  };

  const customerTemplates = templates.filter((t) => t.audience === 'customer');
  const adminTemplates = templates.filter((t) => t.audience === 'admin');

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-heading text-3xl font-extrabold tracking-tight text-white md:text-4xl">
          EMAIL TEMPLATES
        </h1>
        <p className="mt-1 text-xs font-mono text-typography-muted">
          Manage all 11 transactional SportsAlgo emails, live HTML previews, and test sends from one place.
        </p>
      </div>

      {feedback && (
        <div
          className={clsx(
            'flex items-start gap-2.5 rounded-2xl border p-3.5 text-xs',
            feedback.type === 'ok'
              ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200'
              : 'border-red-500/30 bg-red-500/10 text-red-200'
          )}
        >
          {feedback.type === 'ok' ? (
            <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5 text-emerald-400" />
          ) : (
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-red-400" />
          )}
          <span>{feedback.msg}</span>
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <LoadingSkeleton className="h-96" count={1} />
          <LoadingSkeleton className="h-96 lg:col-span-2" count={1} />
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Template Selector */}
          <div className="lg:col-span-4 space-y-5">
            <div className="rounded-2xl border border-white/10 bg-dark-card/90 p-4 space-y-3">
              <div className="font-mono text-[10px] uppercase tracking-widest text-typography-subtle">
                Customer Emails ({customerTemplates.length})
              </div>
              <div className="space-y-1.5">
                {customerTemplates.map((t) => (
                  <button
                    key={t.key}
                    type="button"
                    onClick={() => handleSelect(t)}
                    className={clsx(
                      'w-full text-left rounded-xl border px-3.5 py-2.5 transition-colors',
                      selectedKey === t.key
                        ? 'border-brand-red bg-brand-red/15 text-white'
                        : 'border-white/5 bg-white/[0.02] text-typography-muted hover:border-white/15 hover:text-white'
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold">{t.name}</span>
                      {t.customized && (
                        <span className="rounded-full bg-brand-red/20 px-2 py-0.5 font-mono text-[9px] uppercase text-brand-red">
                          Edited
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 truncate font-mono text-[10px] text-typography-faint">
                      {t.key}
                    </p>
                  </button>
                ))}
              </div>

              <div className="pt-2 font-mono text-[10px] uppercase tracking-widest text-typography-subtle">
                Admin Alerts ({adminTemplates.length})
              </div>
              <div className="space-y-1.5">
                {adminTemplates.map((t) => (
                  <button
                    key={t.key}
                    type="button"
                    onClick={() => handleSelect(t)}
                    className={clsx(
                      'w-full text-left rounded-xl border px-3.5 py-2.5 transition-colors',
                      selectedKey === t.key
                        ? 'border-brand-red bg-brand-red/15 text-white'
                        : 'border-white/5 bg-white/[0.02] text-typography-muted hover:border-white/15 hover:text-white'
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold">{t.name}</span>
                      {t.customized && (
                        <span className="rounded-full bg-brand-red/20 px-2 py-0.5 font-mono text-[9px] uppercase text-brand-red">
                          Edited
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 truncate font-mono text-[10px] text-typography-faint">
                      {t.key}
                    </p>
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Editor + Live Preview */}
          {current && (
            <div className="lg:col-span-8 space-y-6">
              <form
                onSubmit={handleSave}
                className="rounded-2xl border border-white/10 bg-dark-card/90 p-5 space-y-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-white/10 pb-3.5">
                  <div>
                    <div className="flex items-center gap-2">
                      <Mail className="h-4 w-4 text-brand-red" />
                      <h2 className="font-heading text-xl font-bold text-white">
                        {current.name}
                      </h2>
                    </div>
                    <p className="mt-0.5 text-xs text-typography-muted">{current.description}</p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={handleTest}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3 py-2 font-mono text-[11px] font-semibold text-white hover:bg-white/10 disabled:opacity-50"
                    >
                      <Send className="h-3.5 w-3.5" />
                      Send Test
                    </button>
                    {current.customized && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={handleReset}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3 py-2 font-mono text-[11px] font-semibold text-typography-muted hover:text-white disabled:opacity-50"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        Reset Default
                      </button>
                    )}
                    <button
                      type="submit"
                      disabled={busy}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-brand-red px-4 py-2 font-mono text-[11px] font-semibold text-white hover:bg-red-700 disabled:opacity-50"
                    >
                      <Save className="h-3.5 w-3.5" />
                      Save Changes
                    </button>
                  </div>
                </div>

                <div>
                  <span className="font-mono text-[10px] uppercase tracking-wider text-typography-subtle">
                    Available placeholders:{' '}
                  </span>
                  <span className="inline-flex flex-wrap gap-1.5 mt-1">
                    {current.variables.map((v) => (
                      <code
                        key={v}
                        className="rounded-md border border-white/10 bg-white/5 px-1.5 py-0.5 font-mono text-[10px] text-white"
                      >
                        {`{{${v}}}`}
                      </code>
                    ))}
                  </span>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <label className="block space-y-1.5">
                    <span className="font-mono text-[11px] text-typography-muted">
                      Email Subject *
                    </span>
                    <input
                      type="text"
                      required
                      value={subjectTemplate}
                      onChange={(e) => setSubjectTemplate(e.target.value)}
                      className="w-full rounded-xl border border-white/10 bg-dark-bg px-3 py-2 text-sm text-white focus:border-brand-red focus:outline-none"
                    />
                  </label>
                  <label className="block space-y-1.5">
                    <span className="font-mono text-[11px] text-typography-muted">
                      Header Eyebrow
                    </span>
                    <input
                      type="text"
                      value={eyebrow}
                      onChange={(e) => setEyebrow(e.target.value)}
                      className="w-full rounded-xl border border-white/10 bg-dark-bg px-3 py-2 text-sm text-white focus:border-brand-red focus:outline-none"
                    />
                  </label>
                </div>

                <label className="block space-y-1.5">
                  <span className="font-mono text-[11px] text-typography-muted">
                    Headline * (new line renders second line in red)
                  </span>
                  <textarea
                    rows={2}
                    required
                    value={titleTemplate}
                    onChange={(e) => setTitleTemplate(e.target.value)}
                    className="w-full rounded-xl border border-white/10 bg-dark-bg px-3 py-2 text-sm text-white focus:border-brand-red focus:outline-none"
                  />
                </label>

                <label className="block space-y-1.5">
                  <span className="font-mono text-[11px] text-typography-muted">
                    Message Body *
                  </span>
                  <textarea
                    rows={3}
                    required
                    value={leadTemplate}
                    onChange={(e) => setLeadTemplate(e.target.value)}
                    className="w-full rounded-xl border border-white/10 bg-dark-bg px-3 py-2 text-sm text-white focus:border-brand-red focus:outline-none"
                  />
                </label>

                <label className="block space-y-1.5 sm:max-w-xs">
                  <span className="font-mono text-[11px] text-typography-muted">
                    Primary Button Label
                  </span>
                  <input
                    type="text"
                    value={ctaLabel}
                    onChange={(e) => setCtaLabel(e.target.value)}
                    className="w-full rounded-xl border border-white/10 bg-dark-bg px-3 py-2 text-sm text-white focus:border-brand-red focus:outline-none"
                  />
                </label>
              </form>

              <div className="rounded-2xl border border-white/10 bg-dark-card/90 p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 font-mono text-xs uppercase tracking-wider text-white">
                    <Eye className="h-4 w-4 text-brand-red" />
                    Live HTML Preview
                  </div>
                  <span className="font-mono text-[11px] text-typography-subtle">
                    Subject: {current.previewSubject}
                  </span>
                </div>
                <div className="overflow-hidden rounded-xl border border-white/10 bg-[#F0F0F0]">
                  <iframe
                    title={`Preview: ${current.name}`}
                    sandbox="allow-same-origin"
                    srcDoc={current.previewHtml.replace(
                      /https?:\/\/[^"']+\/email\/logo-on-dark\.png/g,
                      `${window.location.origin}/email/logo-on-dark.png`
                    )}
                    className="h-[540px] w-full border-0"
                  />
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
