import fs from 'fs';
import path from 'path';
import { cert, getApps, initializeApp, App } from 'firebase-admin/app';
import { getAuth, DecodedIdToken } from 'firebase-admin/auth';
import type { IncomingMessage, ServerResponse } from 'http';
import { AdminUser } from '@/types';
import { ensureServerEnvLoaded } from '../config/env';

let adminApp: App | null = null;

export interface ServiceAccountCredentials {
  projectId: string;
  clientEmail: string;
  privateKey: string;
}

function cleanEnvValue(value?: string): string {
  if (!value) return '';
  return value.trim().replace(/^["']|["']$/g, '');
}

function isValidCredentials(creds: Partial<ServiceAccountCredentials>): creds is ServiceAccountCredentials {
  const projectId = creds.projectId?.trim() || '';
  const clientEmail = creds.clientEmail?.trim() || '';
  const privateKey = creds.privateKey?.trim() || '';

  if (!projectId || !clientEmail || !privateKey) return false;
  if (
    projectId === 'your-project-id' ||
    projectId === 'sportsalgo-admin' ||
    privateKey.includes('YOUR_FIREBASE_ADMIN_PRIVATE_KEY') ||
    privateKey.includes('YOUR_FIREBASE_PRIVATE_KEY_HERE')
  ) {
    return false;
  }

  return true;
}

function parseServiceAccountJson(rawJson: string): ServiceAccountCredentials | null {
  try {
    const parsed = JSON.parse(rawJson) as {
      project_id?: string;
      projectId?: string;
      client_email?: string;
      clientEmail?: string;
      private_key?: string;
      privateKey?: string;
    };

    const creds: Partial<ServiceAccountCredentials> = {
      projectId: parsed.project_id ?? parsed.projectId,
      clientEmail: parsed.client_email ?? parsed.clientEmail,
      privateKey: (parsed.private_key ?? parsed.privateKey ?? '').replace(/\\n/g, '\n'),
    };

    return isValidCredentials(creds) ? creds : null;
  } catch {
    return null;
  }
}

export function resolveServiceAccountCredentials(): ServiceAccountCredentials | null {
  ensureServerEnvLoaded();
  const projectId = cleanEnvValue(process.env.FIREBASE_PROJECT_ID);
  const clientEmail = cleanEnvValue(process.env.FIREBASE_CLIENT_EMAIL);
  const privateKey = cleanEnvValue(process.env.FIREBASE_PRIVATE_KEY).replace(/\\n/g, '\n');

  if (isValidCredentials({ projectId, clientEmail, privateKey })) {
    return { projectId, clientEmail, privateKey };
  }

  const rawJson = process.env.FIREBASE_SERVICE_ACCOUNT_JSON?.trim();
  if (rawJson) {
    const fromJson = parseServiceAccountJson(rawJson);
    if (fromJson) return fromJson;
  }

  const jsonPath = cleanEnvValue(
    process.env.FIREBASE_SERVICE_ACCOUNT_PATH || process.env.GOOGLE_APPLICATION_CREDENTIALS
  );
  if (jsonPath) {
    try {
      const resolvedPath = path.isAbsolute(jsonPath)
        ? jsonPath
        : path.resolve(process.cwd(), jsonPath);
      if (fs.existsSync(resolvedPath)) {
        const fileContent = fs.readFileSync(resolvedPath, 'utf8');
        const fromFile = parseServiceAccountJson(fileContent);
        if (fromFile) return fromFile;
      }
    } catch {
      return null;
    }
  }

  return null;
}

export function isFirebaseAdminConfigured(): boolean {
  return resolveServiceAccountCredentials() !== null;
}

export function isAllowlistConfigured(): boolean {
  ensureServerEnvLoaded();
  const allowedEmail = cleanEnvValue(process.env.ADMIN_ALLOWED_EMAIL);
  const allowedUid = cleanEnvValue(process.env.ADMIN_ALLOWED_UID);
  if (allowedEmail && allowedEmail !== 'your-admin-email@gmail.com') return true;
  if (allowedUid) return true;
  return false;
}

function getFirebaseAdminApp(): App {
  if (adminApp) return adminApp;
  const existing = getApps();
  if (existing.length > 0) {
    adminApp = existing[0];
    return adminApp;
  }

  const creds = resolveServiceAccountCredentials();
  if (!creds) {
    throw new Error('Firebase Admin SDK credentials are not configured on the server.');
  }

  adminApp = initializeApp({
    credential: cert({
      projectId: creds.projectId,
      clientEmail: creds.clientEmail,
      privateKey: creds.privateKey,
    }),
  });

  return adminApp;
}

/**
 * Verifies whether a decoded Firebase token belongs to the configured single administrator.
 */
export function isAuthorizedAdministrator(decoded: Pick<DecodedIdToken, 'uid' | 'email' | 'email_verified'>): boolean {
  const allowedEmailRaw = cleanEnvValue(process.env.ADMIN_ALLOWED_EMAIL);
  const allowedUid = cleanEnvValue(process.env.ADMIN_ALLOWED_UID);

  if (!allowedEmailRaw && !allowedUid) {
    return false;
  }

  if (allowedUid && decoded.uid !== allowedUid) {
    return false;
  }

  if (allowedEmailRaw && allowedEmailRaw !== 'your-admin-email@gmail.com') {
    const allowedEmails = allowedEmailRaw
      .split(',')
      .map((e) => e.trim().toLowerCase())
      .filter(Boolean);
    const tokenEmail = (decoded.email || '').trim().toLowerCase();

    if (!tokenEmail || !decoded.email_verified || !allowedEmails.includes(tokenEmail)) {
      return false;
    }
  }

  return true;
}

export interface AuthVerificationResult {
  ok: boolean;
  statusCode: number;
  error?: string;
  code?: string;
  user?: AdminUser;
}

export async function verifyBearerToken(authHeader?: string): Promise<AuthVerificationResult> {
  if (!isFirebaseAdminConfigured()) {
    return {
      ok: false,
      statusCode: 503,
      code: 'AUTH_NOT_CONFIGURED',
      error: 'Firebase Admin SDK credentials are not configured on the server.',
    };
  }

  if (!isAllowlistConfigured()) {
    return {
      ok: false,
      statusCode: 503,
      code: 'ADMIN_ALLOWLIST_NOT_CONFIGURED',
      error: 'ADMIN_ALLOWED_EMAIL or ADMIN_ALLOWED_UID is not configured on the server.',
    };
  }

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return {
      ok: false,
      statusCode: 401,
      code: 'MISSING_TOKEN',
      error: 'Authentication token is required.',
    };
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    return {
      ok: false,
      statusCode: 401,
      code: 'EMPTY_TOKEN',
      error: 'Authentication token is empty.',
    };
  }

  try {
    const app = getFirebaseAdminApp();
    // checkRevoked = true rejects revoked or invalidated sessions immediately
    const decoded = await getAuth(app).verifyIdToken(token, true);

    if (!isAuthorizedAdministrator(decoded)) {
      return {
        ok: false,
        statusCode: 403,
        code: 'FORBIDDEN_ADMIN',
        error: 'This Google account is not authorized to access SportsAlgo Admin.',
      };
    }

    return {
      ok: true,
      statusCode: 200,
      user: {
        uid: decoded.uid,
        email: decoded.email || '',
        displayName: decoded.name || decoded.email?.split('@')[0] || 'Administrator',
        photoURL: decoded.picture,
      },
    };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Invalid or expired authentication token.';
    const isRevoked = message.toLowerCase().includes('revoked') || message.toLowerCase().includes('expired');
    return {
      ok: false,
      statusCode: 401,
      code: isRevoked ? 'SESSION_EXPIRED' : 'INVALID_TOKEN',
      error: 'Your session is invalid or has expired. Please sign in again.',
    };
  }
}

export async function requireAdmin(
  req: IncomingMessage,
  res: ServerResponse
): Promise<AdminUser | null> {
  const header = req.headers.authorization;
  const authHeader = Array.isArray(header) ? header[0] : header;
  const result = await verifyBearerToken(authHeader);

  if (!result.ok || !result.user) {
    res.statusCode = result.statusCode;
    res.end(
      JSON.stringify({
        success: false,
        code: result.code,
        error: result.error,
        timestamp: new Date().toISOString(),
      })
    );
    return null;
  }

  return result.user;
}
