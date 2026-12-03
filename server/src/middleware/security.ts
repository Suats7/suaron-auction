import { timingSafeEqual } from 'node:crypto';
import type { NextFunction, Request, RequestHandler, Response } from 'express';

export interface AdminAuthOptions {
  adminApiKey?: string;
  isProduction: boolean;
}

export function extractAdminKey(req: Request): string {
  const headerKey = req.header('x-admin-key')?.trim();
  if (headerKey) return headerKey;

  const auth = req.header('authorization')?.trim();
  if (auth && auth.toLowerCase().startsWith('bearer ')) {
    return auth.slice(7).trim();
  }
  return '';
}

function timingSafeMatch(provided: string, expected: string): boolean {
  const a = Buffer.from(provided, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length === 0 || a.length !== b.length) {
    return false;
  }
  return timingSafeEqual(a, b);
}

export function verifyAdminKey(req: Request, adminApiKey?: string): boolean {
  if (!adminApiKey) return true;
  const provided = extractAdminKey(req);
  if (!provided) return false;
  return timingSafeMatch(provided, adminApiKey);
}

export function createAdminAuthMiddleware(
  options: AdminAuthOptions
): RequestHandler {
  const configuredKey = options.adminApiKey?.trim() ?? '';

  return (req: Request, res: Response, next: NextFunction) => {
    if (!configuredKey) {
      if (options.isProduction) {
        res.status(403).json({
          error:
            'Üretim modunda ADMIN_API_KEY tanımlanmadığı için yönetim işlemleri kapalıdır.',
        });
        return;
      }
      next();
      return;
    }

    const provided = extractAdminKey(req);
    if (!provided || !timingSafeMatch(provided, configuredKey)) {
      res.status(401).json({
        error: 'Bu işlem için geçerli yönetici anahtarı (x-admin-key) gereklidir.',
      });
      return;
    }

    next();
  };
}

export interface SocketRateLimiter {
  allow(socketId: string): boolean;
  cleanup(socketId: string): void;
}

export function createSocketRateLimiter(options?: {
  maxEvents?: number;
  windowMs?: number;
}): SocketRateLimiter {
  const maxEvents = options?.maxEvents ?? 35;
  const windowMs = options?.windowMs ?? 5000;
  const buckets = new Map<string, number[]>();

  return {
    allow(socketId: string): boolean {
      const now = Date.now();
      const cutoff = now - windowMs;
      const existing = buckets.get(socketId) ?? [];
      const recent = existing.filter((ts) => ts > cutoff);
      if (recent.length >= maxEvents) {
        buckets.set(socketId, recent);
        return false;
      }
      recent.push(now);
      buckets.set(socketId, recent);
      return true;
    },
    cleanup(socketId: string): void {
      buckets.delete(socketId);
    },
  };
}
