import { createRequire } from 'node:module';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { z } from 'zod';
import { database, requireAdmin } from '../auth/admin.js';
import {
  handleApiError,
  readJsonBody,
  sendJson,
  setNoCacheJsonHeaders,
} from '../http/apiHelpers.js';

const require = createRequire(import.meta.url);
const pricingLib = require('../v4/_lib/pricing.js');

const priceField = z.number().int().min(100, 'Price must be at least ₹100').max(500000, 'Price cannot exceed ₹5,00,000');

const updatePricingSchema = z.object({
  coverageOff: priceField,
  coveragePeak: priceField,
  highlightsOff: priceField,
  highlightsPeak: priceField,
  completeOff: priceField,
  completePeak: priceField,
  partnerDiscountPct: z.number().int().min(0).max(90).default(10),
});

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  setNoCacheJsonHeaders(res);

  const admin = await requireAdmin(req, res);
  if (!admin) return;

  try {
    const db = database();

    if (req.method === 'GET') {
      const active = await pricingLib.getActivePricing(db, { forceRefresh: true });
      sendJson(res, 200, {
        success: true,
        data: active,
        timestamp: new Date().toISOString(),
      });
      return;
    }

    if (req.method === 'PATCH') {
      const parsed = await readJsonBody(req);
      const validation = updatePricingSchema.safeParse(parsed);
      if (!validation.success) {
        sendJson(res, 400, {
          success: false,
          code: 'VALIDATION_ERROR',
          error: validation.error.issues.map((i) => i.message).join(', '),
          timestamp: new Date().toISOString(),
        });
        return;
      }

      const previous = await pricingLib.getActivePricing(db, { forceRefresh: true });
      const v = validation.data;
      const now = new Date().toISOString();

      const { data: savedRow, error } = await db
        .from('pricing_settings')
        .upsert(
          {
            id: 'default',
            coverage_off: v.coverageOff,
            coverage_peak: v.coveragePeak,
            highlights_off: v.highlightsOff,
            highlights_peak: v.highlightsPeak,
            complete_off: v.completeOff,
            complete_peak: v.completePeak,
            partner_discount_pct: v.partnerDiscountPct,
            updated_by: admin.uid || null,
            updated_at: now,
          },
          { onConflict: 'id' }
        )
        .select('*')
        .single();

      if (error) throw error;

      pricingLib.invalidatePricingCache();

      // Best-effort audit trail
      try {
        await db.from('admin_audit_logs').insert({
          admin_user_id: admin.uid || null,
          admin_email: admin.email || null,
          action: 'update_pricing',
          entity_type: 'pricing_settings',
          entity_id: 'default',
          details: { previous, next: v },
        });
      } catch {
        // Do not fail pricing update if audit log insert is skipped
      }

      const updated = pricingLib.normalizePricingRow(savedRow);
      sendJson(res, 200, {
        success: true,
        data: updated,
        timestamp: now,
      });
      return;
    }

    sendJson(res, 405, { success: false, error: 'Method Not Allowed' });
  } catch (err) {
    handleApiError(res, err);
  }
}
