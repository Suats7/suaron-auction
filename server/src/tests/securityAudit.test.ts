import { mkdtempSync, rmSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { io as createClient, type Socket } from 'socket.io-client';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type {
  Category,
  Character,
  CreateRoomResponse,
  JoinRoomResponse,
  RecentGameSummary,
  SocketActionResponse,
} from '@suaron/shared';
import { createSuaronServer, type SuaronServerBundle } from '../app.ts';
import { ACCESS_COOKIE_NAME } from '../middleware/accessGate.ts';

function emitAsync<T>(
  socket: Socket,
  event: string,
  payload?: unknown
): Promise<T> {
  return new Promise<T>((resolve) => {
    socket.emit(event, payload, (res: T) => resolve(res));
  });
}

describe('Adversarial Security Audit Suite', () => {
  let tempDir: string;
  let bundle: SuaronServerBundle;
  let baseUrl: string;
  let externalAllowedTempDir: string;
  let externalAllowedBundle: SuaronServerBundle;
  let externalAllowedUrl: string;

  beforeAll(async () => {
    tempDir = mkdtempSync(join(tmpdir(), 'suaron-sec-audit-'));
    bundle = await createSuaronServer({
      dbPath: join(tempDir, 'audit.db'),
      uploadsDir: join(tempDir, 'uploads'),
      rateLimitMax: 500,
    });
    await new Promise<void>((resolve) => {
      bundle.httpServer.listen(0, '127.0.0.1', () => resolve());
    });
    baseUrl = `http://127.0.0.1:${(bundle.httpServer.address() as AddressInfo).port}`;

    externalAllowedTempDir = mkdtempSync(join(tmpdir(), 'suaron-ssrf-audit-'));
    externalAllowedBundle = await createSuaronServer({
      dbPath: join(externalAllowedTempDir, 'ssrf.db'),
      uploadsDir: join(externalAllowedTempDir, 'uploads'),
      allowExternalImageUrls: true,
      rateLimitMax: 500,
    });
    await new Promise<void>((resolve) => {
      externalAllowedBundle.httpServer.listen(0, '127.0.0.1', () => resolve());
    });
    externalAllowedUrl = `http://127.0.0.1:${(externalAllowedBundle.httpServer.address() as AddressInfo).port}`;
  });

  afterAll(async () => {
    await bundle.close();
    rmSync(tempDir, { recursive: true, force: true });
    await externalAllowedBundle.close();
    rmSync(externalAllowedTempDir, { recursive: true, force: true });
  });

  it('prevents seat hijacking after disconnect and blocks privilege escalation & cross-team spoofing', async () => {
    const roomRes = await fetch(`${baseUrl}/api/rooms`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        categoryId: 'cat-tarihi-liderler',
        mode: 'online',
        hostRole: 'blue',
        blueName: 'Sahip',
        redName: 'Rakip',
      }),
    });
    expect(roomRes.status).toBe(201);
    const created = (await roomRes.json()) as CreateRoomResponse;

    const blueSocket = createClient(baseUrl, { transports: ['websocket'] });
    const redSocket = createClient(baseUrl, { transports: ['websocket'] });
    await Promise.all([
      new Promise<void>((r) => blueSocket.once('connect', () => r())),
      new Promise<void>((r) => redSocket.once('connect', () => r())),
    ]);

    try {
      const blueJoin = await emitAsync<JoinRoomResponse>(
        blueSocket,
        'room:join',
        {
          roomCode: created.roomCode,
          playerName: 'Sahip',
          preferredRole: 'blue',
          playerToken: created.playerToken,
        }
      );
      expect(blueJoin.ok).toBe(true);

      const redJoin = await emitAsync<JoinRoomResponse>(
        redSocket,
        'room:join',
        {
          roomCode: created.roomCode,
          playerName: 'Rakip',
          preferredRole: 'red',
        }
      );
      expect(redJoin.ok).toBe(true);
      expect(redJoin.role).toBe('red');
      const redToken = redJoin.playerToken!;

      // Public snapshot endpoint must never leak private playerTokens
      const snapRes = await fetch(`${baseUrl}/api/rooms/${created.roomCode}`);
      expect(snapRes.status).toBe(200);
      const snapText = await snapRes.text();
      expect(snapText).not.toContain('playerTokens');
      expect(snapText).not.toContain(created.playerToken);
      expect(snapText).not.toContain(redToken);

      // Simulate genuine Red disconnect
      redSocket.disconnect();
      await new Promise((r) => setTimeout(r, 80));

      // Attacker without redToken tries both explicit and auto-assign seat hijacking
      const attackerSocket = createClient(baseUrl, { transports: ['websocket'] });
      await new Promise<void>((r) => attackerSocket.once('connect', () => r()));

      try {
        const explicitHijack = await emitAsync<JoinRoomResponse>(
          attackerSocket,
          'room:join',
          {
            roomCode: created.roomCode,
            playerName: 'Saldırgan',
            preferredRole: 'red',
          }
        );
        expect(explicitHijack.ok).toBe(false);

        const autoAssignHijack = await emitAsync<JoinRoomResponse>(
          attackerSocket,
          'room:join',
          {
            roomCode: created.roomCode,
            playerName: 'Saldırgan',
          }
        );
        expect(autoAssignHijack.ok).toBe(true);
        expect(autoAssignHijack.role).toBe('spectator');
        expect(autoAssignHijack.playerToken).not.toBe(redToken);
        const spectatorToken = autoAssignHijack.playerToken!;

        // Genuine Red reconnects with saved token -> succeeds
        const redReconnect = createClient(baseUrl, { transports: ['websocket'] });
        await new Promise<void>((r) => redReconnect.once('connect', () => r()));
        try {
          const reconnRes = await emitAsync<JoinRoomResponse>(
            redReconnect,
            'room:join',
            {
              roomCode: created.roomCode,
              playerName: 'Rakip',
              playerToken: redToken,
            }
          );
          expect(reconnRes.ok).toBe(true);
          expect(reconnRes.role).toBe('red');

          // Privilege escalation by Red (non-host) must fail across all host controls
          for (const [ev, payload] of [
            ['game:start', { roomCode: created.roomCode, playerToken: redToken }],
            ['game:pause', { roomCode: created.roomCode, playerToken: redToken }],
            ['game:undo', { roomCode: created.roomCode, playerToken: redToken }],
            ['game:rematch', { roomCode: created.roomCode, playerToken: redToken }],
            [
              'game:declare_winner',
              { roomCode: created.roomCode, winner: 'red', playerToken: redToken },
            ],
            [
              'room:update_settings',
              {
                roomCode: created.roomCode,
                settings: { startingBudget: 999 },
                playerToken: redToken,
              },
            ],
            [
              'room:update_names',
              {
                roomCode: created.roomCode,
                blueName: 'Hacked',
                playerToken: redToken,
              },
            ],
          ] as const) {
            const res = await emitAsync<SocketActionResponse>(redReconnect, ev, payload);
            expect(res.ok).toBe(false);
          }

          // Start legitimately as host
          const started = await emitAsync<SocketActionResponse>(
            blueSocket,
            'game:start',
            { roomCode: created.roomCode, playerToken: created.playerToken }
          );
          expect(started.ok).toBe(true);

          // Cross-team bid/pass spoofing & spectator action must fail
          const redSpoofBid = await emitAsync<SocketActionResponse>(
            redReconnect,
            'auction:bid',
            {
              roomCode: created.roomCode,
              team: 'blue',
              amount: 1,
              playerToken: redToken,
            }
          );
          expect(redSpoofBid.ok).toBe(false);

          const specBid = await emitAsync<SocketActionResponse>(
            attackerSocket,
            'auction:bid',
            {
              roomCode: created.roomCode,
              team: 'red',
              amount: 1,
              playerToken: spectatorToken,
            }
          );
          expect(specBid.ok).toBe(false);

          // Budget / negative amount tampering rejected
          const negativeBid = await emitAsync<SocketActionResponse>(
            blueSocket,
            'auction:bid',
            {
              roomCode: created.roomCode,
              team: 'blue',
              amount: -10,
              playerToken: created.playerToken,
            }
          );
          expect(negativeBid.ok).toBe(false);
        } finally {
          redReconnect.disconnect();
        }
      } finally {
        attackerSocket.disconnect();
      }
    } finally {
      blueSocket.disconnect();
      redSocket.disconnect();
    }
  });

  it('neutralizes SQL injection, LIKE wildcard flooding, and unbounded catalog dump requests', async () => {
    for (const payload of ["' OR 1=1 --", '%%%%%', '_____', '\\_%']) {
      const res = await fetch(
        `${baseUrl}/api/characters?q=${encodeURIComponent(payload)}`
      );
      expect(res.status).toBe(200);
      const data = (await res.json()) as {
        characters: Character[];
        total: number;
      };
      expect(data.characters).toHaveLength(0);
      expect(data.total).toBe(0);
    }

    // Request without limit cannot dump all 10,000 rows in one HTTP payload
    const unpagedRes = await fetch(`${baseUrl}/api/characters`);
    expect(unpagedRes.status).toBe(200);
    const unpaged = (await unpagedRes.json()) as {
      characters: Character[];
      total: number;
    };
    expect(unpaged.total).toBe(10000);
    expect(unpaged.characters.length).toBeLessThanOrEqual(200);
  });

  it('blocks SVG XSS with escaping + strict CSP, path traversal, SSRF URLs, polyglot uploads, and oversized JSON', async () => {
    const svgRes = await fetch(
      `${baseUrl}/api/portraits/preview.svg?name=${encodeURIComponent(
        '<script>alert(1)</script>'
      )}&accent=${encodeURIComponent('"><img/src=x>')}`
    );
    expect(svgRes.status).toBe(200);
    expect(svgRes.headers.get('content-security-policy')).toBe(
      "default-src 'none'; img-src data:; style-src 'unsafe-inline'"
    );
    expect(svgRes.headers.get('x-content-type-options')).toBe('nosniff');
    const svg = await svgRes.text();
    expect(svg).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(svg).not.toContain('<script>');
    expect(svg).not.toContain('<img/src=x>');

    // Path traversal & SSRF payloads blocked
    for (const badUrl of [
      '/api/portraits/../../etc.svg',
      '/uploads/evil.png?next=javascript:alert(1)',
      'javascript:alert(1)',
      'http://169.254.169.254/latest/meta-data/',
      'http://127.0.0.1:8080/secret.png',
      'http://192.168.1.1/router.png',
      'https://[::1]/local.png',
    ]) {
      const res = await fetch(`${externalAllowedUrl}/api/characters`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          categoryId: 'cat-tarihi-liderler',
          name: 'Kötü Amaçlı URL Testi',
          description: 'Engellenmeli',
          imageUrl: badUrl,
          basePrice: 1,
        }),
      });
      expect(res.status).toBe(400);
    }

    // Valid portrait local path succeeds cleanly
    const goodRes = await fetch(`${externalAllowedUrl}/api/characters`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        categoryId: 'cat-tarihi-liderler',
        name: 'Geçerli Yerel Kart',
        description: 'İzin verilmeli',
        imageUrl: '/api/portraits/char-valid-local-1.svg',
        basePrice: 2,
      }),
    });
    expect(goodRes.status).toBe(201);

    // Polyglot / SVG disguised as PNG upload rejected
    const spoofUpload = await fetch(`${baseUrl}/api/uploads`, {
      method: 'POST',
      headers: { 'Content-Type': 'image/png' },
      body: Buffer.from('<svg onload="alert(1)"></svg>'),
    });
    expect(spoofUpload.status).toBe(400);

    // Oversized JSON payload (> 64KB) rejected with 413
    const hugeBody = JSON.stringify({
      name: 'Oversized',
      description: 'A'.repeat(80 * 1024),
    });
    const bigRes = await fetch(`${baseUrl}/api/categories`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: hugeBody,
    });
    expect(bigRes.status).toBe(413);
  });

  it('rate-limits brute-force login attempts, rejects forged cookies, and hides recent games in public production mode', async () => {
    // 1. Login brute-force limiter & forged cookies
    const gateDir = mkdtempSync(join(tmpdir(), 'suaron-bruteforce-'));
    const gateBundle = await createSuaronServer({
      dbPath: join(gateDir, 'bf.db'),
      uploadsDir: join(gateDir, 'uploads'),
      accessPasscode: 'gizli-arena-2026',
      rateLimitMax: 3,
    });
    await new Promise<void>((resolve) => {
      gateBundle.httpServer.listen(0, '127.0.0.1', () => resolve());
    });
    const gateUrl = `http://127.0.0.1:${(gateBundle.httpServer.address() as AddressInfo).port}`;

    try {
      const forgedCats = await fetch(`${gateUrl}/api/categories`, {
        headers: { cookie: `${ACCESS_COOKIE_NAME}=9999999999.forged` },
      });
      expect(forgedCats.status).toBe(401);

      const forgedUploadStatic = await fetch(`${gateUrl}/uploads/test.png`, {
        headers: { cookie: `${ACCESS_COOKIE_NAME}=9999999999.forged` },
      });
      expect(forgedUploadStatic.status).toBe(401);

      // Notice accessLoginLimiter runs after apiLimiter; fresh rate limit on login check:
      const gfDir = mkdtempSync(join(tmpdir(), 'suaron-bf-clean-'));
      const bfBundle = await createSuaronServer({
        dbPath: join(gfDir, 'bf2.db'),
        uploadsDir: join(gfDir, 'uploads'),
        accessPasscode: 'gizli-arena-2026',
        rateLimitMax: 3,
      });
      await new Promise<void>((resolve) => {
        bfBundle.httpServer.listen(0, '127.0.0.1', () => resolve());
      });
      const bfUrl = `http://127.0.0.1:${(bfBundle.httpServer.address() as AddressInfo).port}`;
      try {
        for (let i = 0; i < 3; i += 1) {
          const attempt = await fetch(`${bfUrl}/api/access/login`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ passcode: `wrong-${i}` }),
          });
          expect(attempt.status).toBe(401);
        }
        const fourth = await fetch(`${bfUrl}/api/access/login`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ passcode: 'wrong-final' }),
        });
        expect(fourth.status).toBe(429);
      } finally {
        await bfBundle.close();
        rmSync(gfDir, { recursive: true, force: true });
      }
    } finally {
      await gateBundle.close();
      rmSync(gateDir, { recursive: true, force: true });
    }

    // 2. Public production mode without ACCESS_PASSCODE hides global recent games list
    const pubDir = mkdtempSync(join(tmpdir(), 'suaron-pub-priv-'));
    const pubBundle = await createSuaronServer({
      dbPath: join(pubDir, 'pub.db'),
      uploadsDir: join(pubDir, 'uploads'),
      isProduction: true,
      adminApiKey: 'test-prod-admin-key-1234567890',
      rateLimitMax: 500,
    });
    await new Promise<void>((resolve) => {
      pubBundle.httpServer.listen(0, '127.0.0.1', () => resolve());
    });
    const pubUrl = `http://127.0.0.1:${(pubBundle.httpServer.address() as AddressInfo).port}`;

    try {
      const catsRes = await fetch(`${pubUrl}/api/categories`);
      const { categories } = (await catsRes.json()) as { categories: Category[] };
      expect(categories.length).toBe(10);

      const createRes = await fetch(`${pubUrl}/api/rooms`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          categoryId: categories[0]!.id,
          mode: 'online',
          hostRole: 'blue',
          blueName: 'GizliMavi',
          redName: 'GizliKirmizi',
        }),
      });
      expect(createRes.status).toBe(201);

      const recentRes = await fetch(`${pubUrl}/api/games/recent`);
      expect(recentRes.status).toBe(200);
      const recentData = (await recentRes.json()) as {
        games: RecentGameSummary[];
      };
      expect(recentData.games).toEqual([]);
    } finally {
      await pubBundle.close();
      rmSync(pubDir, { recursive: true, force: true });
    }
  });
});
