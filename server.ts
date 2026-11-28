import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { GoogleGenAI } from '@google/genai';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

// Ephemeral HMAC key fallback when SUBSCRIPTION_SIGNING_SECRET is unset
const SIGNING_SECRET =
  process.env.SUBSCRIPTION_SIGNING_SECRET || crypto.randomBytes(32).toString('hex');

type PlanId = 'free' | 'pro_monthly' | 'pro_annual';

interface ServerEntitlementRecord {
  accountId: string;
  planId: PlanId;
  expiresAtIso: string;
  receiptId: string;
  updatedAtIso: string;
}

// Authoritative server-side entitlement ledger (sandbox verification store)
const serverEntitlements = new Map<string, ServerEntitlementRecord>();

const ACCOUNT_ID_RE = /^[a-zA-Z0-9_-]{3,128}$/;

function isValidAccountId(val: unknown): val is string {
  return typeof val === 'string' && ACCOUNT_ID_RE.test(val);
}

function signEntitlement(payload: { accountId: string; planId: PlanId; expiresAtIso: string }): string {
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', SIGNING_SECRET).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

function verifyEntitlementToken(
  token: string,
  expectedAccountId: string
): { accountId: string; planId: PlanId; expiresAtIso: string } | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', SIGNING_SECRET).update(encoded).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as {
      accountId?: string;
      planId?: PlanId;
      expiresAtIso?: string;
    };
    if (
      parsed.accountId !== expectedAccountId ||
      (parsed.planId !== 'pro_monthly' && parsed.planId !== 'pro_annual') ||
      typeof parsed.expiresAtIso !== 'string'
    ) {
      return null;
    }
    return {
      accountId: parsed.accountId,
      planId: parsed.planId,
      expiresAtIso: parsed.expiresAtIso,
    };
  } catch {
    return null;
  }
}

function buildStatusResponse(accountId: string, tokenFromHeader?: string) {
  const now = Date.now();
  const record = serverEntitlements.get(accountId);

  if (record) {
    const expiryMs = Date.parse(record.expiresAtIso);
    const active = Number.isFinite(expiryMs) && expiryMs > now && record.planId !== 'free';
    return {
      active,
      planId: active ? record.planId : ('free' as PlanId),
      expiresAtIso: record.expiresAtIso,
      verifiedByServer: true,
      verificationSource: 'server_sandbox' as const,
      entitlementToken: active
        ? signEntitlement({
            accountId,
            planId: record.planId,
            expiresAtIso: record.expiresAtIso,
          })
        : undefined,
    };
  }

  if (tokenFromHeader) {
    const verified = verifyEntitlementToken(tokenFromHeader, accountId);
    if (verified) {
      const expiryMs = Date.parse(verified.expiresAtIso);
      const active = Number.isFinite(expiryMs) && expiryMs > now;
      return {
        active,
        planId: active ? verified.planId : ('free' as PlanId),
        expiresAtIso: verified.expiresAtIso,
        verifiedByServer: true,
        verificationSource: 'server_sandbox' as const,
        entitlementToken: active ? tokenFromHeader : undefined,
      };
    }
  }

  return {
    active: false,
    planId: 'free' as PlanId,
    expiresAtIso: null,
    verifiedByServer: true,
    verificationSource: 'none' as const,
  };
}

function createGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

const COACH_SYSTEM_INSTRUCTION = `You are FitTrack AI Coach for the FitTrack AI app ("Train Smart. Live Strong.").
Follow these rules strictly on every response:
1. Grounding & Honesty: NEVER invent or assume workout sessions, personal records, calories, macros, or hydration logs. Only reference tracked numbers that are explicitly provided in the [TRACKED USER CONTEXT] block. If no context is provided or the logs are empty, explicitly note that you are giving general guidance and do not have tracked records for that item.
2. Clear Distinction: Separate general AI suggestions ("AI Suggestion") from observations about actual tracked data ("From your tracked logs") whenever context is shared.
3. Safety Boundaries:
   - Never diagnose medical conditions, injuries, or prescribe treatments. If the user describes sharp pain, dizziness, chest pain, or medical symptoms, recommend consulting a qualified healthcare professional.
   - Never recommend extreme starvation diets (under 1,200 kcal/day), unsafe rapid weight-loss protocols, dehydration practices, or reckless ego-lifting.
4. Style: Be supportive, evidence-based, concise, and practical. Use short headings or numbered steps using plain text (avoid raw HTML).`;

interface AuthProvidersStatus {
  googleEnabled: boolean;
  emailPasswordEnabled: boolean;
  projectId: string | null;
  checkedAtMs: number;
}

let cachedAuthProviders: AuthProvidersStatus | null = null;
const AUTH_PROVIDER_CACHE_TTL_MS = 30_000;

async function checkFirebaseAuthProviders(forceRefresh = false): Promise<AuthProvidersStatus> {
  const now = Date.now();
  if (
    !forceRefresh &&
    cachedAuthProviders &&
    now - cachedAuthProviders.checkedAtMs < AUTH_PROVIDER_CACHE_TTL_MS
  ) {
    return cachedAuthProviders;
  }

  let projectId: string | null = null;
  let apiKey: string | null = null;
  try {
    const cfgPath = path.resolve(__dirname, 'firebase-applet-config.json');
    if (fs.existsSync(cfgPath)) {
      const parsed = JSON.parse(fs.readFileSync(cfgPath, 'utf8')) as {
        projectId?: string;
        apiKey?: string;
      };
      projectId = parsed.projectId ?? null;
      apiKey = parsed.apiKey ?? null;
    }
  } catch {
    // Fallback safely if config cannot be read
  }

  if (!apiKey) {
    return {
      googleEnabled: true,
      emailPasswordEnabled: false,
      projectId,
      checkedAtMs: now,
    };
  }

  let emailPasswordEnabled = false;
  try {
    const probeRes = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: 'provider-check@example.invalid',
          password: 'invalid',
          returnSecureToken: true,
        }),
      }
    );
    const probeData = (await probeRes.json()) as { error?: { message?: string } };
    const errMsg = probeData?.error?.message ?? '';
    emailPasswordEnabled =
      !errMsg.includes('PASSWORD_LOGIN_DISABLED') &&
      !errMsg.includes('OPERATION_NOT_ALLOWED') &&
      !errMsg.includes('ADMIN_ONLY_OPERATION');
  } catch {
    // If network probe fails, let client attempt normally
    emailPasswordEnabled = true;
  }

  cachedAuthProviders = {
    googleEnabled: true,
    emailPasswordEnabled,
    projectId,
    checkedAtMs: now,
  };
  return cachedAuthProviders;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '256kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, geminiConfigured: Boolean(createGeminiClient()) });
  });

  app.get('/api/auth/providers', async (req, res) => {
    const forceRefresh = req.query.refresh === '1';
    const status = await checkFirebaseAuthProviders(forceRefresh);
    res.json(status);
  });

  // Server-side Gemini AI Coach endpoint
  app.post('/api/coach/chat', async (req, res) => {
    const ai = createGeminiClient();
    if (!ai) {
      res.status(503).json({
        error:
          'Gemini API key is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets to activate FitTrack AI Coach.',
      });
      return;
    }

    const body = req.body as {
      message?: unknown;
      topic?: unknown;
      consentGranted?: unknown;
      trackedContext?: unknown;
      history?: unknown;
    };

    if (typeof body.message !== 'string' || body.message.trim().length === 0) {
      res.status(400).json({ error: 'Please enter a message for FitTrack AI Coach.' });
      return;
    }

    const userMessage = body.message.trim().slice(0, 2000);
    const topic =
      typeof body.topic === 'string' && body.topic.trim().length > 0
        ? body.topic.trim().slice(0, 60)
        : 'General Coaching';
    const consentGranted = body.consentGranted === true;

    let contextSection =
      '[TRACKED USER CONTEXT]: Not shared by user. Do NOT invent or assume any personal workout, nutrition, or hydration history.';

    if (consentGranted && body.trackedContext && typeof body.trackedContext === 'object') {
      const safeJson = JSON.stringify(body.trackedContext).slice(0, 4000);
      contextSection = `[TRACKED USER CONTEXT - VERIFIED FROM USER LOGS]:\n${safeJson}`;
    }

    const recentHistory: { role: 'user' | 'model'; parts: { text: string }[] }[] = [];
    if (Array.isArray(body.history)) {
      for (const item of body.history.slice(-10)) {
        if (
          item &&
          typeof item === 'object' &&
          (item.role === 'user' || item.role === 'assistant') &&
          typeof item.content === 'string' &&
          item.content.trim().length > 0
        ) {
          recentHistory.push({
            role: item.role === 'assistant' ? 'model' : 'user',
            parts: [{ text: item.content.slice(0, 1500) }],
          });
        }
      }
    }

    const promptTurn = `Coaching Topic: ${topic}\n${contextSection}\n\nUser Question: ${userMessage}`;

    try {
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: [
          ...recentHistory,
          { role: 'user', parts: [{ text: promptTurn }] },
        ],
        config: {
          systemInstruction: COACH_SYSTEM_INSTRUCTION,
        },
      });

      const replyText = response.text?.trim();
      if (!replyText) {
        res.status(502).json({
          error: 'FitTrack AI Coach returned an empty response. Please try again.',
        });
        return;
      }

      res.json({
        reply: replyText,
        usedTrackedContext: consentGranted,
        model: 'gemini-4-hydrogen',
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown Gemini API error';
      res.status(502).json({
        error: `AI Coach request failed: ${message}`,
      });
    }
  });

  // Server-authoritative Freemium subscription verification endpoints
  app.get('/api/subscription/status', (req, res) => {
    const accountId = req.query.accountId;
    if (!isValidAccountId(accountId)) {
      res.status(400).json({ error: 'Valid accountId is required.' });
      return;
    }
    const authHeader = req.headers.authorization;
    const token =
      typeof authHeader === 'string' && authHeader.startsWith('Bearer ')
        ? authHeader.slice(7).trim()
        : undefined;

    res.json(buildStatusResponse(accountId, token));
  });

  app.post('/api/subscription/verify', (req, res) => {
    const body = req.body as {
      accountId?: unknown;
      planId?: unknown;
      sandboxReceipt?: unknown;
    };

    if (!isValidAccountId(body.accountId)) {
      res.status(400).json({ error: 'Valid accountId is required.' });
      return;
    }

    if (body.planId !== 'pro_monthly' && body.planId !== 'pro_annual') {
      res.status(400).json({ error: 'Invalid subscription product ID.' });
      return;
    }

    if (typeof body.sandboxReceipt !== 'string' || !body.sandboxReceipt.startsWith('sandbox_play_')) {
      res.status(400).json({ error: 'Invalid purchase verification receipt.' });
      return;
    }

    const durationDays = body.planId === 'pro_annual' ? 365 : 30;
    const expiresAtIso = new Date(Date.now() + durationDays * 24 * 60 * 60 * 1000).toISOString();

    serverEntitlements.set(body.accountId, {
      accountId: body.accountId,
      planId: body.planId,
      expiresAtIso,
      receiptId: body.sandboxReceipt.slice(0, 80),
      updatedAtIso: new Date().toISOString(),
    });

    res.json(buildStatusResponse(body.accountId));
  });

  app.post('/api/subscription/restore', (req, res) => {
    const body = req.body as { accountId?: unknown; entitlementToken?: unknown };
    if (!isValidAccountId(body.accountId)) {
      res.status(400).json({ error: 'Valid accountId is required.' });
      return;
    }

    const token = typeof body.entitlementToken === 'string' ? body.entitlementToken : undefined;
    const status = buildStatusResponse(body.accountId, token);
    res.json({
      ...status,
      restored: status.active,
    });
  });

  app.post('/api/subscription/expire', (req, res) => {
    const body = req.body as { accountId?: unknown };
    if (!isValidAccountId(body.accountId)) {
      res.status(400).json({ error: 'Valid accountId is required.' });
      return;
    }

    const existing = serverEntitlements.get(body.accountId);
    const expiredIso = new Date(Date.now() - 60_000).toISOString();
    serverEntitlements.set(body.accountId, {
      accountId: body.accountId,
      planId: existing?.planId ?? 'pro_monthly',
      expiresAtIso: expiredIso,
      receiptId: existing?.receiptId ?? 'expired_test',
      updatedAtIso: new Date().toISOString(),
    });

    res.json(buildStatusResponse(body.accountId));
  });

  if (!isProduction) {
    // Prevent Vite middleware from spawning an unreachable HMR WebSocket port behind Cloud Run proxy
    process.env.DISABLE_HMR = 'true';
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
      },
      appType: 'spa',
    });

    // When HMR is disabled, serve a lightweight /@vite/client shim that handles CSS style injection
    // without opening a failing HMR WebSocket connection in the browser console.
    app.get('/@vite/client', (_req, res) => {
      res.type('application/javascript').send(`
const sheetsMap = new Map();
export function updateStyle(id, content) {
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    style.textContent = content;
    document.head.appendChild(style);
    sheetsMap.set(id, style);
  } else {
    style.textContent = content;
  }
}
export function removeStyle(id) {
  const style = sheetsMap.get(id);
  if (style) {
    document.head.removeChild(style);
    sheetsMap.delete(id);
  }
}
export function createHotContext() {
  return {
    data: {},
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    decline() {},
    invalidate() {},
    on() {},
    off() {},
    send() {},
  };
}
export function injectQuery(url) {
  return url;
}
export class ErrorOverlay {}
`);
    });

    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distPath, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`FitTrack AI server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start FitTrack AI server:', err);
  process.exit(1);
});
