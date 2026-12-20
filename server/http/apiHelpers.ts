import type { IncomingMessage, ServerResponse } from 'http';
import { OperationError } from '../integrations/operations.js';

const MAX_BODY_BYTES = 65536;

export function setNoCacheJsonHeaders(res: ServerResponse): void {
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
}

export function sendJson(res: ServerResponse, statusCode: number, body: unknown): void {
  res.statusCode = statusCode;
  res.end(JSON.stringify(body));
}

export function readJsonBody(req: IncomingMessage): Promise<unknown> {
  const bodyValue=(req as IncomingMessage & {body?:unknown}).body;
  if(bodyValue!==undefined && typeof bodyValue==='object' && !Buffer.isBuffer(bodyValue)) return Promise.resolve(bodyValue);
  return new Promise((resolve, reject) => {
    let size = 0;
    let body = '';
    req.on('data', (chunk: Buffer | string) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        reject(new OperationError('Request body exceeds allowed size.', 413, 'PAYLOAD_TOO_LARGE'));
        req.destroy();
        return;
      }
      body += chunk.toString();
    });
    req.on('end', () => {
      try {
        resolve(JSON.parse(body || '{}'));
      } catch {
        reject(new OperationError('Invalid JSON request body.', 400, 'INVALID_JSON'));
      }
    });
    req.on('error', reject);
  });
}

export function handleApiError(res: ServerResponse, err: unknown): void {
  if (err instanceof OperationError) {
    sendJson(res, err.statusCode, {
      success: false,
      code: err.code,
      error: err.message,
      timestamp: new Date().toISOString(),
    });
    return;
  }

  sendJson(res, 500, {
    success: false,
    code: 'INTERNAL_ERROR',
    error: 'Database request failed',
    timestamp: new Date().toISOString(),
  });
}
