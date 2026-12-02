import fs from 'fs';
import os from 'os';
import path from 'path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { AppsScriptClient } from '../../server/integrations/appsScriptClient';
import { syncServerEnv } from '../../server/config/env';

describe('Server Environment Loading & Placeholder Guards', () => {
  const originalEnv = { ...process.env };
  let tmpDir: string;

  beforeEach(() => {
    process.env = { ...originalEnv };
    const g = globalThis as unknown as Record<symbol, unknown>;
    delete g[Symbol.for('sportsalgo.managedEnvKeys')];
    delete g[Symbol.for('sportsalgo.externalEnvKeys')];
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sa-env-test-'));
  });

  afterEach(() => {
    process.env = originalEnv;
    const g = globalThis as unknown as Record<symbol, unknown>;
    delete g[Symbol.for('sportsalgo.managedEnvKeys')];
    delete g[Symbol.for('sportsalgo.externalEnvKeys')];
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('overwrites stale empty-string env vars and reloads .env.local edits while preserving real OS overrides', () => {
    process.env.APPS_SCRIPT_ADMIN_SECRET = '';
    process.env.EXTERNAL_CI_OVERRIDE = 'real_ci_value';

    fs.writeFileSync(
      path.join(tmpDir, '.env'),
      'WHATSAPP_NUMBER=919205898007\nBOOKINGS_SHEET_URL="https://script.google.com/macros/s/abc/exec"\n',
      'utf8'
    );
    fs.writeFileSync(
      path.join(tmpDir, '.env.local'),
      'APPS_SCRIPT_ADMIN_SECRET="first_secret_1234567890"\nEXTERNAL_CI_OVERRIDE="should_not_win"\n',
      'utf8'
    );

    syncServerEnv({ rootDir: tmpDir, mode: 'development', force: true });

    expect(process.env.APPS_SCRIPT_ADMIN_SECRET).toBe('first_secret_1234567890');
    expect(process.env.EXTERNAL_CI_OVERRIDE).toBe('real_ci_value');
    expect(process.env.WHATSAPP_NUMBER).toBe('919205898007');

    // Simulate editing .env.local while server process remains alive
    fs.writeFileSync(
      path.join(tmpDir, '.env.local'),
      'APPS_SCRIPT_ADMIN_SECRET="updated_secret_abcdef"\n',
      'utf8'
    );
    syncServerEnv({ rootDir: tmpDir, mode: 'development', force: true });

    expect(process.env.APPS_SCRIPT_ADMIN_SECRET).toBe('updated_secret_abcdef');
  });

  it('rejects template placeholder URLs and secrets in AppsScriptClient health reporting', () => {
    process.env.APPS_SCRIPT_ADMIN_URL = 'https://script.google.com/macros/s/YOUR_SCRIPT_ID/exec';
    process.env.APPS_SCRIPT_ADMIN_SECRET = 'GENERATE_A_STRONG_64_CHAR_RANDOM_HEX_SECRET';
    process.env.ENABLE_SHEETS_WRITES = 'true';

    const client = new AppsScriptClient();
    const health = client.getHealth();

    expect(health.appsScriptUrlConfigured).toBe(false);
    expect(health.appsScriptSecretConfigured).toBe(false);
    expect(health.appsScriptConfigured).toBe(false);
    expect(health.writeMode).toBe('disabled');
    expect(health.writesEnabled).toBe(false);
  });
});
