import type { IncomingMessage, ServerResponse } from 'node:http';
import { createRequire } from 'node:module';
import type { SupabaseClient } from '@supabase/supabase-js';
import { sendJson } from '../http/apiHelpers.js';

const core = createRequire(import.meta.url)('../v4/_lib/core.js');
export const database = (): SupabaseClient => core.db();

export async function requireAdmin(req: IncomingMessage, res: ServerResponse) {
  try {
    const { user, profile } = await core.requireAdmin(req);
    return { uid: user.id, email: user.email, displayName: profile.name || user.email };
  } catch (error) {
    const status = (error as { status?: number }).status;
    sendJson(res, status === 401 || status === 403 ? status : 503, {
      success: false,
      error:
        status === 403
          ? 'Administrator access required.'
          : status === 401
            ? 'Sign in again.'
            : 'Account service unavailable.',
    });
    return null;
  }
}
