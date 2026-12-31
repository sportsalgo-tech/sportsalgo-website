import type { IncomingMessage, ServerResponse } from 'node:http';
import { createRequire } from 'node:module';
import { requireAdmin, database } from '../auth/admin.js';
import { readJsonBody, sendJson, setNoCacheJsonHeaders } from '../http/apiHelpers.js';

const require = createRequire(import.meta.url);
const emailTemplates = require('../v4/_lib/emailTemplates.js');
const emails = require('../v4/_lib/emails.js');
const core = require('../v4/_lib/core.js');

interface EmailTemplateRow {
  key: string;
  subject_template: string;
  eyebrow: string;
  title_template: string;
  lead_template: string;
  cta_label: string;
  updated_at?: string;
}

function formatItem(
  meta: (typeof emailTemplates.TEMPLATE_CATALOG)[number],
  override: EmailTemplateRow | null
) {
  const preview = emails.buildSamplePreview(meta.key, override || null);
  return {
    key: meta.key,
    audience: meta.audience,
    name: meta.name,
    description: meta.description,
    variables: meta.variables,
    customized: Boolean(override),
    updatedAt: override?.updated_at || null,
    subjectTemplate: override ? override.subject_template : meta.defaultSubject,
    eyebrow: override ? override.eyebrow : meta.defaultEyebrow,
    titleTemplate: override ? override.title_template : meta.defaultTitle,
    leadTemplate: override ? override.lead_template : meta.defaultLead,
    ctaLabel: override ? override.cta_label : meta.defaultCtaLabel,
    defaults: {
      subjectTemplate: meta.defaultSubject,
      eyebrow: meta.defaultEyebrow,
      titleTemplate: meta.defaultTitle,
      leadTemplate: meta.defaultLead,
      ctaLabel: meta.defaultCtaLabel,
    },
    previewSubject: preview?.subject || meta.defaultSubject,
    previewHtml: preview?.html || '',
  };
}

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  setNoCacheJsonHeaders(res);
  const admin = await requireAdmin(req, res);
  if (!admin) return;

  const db = database();

  try {
    if (req.method === 'GET') {
      const { data } = await db.from('email_templates').select('*');
      const byKey = new Map<string, EmailTemplateRow>();
      for (const row of (data || []) as EmailTemplateRow[]) {
        if (row?.key) byKey.set(row.key, row);
      }
      const items = emailTemplates.TEMPLATE_CATALOG.map(
        (m: (typeof emailTemplates.TEMPLATE_CATALOG)[number]) =>
          formatItem(m, byKey.get(m.key) || null)
      );
      sendJson(res, 200, { success: true, data: { templates: items } });
      return;
    }

    if (req.method === 'PATCH') {
      const body = (await readJsonBody(req)) as Record<string, unknown>;
      const key = String(body.key || '').trim();
      const meta = emailTemplates.CATALOG_MAP[key];
      if (!meta) {
        sendJson(res, 400, { success: false, error: 'Unknown email template key.' });
        return;
      }

      if (body.reset === true) {
        const { error: delErr } = await db.from('email_templates').delete().eq('key', key);
        if (delErr) throw delErr;
        emailTemplates.invalidateOverridesCache();
        await db.from('admin_audit_logs').insert({
          admin_user_id: admin.uid,
          action: 'email_template_reset',
          target_type: 'email_template',
          target_id: key,
          details: { admin_email: admin.email },
        });
        sendJson(res, 200, { success: true, data: { template: formatItem(meta, null) } });
        return;
      }

      const subjectTemplate = String(body.subjectTemplate || '').trim().slice(0, 200);
      const eyebrow = String(body.eyebrow || '').trim().slice(0, 120);
      const titleTemplate = String(body.titleTemplate || '').trim().slice(0, 300);
      const leadTemplate = String(body.leadTemplate || '').trim().slice(0, 2000);
      const ctaLabel = String(body.ctaLabel || '').trim().slice(0, 80);

      if (!subjectTemplate || !titleTemplate || !leadTemplate) {
        sendJson(res, 400, {
          success: false,
          error: 'Subject, headline, and message body are required.',
        });
        return;
      }

      const row = {
        key,
        subject_template: subjectTemplate,
        eyebrow,
        title_template: titleTemplate,
        lead_template: leadTemplate,
        cta_label: ctaLabel,
        updated_by: admin.uid,
        updated_at: new Date().toISOString(),
      };

      const { data: saved, error: upErr } = await db
        .from('email_templates')
        .upsert(row, { onConflict: 'key' })
        .select('*')
        .single();
      if (upErr) throw upErr;

      emailTemplates.invalidateOverridesCache();
      await db.from('admin_audit_logs').insert({
        admin_user_id: admin.uid,
        action: 'email_template_updated',
        target_type: 'email_template',
        target_id: key,
        details: { admin_email: admin.email, subject: subjectTemplate },
      });

      sendJson(res, 200, {
        success: true,
        data: { template: formatItem(meta, saved as EmailTemplateRow) },
      });
      return;
    }

    if (req.method === 'POST') {
      const body = (await readJsonBody(req)) as Record<string, unknown>;
      const key = String(body.key || '').trim();
      const meta = emailTemplates.CATALOG_MAP[key];
      if (!meta) {
        sendJson(res, 400, { success: false, error: 'Unknown email template key.' });
        return;
      }
      const { data: ov } = await db
        .from('email_templates')
        .select('*')
        .eq('key', key)
        .maybeSingle();
      const previewMail = emails.buildSamplePreview(key, (ov as EmailTemplateRow) || null);
      if (!previewMail) {
        sendJson(res, 400, { success: false, error: 'Unable to render preview.' });
        return;
      }
      const result = await core.sendEmail(admin.email, {
        subject: '[TEST] ' + previewMail.subject,
        html: previewMail.html,
        text: previewMail.text,
      });
      if (result?.skipped) {
        sendJson(res, 503, {
          success: false,
          error: 'RESEND_API_KEY is not configured on the server.',
        });
        return;
      }
      if (!result?.ok) {
        sendJson(res, 502, {
          success: false,
          error: result?.error || 'Resend rejected the email request.',
        });
        return;
      }
      sendJson(res, 200, {
        success: true,
        data: { sent: Boolean(result?.ok), recipient: admin.email },
      });
      return;
    }

    sendJson(res, 405, { success: false, error: 'Method Not Allowed' });
  } catch (err) {
    sendJson(res, 500, {
      success: false,
      error: err instanceof Error ? err.message : 'Email template operation failed.',
    });
  }
}
