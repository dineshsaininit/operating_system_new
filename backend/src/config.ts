import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// Load server/.env if present (Node >= 20.12 has a built-in loader; no dotenv dependency needed).
const envFile = path.join(ROOT, '.env');
if (existsSync(envFile)) process.loadEnvFile(envFile);

const env = process.env;
const bool = (v: string | undefined, d: boolean) => (v === undefined || v === '' ? d : /^(1|true|yes|on)$/i.test(v));

export const config = {
  port: Number(env.PORT || 8000),
  dataDir: path.resolve(ROOT, env.DATA_DIR || 'data'),
  /** Comma-separated list of browser origins allowed to call the API with credentials. */
  corsOrigins: (env.CORS_ORIGINS || 'http://localhost:5173,http://127.0.0.1:5173').split(',').map((s) => s.trim()).filter(Boolean),
  /**
   * Demo mode: the seeded synthetic accounts sign in with the shared demo password (DEMO_PASSWORD, or one
   * generated into the data dir), and POST /demo/reset exists. Off unless DEMO_MODE is set. Synthetic data only.
   */
  demoMode: bool(env.DEMO_MODE, false),
  /** Shared password for the demo accounts (demo mode only). Read once at start: a change needs a restart. */
  demoPassword: env.DEMO_PASSWORD || '',
  sessionTtlHours: Number(env.SESSION_TTL_HOURS || 12),
  /**
   * Session cookie `Secure` flag. `true` / `false` force it. Unset or `auto`: in demo mode it follows the request
   * (Secure over https, plain over http so phones on the office Wi-Fi can sign in); outside demo mode always Secure.
   */
  cookieSecure: (!env.COOKIE_SECURE || /^auto$/i.test(env.COOKIE_SECURE) ? 'auto' : bool(env.COOKIE_SECURE, true)) as boolean | 'auto',
  /** Failed sign-in limits: per username and per client address, inside a rolling window, then a temporary lockout. */
  signIn: {
    maxFailuresPerUser: Number(env.SIGNIN_MAX_FAILURES || 5),
    maxFailuresPerClient: Number(env.SIGNIN_MAX_FAILURES_PER_CLIENT || 20),
    windowSeconds: Number(env.SIGNIN_WINDOW_SECONDS || 15 * 60),
    lockSeconds: Number(env.SIGNIN_LOCK_SECONDS || 15 * 60),
  },
  /** Express 'trust proxy'. Behind a host's load balancer (e.g. Render) set TRUST_PROXY=1 so req.ip is the real client. */
  trustProxy: env.TRUST_PROXY ? (/^\d+$/.test(env.TRUST_PROXY) ? Number(env.TRUST_PROXY) : env.TRUST_PROXY) : 'loopback',
  ai: {
    /** External model providers are off unless explicitly allowed (BOSS v2 A02, AI section exceptions). */
    externalProviders: bool(env.AI_EXTERNAL_PROVIDERS, false),
    groqKey: env.GROQ_API_KEY || '',
    geminiKey: env.GOOGLE_API_KEY || '',
    mistralKey: env.MISTRAL_API_KEY || '',
    groqModel: env.GROQ_MODEL || 'openai/gpt-oss-120b',
    geminiModel: env.GEMINI_MODEL || 'gemini-flash-latest',
    mistralModel: env.MISTRAL_MODEL || 'mistral-small-latest',
    timeoutMs: Number(env.AI_TIMEOUT_MS || 25_000),
  },
};

export type Config = typeof config;
