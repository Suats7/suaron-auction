import { mkdtempSync, rmSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { io as createClient } from 'socket.io-client';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Category } from '@suaron/shared';
import { createSuaronServer, type SuaronServerBundle } from '../app.ts';
import { ACCESS_COOKIE_NAME } from '../middleware/accessGate.ts';

function extractAccessCookiePair(setCookieHeader: string | null): string {
  if (!setCookieHeader) return '';
  const firstSegment = setCookieHeader.split(';')[0]?.trim() ?? '';
  return firstSegment.startsWith(`${ACCESS_COOKIE_NAME}=`) ? firstSegment : '';
}

describe('Private Friends Access Gate & No-Index Protection', () => {
  let openTempDir: string;
  let openBundle: SuaronServerBundle;
  let openUrl: string;

  let lockedTempDir: string;
  let lockedBundle: SuaronServerBundle;
  let lockedUrl: string;

  beforeAll(async () => {
    openTempDir = mkdtempSync(join(tmpdir(), 'suaron-open-gate-'));
    openBundle = await createSuaronServer({
      dbPath: join(openTempDir, 'open.db'),
      uploadsDir: join(openTempDir, 'uploads'),
      rateLimitMax: 500,
    });
    await new Promise<void>((resolve) => {
      openBundle.httpServer.listen(0, '127.0.0.1', () => resolve());
    });
    openUrl = `http://127.0.0.1:${(openBundle.httpServer.address() as AddressInfo).port}`;

    lockedTempDir = mkdtempSync(join(tmpdir(), 'suaron-locked-gate-'));
    lockedBundle = await createSuaronServer({
      dbPath: join(lockedTempDir, 'locked.db'),
      uploadsDir: join(lockedTempDir, 'uploads'),
      accessPasscode: 'muco-ozel-2026',
      rateLimitMax: 500,
    });
    await new Promise<void>((resolve) => {
      lockedBundle.httpServer.listen(0, '127.0.0.1', () => resolve());
    });
    lockedUrl = `http://127.0.0.1:${(lockedBundle.httpServer.address() as AddressInfo).port}`;
  });

  afterAll(async () => {
    await openBundle.close();
    rmSync(openTempDir, { recursive: true, force: true });
    await lockedBundle.close();
    rmSync(lockedTempDir, { recursive: true, force: true });
  });

  it('remains completely transparent when ACCESS_PASSCODE is unset', async () => {
    const statusRes = await fetch(`${openUrl}/api/access/status`);
    expect(statusRes.status).toBe(200);
    expect(await statusRes.json()).toEqual({
      protected: false,
      authorized: true,
    });

    const catRes = await fetch(`${openUrl}/api/categories`);
    expect(catRes.status).toBe(200);

    const socket = createClient(openUrl, { transports: ['websocket'] });
    try {
      await new Promise<void>((resolve, reject) => {
        socket.once('connect', () => resolve());
        socket.once('connect_error', (err) => reject(err));
      });
    } finally {
      socket.disconnect();
    }
  });

  it('blocks unauthenticated HTTP/portraits/Socket.IO, sets noindex headers, and issues 30-day HttpOnly cookies on valid passcode', async () => {
    // Public crawler controls + healthcheck remain reachable
    const healthRes = await fetch(`${lockedUrl}/api/health`);
    expect(healthRes.status).toBe(200);
    expect(healthRes.headers.get('x-robots-tag')).toBe(
      'noindex, nofollow, noarchive'
    );

    const robotsRes = await fetch(`${lockedUrl}/robots.txt`);
    expect(robotsRes.status).toBe(200);
    expect(robotsRes.headers.get('x-robots-tag')).toBe(
      'noindex, nofollow, noarchive'
    );
    const robotsTxt = await robotsRes.text();
    expect(robotsTxt).toContain('Disallow: /');

    const initialStatus = await fetch(`${lockedUrl}/api/access/status`);
    expect(initialStatus.status).toBe(200);
    expect(await initialStatus.json()).toEqual({
      protected: true,
      authorized: false,
    });

    // Protected endpoints refuse unauthenticated access
    const blockedCats = await fetch(`${lockedUrl}/api/categories`);
    expect(blockedCats.status).toBe(401);
    const blockedBody = (await blockedCats.json()) as { code?: string };
    expect(blockedBody.code).toBe('ACCESS_REQUIRED');

    const blockedPortrait = await fetch(
      `${lockedUrl}/api/portraits/char-tarihi-liderler-ataturk.svg`
    );
    expect(blockedPortrait.status).toBe(401);

    // Unauthenticated Socket.IO handshake is rejected
    const unauthSocket = createClient(lockedUrl, { transports: ['websocket'] });
    try {
      const socketErr = await new Promise<Error>((resolve) => {
        unauthSocket.once('connect_error', (err) => resolve(err));
      });
      expect(socketErr.message).toBe('ACCESS_REQUIRED');
    } finally {
      unauthSocket.disconnect();
    }

    // Wrong passcode rejected with 401
    const wrongLogin = await fetch(`${lockedUrl}/api/access/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ passcode: 'yanlis-sifre' }),
    });
    expect(wrongLogin.status).toBe(401);
    expect(wrongLogin.headers.get('set-cookie')).toBeNull();

    // Correct passcode issues signed HttpOnly cookie
    const okLogin = await fetch(`${lockedUrl}/api/access/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ passcode: 'muco-ozel-2026' }),
    });
    expect(okLogin.status).toBe(200);
    const rawSetCookie = okLogin.headers.get('set-cookie');
    expect(rawSetCookie).toContain(`${ACCESS_COOKIE_NAME}=`);
    expect(rawSetCookie).toContain('HttpOnly');
    expect(rawSetCookie).toContain('SameSite=Lax');

    const cookiePair = extractAccessCookiePair(rawSetCookie);
    expect(cookiePair.length).toBeGreaterThan(20);

    // Authorized HTTP & portrait & Socket.IO requests succeed
    const authedStatus = await fetch(`${lockedUrl}/api/access/status`, {
      headers: { cookie: cookiePair },
    });
    expect(await authedStatus.json()).toEqual({
      protected: true,
      authorized: true,
    });

    const authedCats = await fetch(`${lockedUrl}/api/categories`, {
      headers: { cookie: cookiePair },
    });
    expect(authedCats.status).toBe(200);
    const { categories } = (await authedCats.json()) as {
      categories: Category[];
    };
    expect(categories).toHaveLength(10);

    const authedPortrait = await fetch(
      `${lockedUrl}/api/portraits/char-tarihi-liderler-ataturk.svg`,
      { headers: { cookie: cookiePair } }
    );
    expect(authedPortrait.status).toBe(200);
    expect(await authedPortrait.text()).toContain('<svg');

    const authedSocket = createClient(lockedUrl, {
      transports: ['websocket'],
      extraHeaders: { cookie: cookiePair },
    });
    try {
      await new Promise<void>((resolve, reject) => {
        authedSocket.once('connect', () => resolve());
        authedSocket.once('connect_error', (err) => reject(err));
      });
    } finally {
      authedSocket.disconnect();
    }

    // Tampered cookie rejected
    const tamperedCats = await fetch(`${lockedUrl}/api/categories`, {
      headers: { cookie: `${ACCESS_COOKIE_NAME}=9999999999.invalidsig` },
    });
    expect(tamperedCats.status).toBe(401);

    // Logout clears cookie
    const logoutRes = await fetch(`${lockedUrl}/api/access/logout`, {
      method: 'POST',
      headers: { cookie: cookiePair },
    });
    expect(logoutRes.status).toBe(200);
    expect(logoutRes.headers.get('set-cookie')).toContain('Max-Age=0');
  });
});
