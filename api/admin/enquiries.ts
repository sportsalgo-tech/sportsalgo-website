import type { IncomingMessage, ServerResponse } from 'http';
import { requireAdmin } from '../../server/auth/firebaseAdmin.js';
import { AppsScriptClient } from '../../server/integrations/appsScriptClient.js';
import { updateEnquirySchema } from '../../server/validation/schemas.js';
import {
  handleApiError,
  readJsonBody,
  sendJson,
  setNoCacheJsonHeaders,
} from '../../server/http/apiHelpers.js';

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  setNoCacheJsonHeaders(res);

  const user = await requireAdmin(req, res);
  if (!user) return;

  const client = new AppsScriptClient();

  try {
    if (req.method === 'GET') {
      const enquiries = await client.getEnquiries();
      sendJson(res, 200, {
        success: true,
        data: enquiries,
        timestamp: new Date().toISOString(),
      });
      return;
    }

    if (req.method === 'PATCH') {
      const parsed = await readJsonBody(req);
      const validation = updateEnquirySchema.safeParse(parsed);

      if (!validation.success) {
        sendJson(res, 400, {
          success: false,
          code: 'VALIDATION_ERROR',
          error: validation.error.issues.map((i) => i.message).join(', '),
          timestamp: new Date().toISOString(),
        });
        return;
      }

      const { id, status, expectedStatus, internalNotes, operationId } = validation.data;
      const updated = await client.updateEnquiry(id, {
        status,
        expectedStatus,
        internalNotes,
        operationId,
      });

      sendJson(res, 200, {
        success: true,
        data: updated,
        timestamp: new Date().toISOString(),
      });
      return;
    }

    sendJson(res, 405, { success: false, error: 'Method Not Allowed' });
  } catch (err) {
    handleApiError(res, err);
  }
}
