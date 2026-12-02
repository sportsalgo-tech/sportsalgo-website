import type { IncomingMessage, ServerResponse } from 'http';
import { AppsScriptClient } from '../../server/integrations/appsScriptClient.js';
import { sendJson, setNoCacheJsonHeaders } from '../../server/http/apiHelpers.js';

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  setNoCacheJsonHeaders(res);

  if (req.method !== 'GET') {
    sendJson(res, 405, { success: false, error: 'Method Not Allowed' });
    return;
  }

  const client = new AppsScriptClient();
  sendJson(res, 200, {
    success: true,
    data: client.getHealth(),
    timestamp: new Date().toISOString(),
  });
}
