import {createRequire} from 'node:module';
/// <reference types="vitest" />
import fs from 'fs';
import path from 'path';
import { defineConfig, loadEnv, Plugin } from 'vite';
import react from '@vitejs/plugin-react';

const PUBLIC_REWRITES: Record<string, string> = {
  '/': 'index.html',
  '/home': 'Main.dc.html',
  '/services': 'Services.dc.html',
  '/process': 'Process.dc.html',
  '/about': 'About.dc.html',
  '/faq': 'FAQ.dc.html',
  '/contact': 'Contact.dc.html',
  '/book': 'Book.dc.html',
  '/account': 'Account.dc.html',
  '/watch': 'Watch.dc.html',
  '/live': 'Live.dc.html',
  '/connect': 'Connect.dc.html',
  '/privacy': 'Privacy.dc.html',
  '/terms': 'Terms.dc.html',
  '/refund': 'Refund.dc.html',
  '/service-policy': 'ServicePolicy.dc.html',
  '/auth/callback':'callback.html',
  '/login': 'Login.dc.html',
  '/admin-v4': 'Admin.dc.html',
};

const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.mp4': 'video/mp4',
};

function serveStaticFile(filePath: string, res: import('http').ServerResponse): boolean {
  if (!fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) {
    return false;
  }
  const ext = path.extname(filePath).toLowerCase();
  res.setHeader('Content-Type', MIME_TYPES[ext] || 'application/octet-stream');
  fs.createReadStream(filePath).pipe(res);
  return true;
}

const MANAGED_KEYS_SYM = Symbol.for('sportsalgo.managedEnvKeys');
const EXTERNAL_KEYS_SYM = Symbol.for('sportsalgo.externalEnvKeys');

function getGlobalKeySet(sym: symbol, init?: () => Set<string>): Set<string> {
  const g = globalThis as unknown as Record<symbol, Set<string> | undefined>;
  if (!g[sym]) {
    g[sym] = init ? init() : new Set<string>();
  }
  return g[sym]!;
}

let lastEnvSignature = '';

function getEnvSignature(rootDir: string, mode: string): string {
  const candidates = ['.env', `.env.${mode}`, '.env.local', `.env.${mode}.local`];
  return candidates
    .map((name) => {
      const fullPath = path.join(rootDir, name);
      try {
        const st = fs.statSync(fullPath);
        return `${name}:${st.mtimeMs}:${st.size}`;
      } catch {
        return `${name}:missing`;
      }
    })
    .join('|');
}

function syncServerEnvFromFiles(mode: string, rootDir: string, force = false): void {
  const managedDevEnvKeys = getGlobalKeySet(MANAGED_KEYS_SYM);
  // Capture genuine non-empty OS/CI env vars ONCE per Node process (before .env* writes to process.env)
  const externalKeys = getGlobalKeySet(EXTERNAL_KEYS_SYM, () => {
    const pre = new Set<string>();
    for (const [k, v] of Object.entries(process.env)) {
      if (v !== undefined && v !== '' && !managedDevEnvKeys.has(k)) {
        pre.add(k);
      }
    }
    return pre;
  });

  const sig = getEnvSignature(rootDir, mode);
  if (!force && sig === lastEnvSignature) {
    return;
  }

  const env = loadEnv(mode, rootDir, '');

  for (const key of Array.from(managedDevEnvKeys)) {
    if (!(key in env)) {
      delete process.env[key];
      managedDevEnvKeys.delete(key);
    }
  }

  for (const [key, value] of Object.entries(env)) {
    if (!externalKeys.has(key)) {
      process.env[key] = value;
      managedDevEnvKeys.add(key);
    }
  }

  lastEnvSignature = sig;
}

function integratedDevPlugin(rootDir: string): Plugin {
  const siteRoot = path.resolve(rootDir, './site');

  return {
    name: 'sportsalgo-integrated-dev',
    configureServer(server) {
      const mode = server.config.mode || 'development';
      syncServerEnvFromFiles(mode, rootDir, true);

      const envFiles = ['.env', `.env.${mode}`, '.env.local', `.env.${mode}.local`].map((name) =>
        path.join(rootDir, name)
      );
      server.watcher.add(envFiles);
      const handleEnvFileUpdate = (changedPath: string) => {
        if (envFiles.some((f) => path.resolve(f) === path.resolve(changedPath))) {
          syncServerEnvFromFiles(mode, rootDir, true);
        }
      };
      server.watcher.on('change', handleEnvFileUpdate);
      server.watcher.on('add', handleEnvFileUpdate);
      server.watcher.on('unlink', handleEnvFileUpdate);

      server.middlewares.use(async (req, res, next) => {
        if (!req.url) return next();
        const pathname = req.url.split('?')[0];

        if(/^\/(admin\/)?(server|tests|supabase|tools|\.env)(\/|$)/i.test(pathname)){res.statusCode=404;res.end();return;}
        // 1. Handle Protected Admin API routes
        if (pathname.startsWith('/api/')) {
          syncServerEnvFromFiles(mode, rootDir);
          if(/^\/api\/(admin|bookings|contact|live|me|pay|pay-verify|razorpay-webhook|redeem|videos|pricing)$/.test(pathname)){
            const handler=createRequire(import.meta.url)(path.join(rootDir,'server/v4',pathname.slice(5)+'.js'));
            Object.assign(req,{query:Object.fromEntries(new URL(req.url,'http://localhost').searchParams)});
            return handler(req,res);
          }
          if (pathname === '/api/public') {
            const urlObj = new URL(req.url, 'http://localhost');
            const route = urlObj.searchParams.get('route');
            if (route && /^(live|contact|pricing)$/.test(route)) {
              const handler = createRequire(import.meta.url)(path.join(rootDir, 'server/v4', route + '.js'));
              Object.assign(req, { query: Object.fromEntries(urlObj.searchParams) });
              return handler(req, res);
            }
          }
          const routeMap: Record<string, string> = {
            '/api/admin/health': '/server/admin/health.ts',
            '/api/admin/auth/verify': '/server/admin/auth-verify.ts',
            '/api/admin/snapshot': '/server/admin/snapshot.ts',
            '/api/admin/dashboard': '/server/admin/dashboard.ts',
            '/api/admin/bookings': '/server/admin/bookings.ts',
            '/api/admin/events': '/server/admin/events.ts',
            '/api/admin/enquiries': '/server/admin/enquiries.ts',
            '/api/admin/videos': '/server/admin/videos.ts',
            '/api/admin/live': '/server/admin/live.ts',
            '/api/admin/push/public-key': '/server/admin/push.ts',
            '/api/admin/push/status': '/server/admin/push.ts',
            '/api/admin/push/subscribe': '/server/admin/push.ts',
            '/api/admin/push/test': '/server/admin/push.ts',
            '/api/admin/push/dispatch': '/server/admin/push.ts',
            '/api/admin/email-templates': '/server/admin/email-templates.ts',
            '/api/admin/pricing': '/server/admin/pricing.ts',
          };

          const target = routeMap[pathname];
          if (!target) {
            res.statusCode = 404;
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify({ success: false, error: 'API route not found' }));
            return;
          }

          try {
            const mod = await server.ssrLoadModule(target);
            await mod.default(req, res);
          } catch (err) {
            console.error('[Dev API Error]', err);
            res.statusCode = 500;
            res.setHeader('Content-Type', 'application/json');
            res.end(
              JSON.stringify({
                success: false,
                error: err instanceof Error ? err.message : 'Local API execution error',
              })
            );
          }
          return;
        }

        // 2. Redirect bare /admin to /admin/ so Vite base matching is consistent
        if (pathname === '/admin') {
          res.statusCode = 302;
          res.setHeader('Location', '/admin/');
          res.end();
          return;
        }

        // 2.5. Serve shared public scripts when Vite dev rewrites /... to /admin/...
        if (
          pathname === '/admin/site-config.js' ||
          pathname === '/admin/vendor/supabase.js' ||
          pathname === '/admin/account.js'
        ) {
          const rel = pathname.slice('/admin/'.length);
          if (serveStaticFile(path.join(siteRoot, rel), res)) {
            return;
          }
        }

        // 3. Let Vite handle everything under /admin/ (SPA, HMR, admin-public)
        if (pathname.startsWith('/admin/')) {
          return next();
        }

        // 4. Serve Public Website routes and static assets from site/
        const mappedPublic = PUBLIC_REWRITES[pathname];
        if (mappedPublic && serveStaticFile(path.join(siteRoot, mappedPublic), res)) {
          return;
        }

        const safeRel = path.normalize(pathname).replace(/^(\.\.(\/|\\|$))+/, '');
        const candidate = path.join(siteRoot, safeRel);
        if (candidate.startsWith(siteRoot) && serveStaticFile(candidate, res)) {
          return;
        }

        return next();
      });
    },
  };
}

export default defineConfig(({ mode }) => {
  const rootDir = path.resolve(__dirname);
  syncServerEnvFromFiles(mode, rootDir, true);

  return {
    base: '/admin/',
    publicDir: 'admin-public',
    plugins: [react(), integratedDevPlugin(rootDir)],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, './src'),
        '@server': path.resolve(__dirname, './server'),
      },
    },
    build: {
      outDir: 'site/admin',
      emptyOutDir: true,
    },
    server: {
      port: 3000,
    },
    test: {
      globals: true,
      environment: 'jsdom',
      setupFiles: ['./tests/setup.ts'],
      include: ['tests/**/*.{test,spec}.{ts,tsx}'],
    },
  };
});
