import type { IncomingMessage, ServerResponse } from 'http';
import { requireAdmin } from '../../server/auth/firebaseAdmin.js';
import { AppsScriptClient } from '../../server/integrations/appsScriptClient.js';
import { buildAdminSnapshot } from '../../server/services/operationsService.js';
import { handleApiError, sendJson, setNoCacheJsonHeaders } from '../../server/http/apiHelpers.js';

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  setNoCacheJsonHeaders(res);

  if (req.method !== 'GET') {
    sendJson(res, 405, { success: false, error: 'Method Not Allowed' });
    return;
  }

  const user = await requireAdmin(req, res);
  if (!user) return;

  try {
    const client = new AppsScriptClient();
    const snapshot = await buildAdminSnapshot(client);
    sendJson(res, 200, {
      success: true,
      data: snapshot.metrics,
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    handleApiError(res, err);
  }
}
