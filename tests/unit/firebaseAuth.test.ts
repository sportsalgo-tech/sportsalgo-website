import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import {
  isAuthorizedAdministrator,
  isFirebaseAdminConfigured,
  resolveServiceAccountCredentials,
  verifyBearerToken,
} from '../../server/auth/firebaseAdmin';

describe('Single Administrator Authentication Verification', () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    process.env.ADMIN_ALLOWED_EMAIL = 'founder@sportsalgo.in';
    delete process.env.ADMIN_ALLOWED_UID;
    delete process.env.FIREBASE_PROJECT_ID;
    delete process.env.FIREBASE_CLIENT_EMAIL;
    delete process.env.FIREBASE_PRIVATE_KEY;
    delete process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
    delete process.env.FIREBASE_SERVICE_ACCOUNT_PATH;
    delete process.env.GOOGLE_APPLICATION_CREDENTIALS;
  });

  afterEach(() => {
    process.env = { ...originalEnv };
  });

  it('authorizes verified email matching ADMIN_ALLOWED_EMAIL (case-insensitive)', () => {
    expect(
      isAuthorizedAdministrator({
        uid: 'uid_123',
        email: 'Founder@SportsAlgo.in',
        email_verified: true,
      })
    ).toBe(true);
  });

  it('rejects unverified email even if address matches', () => {
    expect(
      isAuthorizedAdministrator({
        uid: 'uid_123',
        email: 'founder@sportsalgo.in',
        email_verified: false,
      })
    ).toBe(false);
  });

  it('rejects other Google accounts not in allowlist', () => {
    expect(
      isAuthorizedAdministrator({
        uid: 'uid_999',
        email: 'random.user@gmail.com',
        email_verified: true,
      })
    ).toBe(false);
  });

  it('enforces ADMIN_ALLOWED_UID when configured', () => {
    process.env.ADMIN_ALLOWED_UID = 'strict_admin_uid';
    expect(
      isAuthorizedAdministrator({
        uid: 'wrong_uid',
        email: 'founder@sportsalgo.in',
        email_verified: true,
      })
    ).toBe(false);
    expect(
      isAuthorizedAdministrator({
        uid: 'strict_admin_uid',
        email: 'founder@sportsalgo.in',
        email_verified: true,
      })
    ).toBe(true);
  });

  it('fails closed with 503 when Firebase Admin credentials are missing', async () => {
    const res = await verifyBearerToken('Bearer some_token');
    expect(res.ok).toBe(false);
    expect(res.statusCode).toBe(503);
    expect(res.code).toBe('AUTH_NOT_CONFIGURED');
  });

  it('rejects missing bearer header with 401 when credentials are present', async () => {
    process.env.FIREBASE_PROJECT_ID = 'real-project-123';
    process.env.FIREBASE_CLIENT_EMAIL = 'admin@real-project-123.iam.gserviceaccount.com';
    process.env.FIREBASE_PRIVATE_KEY = '-----BEGIN PRIVATE KEY-----\\nabc\\n-----END PRIVATE KEY-----';

    const res = await verifyBearerToken(undefined);
    expect(res.ok).toBe(false);
    expect(res.statusCode).toBe(401);
  });

  it('resolves credentials from FIREBASE_SERVICE_ACCOUNT_JSON when individual vars are omitted', () => {
    process.env.FIREBASE_SERVICE_ACCOUNT_JSON = JSON.stringify({
      project_id: 'sportsalgo-pwa',
      client_email: 'firebase-adminsdk-fbsvc@sportsalgo-pwa.iam.gserviceaccount.com',
      private_key: '-----BEGIN PRIVATE KEY-----\\nabc\\n-----END PRIVATE KEY-----',
    });

    expect(isFirebaseAdminConfigured()).toBe(true);
    expect(resolveServiceAccountCredentials()).toEqual({
      projectId: 'sportsalgo-pwa',
      clientEmail: 'firebase-adminsdk-fbsvc@sportsalgo-pwa.iam.gserviceaccount.com',
      privateKey: '-----BEGIN PRIVATE KEY-----\nabc\n-----END PRIVATE KEY-----',
    });
  });
});
