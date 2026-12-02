import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import {
  getAllowedAdminEmails,
  isAllowlistConfigured,
  isAuthorizedAdministrator,
  isFirebaseAdminConfigured,
  resolveServiceAccountCredentials,
  verifyBearerToken,
} from '../../server/auth/firebaseAdmin';

describe('Administrator Email Allowlist Authentication Verification', () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    process.env.ADMIN_ALLOWED_EMAILS =
      'Sehgal.piyush.91@gmail.com,sanidhya494@gmail.com,bhomeruturaj@gmail.com';
    delete process.env.ADMIN_ALLOWED_EMAIL;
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

  it('authorizes all configured verified Gmail accounts regardless of casing or dynamic Firebase UID', () => {
    expect(isAllowlistConfigured()).toBe(true);
    expect(getAllowedAdminEmails()).toEqual([
      'sehgal.piyush.91@gmail.com',
      'sanidhya494@gmail.com',
      'bhomeruturaj@gmail.com',
    ]);

    expect(
      isAuthorizedAdministrator({
        uid: 'auto_generated_uid_piyush_first_signin',
        email: 'sehgal.piyush.91@gmail.com',
        email_verified: true,
      })
    ).toBe(true);

    expect(
      isAuthorizedAdministrator({
        uid: 'auto_generated_uid_sanidhya_first_signin',
        email: 'SANIDHYA494@GMAIL.COM',
        email_verified: true,
      })
    ).toBe(true);

    expect(
      isAuthorizedAdministrator({
        uid: 'auto_generated_uid_ruturaj_first_signin',
        email: 'Bhomeruturaj@gmail.com',
        email_verified: true,
      })
    ).toBe(true);
  });

  it('ignores legacy ADMIN_ALLOWED_UID restrictions when allowlist emails match', () => {
    process.env.ADMIN_ALLOWED_UID = 'stale_legacy_uid_that_should_not_block';
    expect(
      isAuthorizedAdministrator({
        uid: 'brand_new_uid_for_piyush',
        email: 'Sehgal.piyush.91@gmail.com',
        email_verified: true,
      })
    ).toBe(true);
  });

  it('supports single-variable ADMIN_ALLOWED_EMAIL fallback cleanly', () => {
    delete process.env.ADMIN_ALLOWED_EMAILS;
    process.env.ADMIN_ALLOWED_EMAIL = 'Sehgal.piyush.91@gmail.com, sanidhya494@gmail.com';
    expect(
      isAuthorizedAdministrator({
        uid: 'uid_1',
        email: 'sanidhya494@gmail.com',
        email_verified: true,
      })
    ).toBe(true);
  });

  it('rejects unverified email even if address is on allowlist', () => {
    expect(
      isAuthorizedAdministrator({
        uid: 'uid_123',
        email: 'sanidhya494@gmail.com',
        email_verified: false,
      })
    ).toBe(false);
  });

  it('rejects unauthorized Google accounts cleanly even with email_verified=true', () => {
    expect(
      isAuthorizedAdministrator({
        uid: 'uid_999',
        email: 'random.user@gmail.com',
        email_verified: true,
      })
    ).toBe(false);

    expect(
      isAuthorizedAdministrator({
        uid: 'uid_other',
        email: 'someone.else@gmail.com',
        email_verified: true,
      })
    ).toBe(false);
  });

  it('fails closed with 503 when Firebase Admin credentials or allowlist are missing', async () => {
    const missingCredsRes = await verifyBearerToken('Bearer some_token');
    expect(missingCredsRes.ok).toBe(false);
    expect(missingCredsRes.statusCode).toBe(503);
    expect(missingCredsRes.code).toBe('AUTH_NOT_CONFIGURED');

    process.env.FIREBASE_PROJECT_ID = 'real-project-123';
    process.env.FIREBASE_CLIENT_EMAIL = 'admin@real-project-123.iam.gserviceaccount.com';
    process.env.FIREBASE_PRIVATE_KEY = '-----BEGIN PRIVATE KEY-----\\nabc\\n-----END PRIVATE KEY-----';
    delete process.env.ADMIN_ALLOWED_EMAILS;

    const missingAllowlistRes = await verifyBearerToken('Bearer some_token');
    expect(missingAllowlistRes.ok).toBe(false);
    expect(missingAllowlistRes.statusCode).toBe(503);
    expect(missingAllowlistRes.code).toBe('ADMIN_ALLOWLIST_NOT_CONFIGURED');
  });

  it('rejects missing bearer header with 401 when credentials and allowlist are present', async () => {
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
