import { requireAdmin } from '../../server/auth/admin.js';
import type { IncomingMessage, ServerResponse } from 'http';
import { Operations } from '../../server/integrations/operations.js';
import { sendJson, setNoCacheJsonHeaders } from '../../server/http/apiHelpers.js';

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  setNoCacheJsonHeaders(res);

  if (req.method !== 'GET') {
    sendJson(res, 405, { success: false, error: 'Method Not Allowed' });
    return;
  }

  if(!await requireAdmin(req,res)) return;
  const client = new Operations();
  sendJson(res, 200, {
    success: true,
    data: client.getHealth(),
    timestamp: new Date().toISOString(),
  });
}
