import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const DEFAULT_ROOT_DIR = (() => {
  try {
    if (typeof import.meta !== 'undefined' && import.meta.url) {
      return path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
    }
  } catch {
    // Fallback for CJS-bundled environments
  }
  return process.cwd();
})();

// Store key tracking on globalThis so Vite server.restart() re-evaluations preserve ownership across hot restarts
const MANAGED_KEYS_SYM = Symbol.for('sportsalgo.managedEnvKeys');
const EXTERNAL_KEYS_SYM = Symbol.for('sportsalgo.externalEnvKeys');

function getGlobalKeySet(sym: symbol, init?: () => Set<string>): Set<string> {
  const g = globalThis as unknown as Record<symbol, Set<string> | undefined>;
  if (!g[sym]) {
    g[sym] = init ? init() : new Set<string>();
  }
  return g[sym]!;
}

let lastSignature = '';

function parseDotEnvContent(raw: string): Record<string, string> {
  const result: Record<string, string> = {};
  const cleaned = raw.charCodeAt(0) === 0xfeff ? raw.slice(1) : raw;

  for (const rawLine of cleaned.split(/\r?\n/)) {
    const trimmed = rawLine.trim();
    if (!trimmed || trimmed.startsWith('#')) {
      continue;
    }

    const eqIdx = rawLine.indexOf('=');
    if (eqIdx <= 0) {
      continue;
    }

    let key = rawLine.slice(0, eqIdx).trim();
    if (key.startsWith('export ')) {
      key = key.slice(7).trim();
    }
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(key)) {
      continue;
    }

    let val = rawLine.slice(eqIdx + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"') && val.length >= 2) ||
      (val.startsWith("'") && val.endsWith("'") && val.length >= 2)
    ) {
      const quote = val[0];
      val = val.slice(1, -1);
      if (quote === '"') {
        val = val.replace(/\\r/g, '\r').replace(/\\t/g, '\t');
      }
    } else {
      const commentIdx = val.indexOf(' #');
      if (commentIdx !== -1) {
        val = val.slice(0, commentIdx).trim();
      }
    }

    result[key] = val;
  }

  return result;
}

export function getEnvFilePaths(rootDir = DEFAULT_ROOT_DIR, mode?: string): string[] {
  const activeMode = mode || process.env.NODE_ENV || 'development';
  const candidates = ['.env', `.env.${activeMode}`, '.env.local', `.env.${activeMode}.local`];
  return candidates.map((name) => path.join(rootDir, name));
}

function getEnvFilesSignature(paths: string[]): string {
  return paths
    .map((p) => {
      try {
        const st = fs.statSync(p);
        return `${p}:${st.mtimeMs}:${st.size}`;
      } catch {
        return `${p}:missing`;
      }
    })
    .join('|');
}

/**
 * Loads server-side environment variables from repo root `.env*` files into `process.env`
 * while preserving non-empty OS/Vercel environment overrides and avoiding the empty-string
 * lock bug (`process.env[k] === ""`) across reloads or `.env.local` edits.
 */
export function syncServerEnv(options?: {
  rootDir?: string;
  mode?: string;
  force?: boolean;
}): Record<string, string> {
  const managedEnvKeys = getGlobalKeySet(MANAGED_KEYS_SYM);
  const externalKeys = getGlobalKeySet(EXTERNAL_KEYS_SYM, () => {
    const pre = new Set<string>();
    for (const [k, v] of Object.entries(process.env)) {
      if (v !== undefined && v !== '' && !managedEnvKeys.has(k)) {
        pre.add(k);
      }
    }
    return pre;
  });

  const rootDir = path.resolve(options?.rootDir || DEFAULT_ROOT_DIR);
  const paths = getEnvFilePaths(rootDir, options?.mode);
  const sig = getEnvFilesSignature(paths);

  if (!options?.force && sig === lastSignature) {
    return {};
  }

  const merged: Record<string, string> = {};
  for (const filePath of paths) {
    if (!fs.existsSync(filePath)) {
      continue;
    }
    const content = fs.readFileSync(filePath, 'utf8');
    Object.assign(merged, parseDotEnvContent(content));
  }

  // Remove stale values that were previously loaded from .env* but deleted from files
  for (const key of Array.from(managedEnvKeys)) {
    if (!(key in merged)) {
      delete process.env[key];
      managedEnvKeys.delete(key);
    }
  }

  for (const [key, value] of Object.entries(merged)) {
    if (!externalKeys.has(key)) {
      process.env[key] = value;
      managedEnvKeys.add(key);
    }
  }

  lastSignature = sig;
  return merged;
}

/**
 * Ensures `.env*` changes on disk are reflected in `process.env` during local Node/Vite runs,
 * while skipping automatic disk reads inside Vitest/test isolation or production serverless builds.
 */
export function ensureServerEnvLoaded(): void {
  if (
    process.env.VITEST === 'true' ||
    process.env.NODE_ENV === 'test' ||
    process.env.VERCEL === '1'
  ) {
    return;
  }
  syncServerEnv();
}
