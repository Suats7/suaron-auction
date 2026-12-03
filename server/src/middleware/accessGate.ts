import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import type { NextFunction, Request, RequestHandler, Response } from 'express';
import type { Socket } from 'socket.io';

export const ACCESS_COOKIE_NAME = 'suaron_access';
export const ACCESS_TTL_SECONDS = 30 * 24 * 60 * 60; // 30 days

export interface AccessGateOptions {
  passcode?: string;
  secret?: string;
}

export interface AccessGate {
  readonly enabled: boolean;
  verifyPasscode(candidate: string): boolean;
  issueToken(): string;
  verifyCookieHeader(cookieHeader?: string): boolean;
  isAuthorizedRequest(req: Request): boolean;
  isSecureRequest(req: Request): boolean;
  buildSetCookie(token: string, isSecure: boolean): string;
  buildClearCookie(isSecure: boolean): string;
  httpMiddleware: RequestHandler;
  socketMiddleware: (socket: Socket, next: (err?: Error) => void) => void;
}

function sha256Buffer(value: string): Buffer {
  return createHash('sha256').update(value, 'utf8').digest();
}

function extractCookieValue(cookieHeader: string | undefined, name: string): string | null {
  if (!cookieHeader) return null;
  const parts = cookieHeader.split(';');
  for (const rawPart of parts) {
    const eqIndex = rawPart.indexOf('=');
    if (eqIndex <= 0) continue;
    const key = rawPart.slice(0, eqIndex).trim();
    if (key !== name) continue;
    const val = rawPart.slice(eqIndex + 1).trim();
    if (!val) return null;
    try {
      return decodeURIComponent(val);
    } catch {
      return val;
    }
  }
  return null;
}

export function createAccessGate(options: AccessGateOptions = {}): AccessGate {
  const normalizedPasscode = options.passcode?.trim() ?? '';
  const enabled = normalizedPasscode.length > 0;

  if (!enabled) {
    return {
      enabled: false,
      verifyPasscode: () => true,
      issueToken: () => '',
      verifyCookieHeader: () => true,
      isAuthorizedRequest: () => true,
      isSecureRequest: () => false,
      buildSetCookie: () => '',
      buildClearCookie: () => '',
      httpMiddleware: (_req, _res, next) => next(),
      socketMiddleware: (_socket, next) => next(),
    };
  }

  const passcodeDigest = sha256Buffer(normalizedPasscode);
  const customSecret = options.secret?.trim() ?? '';
  const signingKey = customSecret
    ? sha256Buffer(customSecret)
    : sha256Buffer(`suaron-access-v1::${normalizedPasscode}`);

  const verifyPasscode = (candidate: string): boolean => {
    if (!candidate) return false;
    const candidateDigest = sha256Buffer(candidate);
    return timingSafeEqual(candidateDigest, passcodeDigest);
  };

  const signExpiry = (expEpochSec: string): string =>
    createHmac('sha256', signingKey).update(expEpochSec, 'utf8').digest('base64url');

  const issueToken = (): string => {
    const expEpochSec = String(Math.floor(Date.now() / 1000) + ACCESS_TTL_SECONDS);
    return `${expEpochSec}.${signExpiry(expEpochSec)}`;
  };

  const verifyToken = (token: string | null): boolean => {
    if (!token) return false;
    const dotIdx = token.indexOf('.');
    if (dotIdx <= 0 || dotIdx === token.length - 1) return false;
    const expPart = token.slice(0, dotIdx);
    const sigPart = token.slice(dotIdx + 1);
    if (!/^\d+$/.test(expPart)) return false;

    const expSec = Number(expPart);
    if (!Number.isFinite(expSec) || expSec <= Math.floor(Date.now() / 1000)) {
      return false;
    }

    const expectedSig = signExpiry(expPart);
    const providedBuf = Buffer.from(sigPart, 'utf8');
    const expectedBuf = Buffer.from(expectedSig, 'utf8');
    if (providedBuf.length !== expectedBuf.length) {
      return false;
    }
    return timingSafeEqual(providedBuf, expectedBuf);
  };

  const verifyCookieHeader = (cookieHeader?: string): boolean => {
    const token = extractCookieValue(cookieHeader, ACCESS_COOKIE_NAME);
    return verifyToken(token);
  };

  const isAuthorizedRequest = (req: Request): boolean =>
    verifyCookieHeader(req.headers.cookie);

  const isSecureRequest = (req: Request): boolean => {
    if (req.secure) return true;
    const forwarded = req.header('x-forwarded-proto')?.split(',')[0]?.trim().toLowerCase();
    return forwarded === 'https';
  };

  const buildSetCookie = (token: string, isSecure: boolean): string =>
    `${ACCESS_COOKIE_NAME}=${token}; Max-Age=${ACCESS_TTL_SECONDS}; Path=/; HttpOnly; SameSite=Lax${
      isSecure ? '; Secure' : ''
    }`;

  const buildClearCookie = (isSecure: boolean): string =>
    `${ACCESS_COOKIE_NAME}=; Max-Age=0; Path=/; HttpOnly; SameSite=Lax${
      isSecure ? '; Secure' : ''
    }`;

  const httpMiddleware: RequestHandler = (
    req: Request,
    res: Response,
    next: NextFunction
  ) => {
    if (isAuthorizedRequest(req)) {
      next();
      return;
    }
    res.status(401).json({
      error: 'Bu özel arenaya erişmek için giriş şifresi gereklidir.',
      code: 'ACCESS_REQUIRED',
    });
  };

  const socketMiddleware = (socket: Socket, next: (err?: Error) => void) => {
    if (verifyCookieHeader(socket.handshake.headers.cookie)) {
      next();
      return;
    }
    next(new Error('ACCESS_REQUIRED'));
  };

  return {
    enabled: true,
    verifyPasscode,
    issueToken,
    verifyCookieHeader,
    isAuthorizedRequest,
    isSecureRequest,
    buildSetCookie,
    buildClearCookie,
    httpMiddleware,
    socketMiddleware,
  };
}
