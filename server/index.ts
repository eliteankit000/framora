import express from 'express';
import { createServer as createHttpServer } from 'node:http';
import cookieParser from 'cookie-parser';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { db, getSetting } from './db.ts';
import { attachUser } from './lib/auth.ts';
import { sameOriginGuard } from './lib/origin-guard.ts';
import { requestIdMiddleware } from './lib/request-id.ts';
import { createApiRateLimiter, rateLimitMiddleware } from './lib/rate-limiter.ts';
import { scrubSecrets } from './lib/security/log-scrubber.ts';
import { getSupabasePublicConfig } from './lib/supabase-auth.ts';
import { authRouter } from './routes/auth.ts';
import { projectsRouter } from './routes/projects.ts';
import { chatRouter } from './routes/chat.ts';
import { conversationsRouter } from './routes/conversations.ts';
import { messagesRouter } from './routes/messages.ts';
import { searchRouter } from './routes/search.ts';
import { storageRouter } from './routes/storage.ts';
import { dnaRouter } from './routes/dna.ts';
import { referencesRouter } from './routes/references.ts';
import { stylesRouter, adminRouter } from './routes/styles.ts';
import { adminSkillsRouter } from './routes/admin-skills.ts';
import { adminStylesRouter } from './routes/admin-styles.ts';
import { publicStylesRouter } from './routes/public-styles.ts';
import { plansRouter } from './routes/plans.ts';
import { billingRouter, razorpayWebhookHandler } from './routes/billing.ts';
import { renderRouter } from './routes/render.ts';
import { createModeRouter } from './routes/create-mode.ts';
import { editModeRouter } from './routes/edit-mode.ts';
import { reverseEngineeringRouter } from './routes/reverse-engineering.ts';
import { CLOUD_RENDER_WORKER_CONFIGURED } from './lib/render-capability.ts';
import { HAS_FFMPEG, FFMPEG } from './lib/media.ts';

const app = express();
const PORT = Number(process.env.PORT ?? 3000);
const isProd = process.env.NODE_ENV === 'production';

app.disable('x-powered-by');
const trustProxy = process.env.TRUST_PROXY === 'false' || process.env.TRUST_PROXY === '0'
  ? false
  : (Number.isInteger(Number(process.env.TRUST_PROXY)) ? Number(process.env.TRUST_PROXY) : 1);
app.set('trust proxy', trustProxy);
app.use(requestIdMiddleware);

app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
  if (isProd) {
    const supabaseCfg = getSupabasePublicConfig();
    const connectOrigins = ["'self'"];
    if (supabaseCfg.enabled && supabaseCfg.url) {
      connectOrigins.push(new URL(supabaseCfg.url).origin);
    }
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    res.setHeader(
      'Content-Security-Policy',
      `default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; connect-src ${connectOrigins.join(' ')}; font-src 'self' data:; object-src 'none'; frame-ancestors 'self'; base-uri 'self'; form-action 'self'`,
    );
  }
  next();
});

app.post('/api/billing/webhooks/razorpay', express.raw({ type: 'application/json', limit: '512kb' }), razorpayWebhookHandler);

app.use(express.json({ limit: '2mb' }));
app.use(cookieParser());
app.use(attachUser);
app.use('/api', sameOriginGuard);

/* ------------------------------ rate limiting ------------------------------ */
const rateLimiterBackend = createApiRateLimiter(process.env);
function rateLimit(name: string, max: number, windowMs: number) {
  return rateLimitMiddleware(rateLimiterBackend, name, max, windowMs, isProd);
}

/* --------------------------------- routes --------------------------------- */
app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    engine: { ffmpeg: HAS_FFMPEG, ffmpegPath: HAS_FFMPEG ? path.basename(FFMPEG) : null },
    killSwitches: { uploads: getSetting('uploadsEnabled', 'true') === 'true', renders: CLOUD_RENDER_WORKER_CONFIGURED && getSetting('rendersEnabled', 'true') === 'true' },
    rendering: { cloudWorkerConfigured: CLOUD_RENDER_WORKER_CONFIGURED, localRenderingEnabled: false },
    time: new Date().toISOString(),
  });
});

// Explicitly retire the former demo utilities for all methods and identities.
app.all(['/api/auth/demo-admin-code', '/api/dev/reseed'], (_req, res) => res.status(404).json({ error: 'Endpoint not found' }));

app.use('/api/auth/signin', rateLimit('signin', 20, 5 * 60_000));
app.use('/api/auth/signup', rateLimit('signup', 10, 60 * 60_000));
app.use('/api/auth/supabase', rateLimit('supabaseauth', 30, 5 * 60_000));
app.use('/api/auth/mfa', rateLimit('mfa', 15, 5 * 60_000));
app.use('/api/auth/password-reset', rateLimit('pwreset', 10, 15 * 60_000));
app.use('/api/auth/verify-email', rateLimit('verifyemail', 10, 15 * 60_000));
app.use('/api/auth/admin-recovery', rateLimit('adminrecovery', 5, 15 * 60_000));
app.use('/api/auth', authRouter);
app.use('/api', rateLimit('api', 1200, 60_000));

/** Stricter budgets for the expensive endpoints (AI generation, uploads, renders, exports). */
const expensive = rateLimit('expensive', 90, 60_000);
for (const prefix of [
  '/api/projects/:id/scripts/generate', '/api/scripts', '/api/dna', '/api/references',
  '/api/projects', '/api/render-jobs', '/api/account/export', '/api/admin', '/api/reverse-engineering',
]) app.use(prefix, expensive);
// Public styles router mounted first so public catalog reads are not intercepted by auth-guarded routers
app.use('/api', publicStylesRouter);
app.use('/api', projectsRouter);
app.use('/api', conversationsRouter);
app.use('/api', messagesRouter);
app.use('/api', plansRouter);
app.use('/api', searchRouter);
app.use('/api', storageRouter);
app.use('/api', chatRouter);
app.use('/api', dnaRouter);
app.use('/api', referencesRouter);
app.use('/api', stylesRouter);
app.use('/api/admin', adminStylesRouter);
app.use('/api/admin', adminSkillsRouter);
app.use('/api/admin', adminRouter);
app.use('/api', billingRouter);
app.use('/api', renderRouter);
app.use('/api', createModeRouter);
app.use('/api', editModeRouter);
app.use('/api', reverseEngineeringRouter);

app.use('/api', (req, res) =>
  res.status(404).json({ error: 'Endpoint not found', code: 'NOT_FOUND', requestId: req.requestId ?? 'unknown' }),
);

// eslint-disable-next-line @typescript-eslint/no-unused-vars
app.use((err: any, req: express.Request, res: express.Response, _next: express.NextFunction) => {
  const status = err?.status ?? 500;
  if (status >= 500) {
    console.error(`[api] requestId=${req.requestId ?? 'unknown'}`, scrubSecrets(err?.message ?? 'Internal error'));
  }
  // Never leak stack traces, SQL errors or filesystem paths to clients.
  res.status(status).json({
    error: status >= 500 ? 'Something went wrong on our side. The issue has been logged.' : err?.message ?? 'Request failed',
    code: err?.code ?? (status >= 500 ? 'INTERNAL_ERROR' : 'REQUEST_FAILED'),
    requestId: req.requestId ?? 'unknown',
  });
});

/* ------------------------------ static / vite ------------------------------ */
async function start() {
  // Production is blocked until the security release gates in docs/audit are met.
  if (isProd) throw new Error('Production startup is blocked pending security remediation and configuration.');
  const httpServer = createHttpServer(app);

  if (process.env.NODE_ENV === 'development') {
    const { createServer } = await import('vite');
    const vite = await createServer({
      server: { middlewareMode: true, host: '127.0.0.1', ws: { server: httpServer } },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else if (isProd) {
    const dist = path.resolve(process.cwd(), 'dist');
    app.use(express.static(dist, { index: false, maxAge: '1h' }));
    app.get('*', (_req, res) => res.sendFile(path.join(dist, 'index.html')));
  }

  httpServer.listen(PORT, '127.0.0.1', () => {
    console.log(`[framora] listening on http://127.0.0.1:${PORT} (${process.env.NODE_ENV})`);
    console.log(`[framora] engine: ffmpeg=${HAS_FFMPEG ? 'available' : 'MISSING'}`);
  });
}

const isDirectEntry = Boolean(process.argv[1]) && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;
if (process.env.NODE_ENV !== 'test' || isDirectEntry) {
  void start().catch((err) => { console.error('[vistoon] startup failed:', err.message); process.exitCode = 1; });
}

export { app };
