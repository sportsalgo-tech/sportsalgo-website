import fs from 'fs';
import path from 'path';
import { cert, getApps, initializeApp, type App } from 'firebase-admin/app';
import { getAuth, type DecodedIdToken } from 'firebase-admin/auth';
import type { IncomingMessage, ServerResponse } from 'http';
import type { AdminUser } from '../../src/types/index.js';
import { ensureServerEnvLoaded } from '../config/env.js';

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

const PLACEHOLDER_ALLOWLIST_EMAILS = new Set([
  'your-admin-email@gmail.com',
  'admin1@gmail.com',
  'admin2@gmail.com',
]);

/**
 * Parses server-side authorized administrator emails from `ADMIN_ALLOWED_EMAILS`
 * (or fallback `ADMIN_ALLOWED_EMAIL`). Case-insensitive; requires verified Google emails.
 */
export function getAllowedAdminEmails(): string[] {
  ensureServerEnvLoaded();
  const primary = cleanEnvValue(process.env.ADMIN_ALLOWED_EMAILS);
  const fallback = cleanEnvValue(process.env.ADMIN_ALLOWED_EMAIL);
  const combined = primary || fallback;

  if (!combined) {
    return [];
  }

  const normalized = combined
    .split(/[,\s;]+/)
    .map((entry) => entry.replace(/^["']|["']$/g, '').trim().toLowerCase())
    .filter(
      (email) =>
        email.length > 0 &&
        !PLACEHOLDER_ALLOWLIST_EMAILS.has(email) &&
        /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
    );

  return Array.from(new Set(normalized));
}

export function isAllowlistConfigured(): boolean {
  return getAllowedAdminEmails().length > 0;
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
 * Verifies whether a decoded Firebase ID token belongs to an email-verified administrator
 * on the server-side email allowlist (no pre-registered Firebase UID required).
 */
export function isAuthorizedAdministrator(
  decoded: Pick<DecodedIdToken, 'email' | 'email_verified'> & { uid?: string }
): boolean {
  const allowedEmails = getAllowedAdminEmails();
  if (allowedEmails.length === 0) {
    return false;
  }

  const tokenEmail = (decoded.email || '').trim().toLowerCase();
  if (!tokenEmail || decoded.email_verified !== true) {
    return false;
  }

  return allowedEmails.includes(tokenEmail);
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
      error: 'ADMIN_ALLOWED_EMAILS is not configured on the server.',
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
