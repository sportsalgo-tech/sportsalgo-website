import type { IncomingMessage, ServerResponse } from 'http';
import { requireAdmin } from '../../../server/auth/firebaseAdmin.js';
import { sendJson, setNoCacheJsonHeaders } from '../../../server/http/apiHelpers.js';

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  setNoCacheJsonHeaders(res);

  if (req.method !== 'GET') {
    sendJson(res, 405, { success: false, error: 'Method Not Allowed' });
    return;
  }

  const user = await requireAdmin(req, res);
  if (!user) return;

  sendJson(res, 200, {
    success: true,
    data: { user },
    timestamp: new Date().toISOString(),
  });
}
