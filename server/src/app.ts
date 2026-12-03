import { existsSync } from 'node:fs';
import { createServer, type Server as HttpServer } from 'node:http';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import cors from 'cors';
import express, { type NextFunction, type Request, type Response } from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import { Server as SocketIOServer } from 'socket.io';
import type { IRepository } from './db/repository.ts';
import { seedDatabaseIfEmpty } from './db/seed.ts';
import { SqliteRepository } from './db/sqliteAdapter.ts';
import { RoomManager } from './engine/roomManager.ts';
import { createAccessGate } from './middleware/accessGate.ts';
import {
  createAdminAuthMiddleware,
  verifyAdminKey,
} from './middleware/security.ts';
import { createCategoriesRouter } from './routes/categories.ts';
import { createCharactersRouter } from './routes/characters.ts';
import { createPortraitsRouter } from './routes/portraits.ts';
import { createReportsRouter } from './routes/reports.ts';
import { createRoomsRouter } from './routes/rooms.ts';
import { createUploadsRouter } from './routes/uploads.ts';
import { PortraitResolver } from './services/portraitResolver.ts';
import { registerSocketHandlers } from './socket/registerSocketHandlers.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const SERVER_ROOT = resolve(__dirname, '..');
const WORKSPACE_ROOT = resolve(SERVER_ROOT, '..');

function parseCorsOrigin(
  rawOrigin: string | undefined,
  isProduction: boolean
): string[] | boolean {
  if (rawOrigin && rawOrigin.trim().length > 0) {
    const list = rawOrigin
      .split(',')
      .map((s) => s.trim())
      .filter((s) => s.length > 0);
    return list.length > 0 ? list : false;
  }
  if (isProduction) {
    // Production defaults to same-origin only when CORS_ORIGIN is not explicitly configured.
    return false;
  }
  return [
    'http://localhost:5173',
    'http://127.0.0.1:5173',
    'http://localhost:3001',
    'http://127.0.0.1:3001',
  ];
}

export interface ServerInstanceOptions {
  dbPath?: string;
  uploadsDir?: string;
  portraitCacheDir?: string;
  enableRemotePortraits?: boolean;
  clientDistDir?: string;
  corsOrigin?: string | string[] | boolean;
  adminApiKey?: string;
  accessPasscode?: string;
  accessCookieSecret?: string;
  noIndex?: boolean;
  isProduction?: boolean;
  allowExternalImageUrls?: boolean;
  rateLimitMax?: number;
}

export interface SuaronServerBundle {
  app: express.Express;
  httpServer: HttpServer;
  io: SocketIOServer;
  repo: IRepository;
  roomManager: RoomManager;
  close: () => Promise<void>;
}

export async function createSuaronServer(
  options: ServerInstanceOptions = {}
): Promise<SuaronServerBundle> {
  const isProduction =
    options.isProduction ?? process.env.NODE_ENV === 'production';
  const adminApiKey =
    options.adminApiKey ?? process.env.ADMIN_API_KEY?.trim() ?? '';
  const allowExternalImageUrls =
    options.allowExternalImageUrls ??
    process.env.ALLOW_EXTERNAL_IMAGE_URLS === 'true';
  const accessPasscode =
    options.accessPasscode ?? process.env.ACCESS_PASSCODE?.trim() ?? '';
  const accessCookieSecret =
    options.accessCookieSecret ?? process.env.ACCESS_COOKIE_SECRET?.trim() ?? '';
  const noIndex =
    options.noIndex ??
    (Boolean(accessPasscode) || process.env.NO_INDEX === 'true');
  const accessGate = createAccessGate({
    passcode: accessPasscode,
    secret: accessCookieSecret,
  });

  const dbPath =
    options.dbPath ??
    process.env.SUARON_DB_PATH ??
    join(SERVER_ROOT, 'data', 'suaron.db');
  const uploadsDir =
    options.uploadsDir ?? join(SERVER_ROOT, 'data', 'uploads');
  const dataRootDir =
    dbPath !== ':memory:' ? dirname(dbPath) : dirname(uploadsDir);
  const portraitCacheDir =
    options.portraitCacheDir ?? join(dataRootDir, 'portrait-cache');
  const enableRemotePortraits =
    options.enableRemotePortraits ??
    (process.env.DISABLE_REMOTE_PORTRAITS !== 'true' &&
      process.env.VITEST !== 'true' &&
      process.env.NODE_ENV !== 'test');
  const clientDistDir =
    options.clientDistDir ?? join(WORKSPACE_ROOT, 'client', 'dist');
  const corsOrigin =
    options.corsOrigin ?? parseCorsOrigin(process.env.CORS_ORIGIN, isProduction);

  const repo = new SqliteRepository(dbPath);
  await repo.init();
  await seedDatabaseIfEmpty(repo);

  const portraitResolver = new PortraitResolver({
    cacheDir: portraitCacheDir,
    enabled: enableRemotePortraits,
  });
  const roomManager = new RoomManager(repo, portraitResolver);
  const requireAdminAuth = createAdminAuthMiddleware({
    adminApiKey,
    isProduction,
  });

  const apiLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: options.rateLimitMax ?? 240,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: {
      error: 'Çok fazla istek gönderildi. Lütfen kısa süre sonra tekrar deneyin.',
    },
  });

  const createRoomLimiter = rateLimit({
    windowMs: 10 * 60 * 1000,
    max: options.rateLimitMax ?? 30,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: {
      error: 'Kısa sürede çok fazla oda oluşturuldu. Lütfen biraz bekleyin.',
    },
  });

  const uploadLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: options.rateLimitMax ?? 20,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: {
      error: 'Görsel yükleme sınırı aşıldı. Lütfen biraz bekleyin.',
    },
  });

  const reportLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: options.rateLimitMax ?? 15,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: {
      error: 'Çok fazla bildirim gönderildi. Lütfen daha sonra tekrar deneyin.',
    },
  });

  const accessLoginLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: options.rateLimitMax ?? 15,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: {
      error: 'Çok fazla hatalı giriş denemesi. Lütfen biraz bekleyin.',
    },
  });

  const app = express();
  app.disable('x-powered-by');
  if (isProduction) {
    app.set('trust proxy', 1);
  }

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'same-origin' },
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'"],
          styleSrc: [
            "'self'",
            "'unsafe-inline'",
            'https://fonts.googleapis.com',
          ],
          fontSrc: ["'self'", 'https://fonts.gstatic.com'],
          imgSrc: [
            "'self'",
            'data:',
            'blob:',
            ...(allowExternalImageUrls ? ['https:', 'http:'] : []),
          ],
          connectSrc: ["'self'", 'ws:', 'wss:'],
          objectSrc: ["'none'"],
          frameAncestors: ["'none'"],
          upgradeInsecureRequests: isProduction ? [] : null,
        },
      },
    })
  );

  app.use(cors({ origin: corsOrigin, credentials: true }));
  if (noIndex) {
    app.use((_req, res, next) => {
      res.setHeader('X-Robots-Tag', 'noindex, nofollow, noarchive');
      next();
    });
    app.get('/robots.txt', (_req, res) => {
      res
        .type('text/plain; charset=utf-8')
        .send('User-agent: *\nDisallow: /\n');
    });
  }

  // Static SVG card portraits bypass the general API rate limiter, but remain behind the private access gate.
  app.use(
    '/api/portraits',
    accessGate.httpMiddleware,
    createPortraitsRouter(repo, portraitResolver)
  );
  app.use('/api', apiLimiter);

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', timestamp: new Date().toISOString() });
  });

  app.get('/api/access/status', (req, res) => {
    res.json({
      protected: accessGate.enabled,
      authorized: accessGate.isAuthorizedRequest(req),
    });
  });

  app.post(
    '/api/access/login',
    accessLoginLimiter,
    express.json({ limit: '16kb' }),
    (req, res) => {
      if (!accessGate.enabled) {
        res.json({ ok: true });
        return;
      }
      const rawPasscode =
        req.body && typeof req.body === 'object'
          ? (req.body as { passcode?: unknown }).passcode
          : undefined;
      if (
        typeof rawPasscode !== 'string' ||
        !accessGate.verifyPasscode(rawPasscode.trim())
      ) {
        res.status(401).json({ error: 'Giriş şifresi hatalı.' });
        return;
      }
      const token = accessGate.issueToken();
      res.setHeader(
        'Set-Cookie',
        accessGate.buildSetCookie(token, accessGate.isSecureRequest(req))
      );
      res.json({ ok: true });
    }
  );

  app.post('/api/access/logout', (req, res) => {
    if (accessGate.enabled) {
      res.setHeader(
        'Set-Cookie',
        accessGate.buildClearCookie(accessGate.isSecureRequest(req))
      );
    }
    res.json({ ok: true });
  });

  app.use('/api', accessGate.httpMiddleware);
  app.use(
    '/api/uploads',
    createUploadsRouter(uploadsDir, requireAdminAuth, uploadLimiter)
  );
  app.use(express.json({ limit: '64kb' }));

  app.get('/api/admin/status', (req, res) => {
    const protectedMode = Boolean(adminApiKey);
    const readOnlyProduction = isProduction && !protectedMode;
    const authenticated = readOnlyProduction
      ? false
      : verifyAdminKey(req, adminApiKey);
    res.json({
      protected: protectedMode,
      authenticated,
      readOnlyProduction,
      allowExternalImageUrls,
    });
  });

  app.use('/api/categories', createCategoriesRouter(repo, requireAdminAuth));
  app.use(
    '/api/characters',
    createCharactersRouter(repo, requireAdminAuth, allowExternalImageUrls)
  );
  app.use(
    '/api/reports',
    createReportsRouter(repo, requireAdminAuth, reportLimiter)
  );
  app.use(
    '/api',
    createRoomsRouter(
      repo,
      roomManager,
      createRoomLimiter,
      isProduction && !accessPasscode
    )
  );

  app.use(
    '/uploads',
    accessGate.httpMiddleware,
    express.static(uploadsDir, {
      setHeaders: (res) => {
        res.setHeader('X-Content-Type-Options', 'nosniff');
      },
    })
  );

  if (existsSync(clientDistDir)) {
    app.use(express.static(clientDistDir));
    app.get('/{*splat}', (req, res, next) => {
      if (req.path.startsWith('/api/') || req.path.startsWith('/uploads/')) {
        next();
        return;
      }
      res.sendFile(join(clientDistDir, 'index.html'));
    });
  }

  app.use(
    (err: unknown, _req: Request, res: Response, _next: NextFunction) => {
      const status =
        typeof err === 'object' &&
        err !== null &&
        'status' in err &&
        typeof (err as { status?: unknown }).status === 'number' &&
        (err as { status: number }).status >= 400 &&
        (err as { status: number }).status < 600
          ? (err as { status: number }).status
          : 500;
      const message =
        err instanceof Error ? err.message : 'Sunucu tarafında beklenmeyen hata.';
      res.status(status).json({ error: message });
    }
  );

  const httpServer = createServer(app);
  const io = new SocketIOServer(httpServer, {
    cors: { origin: corsOrigin, credentials: true },
    maxHttpBufferSize: 16 * 1024,
  });

  io.use(accessGate.socketMiddleware);
  registerSocketHandlers(io, roomManager);

  const close = async () => {
    roomManager.disposeAllTimers();
    await new Promise<void>((resolveClose) => {
      io.close(() => {
        resolveClose();
      });
    });
    if (httpServer.listening) {
      await new Promise<void>((resolveHttp) => {
        httpServer.close(() => resolveHttp());
      });
    }
    await repo.close();
  };

  return {
    app,
    httpServer,
    io,
    repo,
    roomManager,
    close,
  };
}
