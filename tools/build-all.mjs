#!/usr/bin/env node
/**
 * SportsAlgo Unified Production Build Orchestrator
 *
 * Build order:
 *   1. Compile public website pages (source/*.dc.html -> site/*.dc.html, site/index.html, site/site-config.js)
 *   2. Typecheck & compile Admin PWA (src/ -> site/admin/, with emptyOutDir limited strictly to site/admin/)
 *   3. Verify both public website and Admin PWA output artifacts + check zero secret exposure
 */
import { execFileSync, spawnSync } from 'child_process';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

function findPython() {
  for (const cmd of ['python3', 'python']) {
    const res = spawnSync(cmd, ['-c', 'import sys; print(sys.version_info[0])'], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    if (res.status === 0 && String(res.stdout).trim() === '3') {
      return cmd;
    }
  }
  throw new Error(
    'Python 3 is required to run tools/build.py but was not found on PATH.'
  );
}

function runStep(label, command, args) {
  console.log(`\n▶ ${label}...`);
  execFileSync(command, args, {
    cwd: ROOT,
    stdio: 'inherit',
    shell: process.platform === 'win32' && command.endsWith('.cmd'),
  });
}

function verifyOutputs() {
  const requiredFiles = [
    'site/index.html',
    'site/Main.dc.html',
    'site/Services.dc.html',
    'site/Process.dc.html',
    'site/About.dc.html',
    'site/FAQ.dc.html',
    'site/Contact.dc.html',
    'site/Book.dc.html',
    'site/Account.dc.html',
    'site/Watch.dc.html',
    'site/Live.dc.html',
    'site/Admin.dc.html',
    'site/Connect.dc.html',
    'site/Login.dc.html',
    'site/site-config.js',
    'site/social-config.js',
    'site/reel.js',
    'site/account.js',
    'site/vendor/supabase.js',
    'site/reel/mnf-jan-1.mp4',
    'site/reel/mnf-jan-2.mp4',
    'site/reel/den-classic-jun-1.mp4',
    'site/reel/den-classic-jun-2.mp4',
    'site/favicon.ico',
    'site/favicon.svg',
    'site/apple-touch-icon.png',
    'site/support.js',
    'site/maps.js',
    'site/callback.html',
    'site/admin/index.html',
    'site/admin/manifest.webmanifest',
    'site/admin/sw.js',
    'site/admin/icons/icon-192.png',
    'site/admin/icons/icon-512.png',
  ];

  for (const rel of requiredFiles) {
    const full = path.join(ROOT, rel);
    if (!fs.existsSync(full)) {
      throw new Error(`Build verification failed: missing output file ${rel}`);
    }
  }

  // Secret isolation check on generated public config and compiled admin JS bundles
  const forbidden = [
    'FIREBASE_PRIVATE_KEY',
    'FIREBASE_CLIENT_EMAIL',
    'APPS_SCRIPT_ADMIN_SECRET',
    'ADMIN_ALLOWED_EMAIL',
    'ADMIN_ALLOWED_UID',
    'BEGIN PRIVATE KEY',
    'SUPABASE_SECRET_KEY',
    'SUPABASE_SERVICE_ROLE_KEY',
    'sb_secret_',
    'RAZORPAY_KEY_SECRET',
    'RAZORPAY_WEBHOOK_SECRET',
    'RESEND_API_KEY',
    'BUNNY_TOKEN_KEY',
    'VAPID_PRIVATE_KEY',
    'PUSH_DISPATCH_SECRET',
  ];

  const siteConfigText = fs.readFileSync(path.join(ROOT, 'site/site-config.js'), 'utf8');
  for (const token of forbidden) {
    if (siteConfigText.includes(token)) {
      throw new Error(`Security check failed: ${token} appeared in site/site-config.js`);
    }
  }

  const adminAssetsDir = path.join(ROOT, 'site/admin/assets');
  if (fs.existsSync(adminAssetsDir)) {
    for (const file of fs.readdirSync(adminAssetsDir)) {
      if (!file.endsWith('.js')) continue;
      const content = fs.readFileSync(path.join(adminAssetsDir, file), 'utf8');
      for (const token of forbidden) {
        if (content.includes(token)) {
          throw new Error(
            `Security check failed: ${token} leaked in site/admin/assets/${file}`
          );
        }
      }
    }
  }

  const privateValues = [];
  const sensitive =
    /^(SUPABASE_SECRET_KEY|SUPABASE_SERVICE_ROLE_KEY|BUNNY_TOKEN_KEY|RESEND_API_KEY|RAZORPAY_KEY_SECRET|RAZORPAY_WEBHOOK_SECRET|FIREBASE_PRIVATE_KEY|APPS_SCRIPT_ADMIN_SECRET|VAPID_PRIVATE_KEY|PUSH_DISPATCH_SECRET)$/;
  for (const name of ['.env', '.env.local']) {
    if (!fs.existsSync(name)) continue;
    for (const line of fs.readFileSync(name, 'utf8').split(/\r?\n/)) {
      const i = line.indexOf('=');
      if (i > 0 && sensitive.test(line.slice(0, i).trim()))
        privateValues.push(
          line
            .slice(i + 1)
            .trim()
            .replace(/^['"]|['"]$/g, '')
        );
    }
  }
  for (const [name, value] of Object.entries(process.env))
    if (sensitive.test(name)) privateValues.push(value);
  if (fs.existsSync('site/api'))
    throw new Error('Remove server sources from static output.');
  for (const name of fs.readdirSync('site', { recursive: true })) {
    if (!/\.(js|css|html|json|map|webmanifest|svg)$/i.test(name)) continue;
    const content = fs.readFileSync(path.join('site', name), 'utf8');
    if (
      /sb_secret_[A-Za-z0-9_-]{14,}|-----BEGIN (RSA )?PRIVATE KEY-----/.test(content) ||
      privateValues.some((v) => v.length > 8 && content.includes(v))
    )
      throw new Error('Private credentials detected in ' + name);
  }
  console.log(
    '\n✓ Verified public site/, Admin PWA site/admin/, and checked client assets for secrets.'
  );
}

const py = findPython();
runStep('Step 1/3: Building public SportsAlgo website (tools/build.py)', py, [
  'tools/build.py',
]);

const npxCmd = process.platform === 'win32' ? 'npx.cmd' : 'npx';
runStep('Step 2/3: Typechecking TypeScript sources', npxCmd, ['tsc', '--noEmit']);
runStep('Step 3/3: Building SportsAlgo Admin PWA into site/admin/', npxCmd, [
  'vite',
  'build',
]);

verifyOutputs();
