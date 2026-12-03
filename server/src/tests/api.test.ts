import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { AddressInfo } from 'node:net';
import { io as createClient, type Socket } from 'socket.io-client';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type {
  Category,
  Character,
  ContentReportRecord,
  CreateRoomResponse,
  JoinRoomResponse,
  RecentGameSummary,
  ScenarioOption,
  SocketActionResponse,
} from '@suaron/shared';
import { createSuaronServer, type SuaronServerBundle } from '../app.ts';
import { RoomManager } from '../engine/roomManager.ts';
import { seedDatabaseIfEmpty } from '../db/seed.ts';
import { SqliteRepository } from '../db/sqliteAdapter.ts';

function emitAsync<T>(
  socket: Socket,
  event: string,
  payload?: unknown
): Promise<T> {
  return new Promise<T>((resolve) => {
    socket.emit(event, payload, (res: T) => resolve(res));
  });
}

describe('SUARON AUCTION REST API, Realtime Socket.IO & Production Security', () => {
  let bundle: SuaronServerBundle;
  let baseUrl: string;
  let tempDir: string;

  beforeAll(async () => {
    tempDir = mkdtempSync(join(tmpdir(), 'suaron-test-'));
    bundle = await createSuaronServer({
      dbPath: join(tempDir, 'test.db'),
      uploadsDir: join(tempDir, 'uploads'),
      rateLimitMax: 500,
    });

    await new Promise<void>((resolve) => {
      bundle.httpServer.listen(0, '127.0.0.1', () => resolve());
    });
    const addr = bundle.httpServer.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${addr.port}`;
  });

  afterAll(async () => {
    await bundle.close();
    rmSync(tempDir, { recursive: true, force: true });
  });

  it('seeds all 10 royalty-free categories, sets Helmet CSP headers, and serves SVG portraits', async () => {
    const res = await fetch(`${baseUrl}/api/categories`);
    expect(res.status).toBe(200);
    expect(res.headers.get('x-content-type-options')).toBe('nosniff');
    expect(res.headers.get('content-security-policy')).toContain("default-src 'self'");

    const data = (await res.json()) as { categories: Category[] };
    expect(data.categories.length).toBeGreaterThanOrEqual(10);

    const names = data.categories.map((c) => c.name);
    expect(names).toContain('Tarihi Liderler ve Dâhiler');
    expect(names).toContain('Antik Mitoloji');
    expect(names).toContain('Dünya Şehirleri');
    expect(names).toContain('Klasik Edebiyat (Kamu Malı)');
    expect(names).toContain('Uzay ve Kozmos');

    const leaderCat = data.categories.find(
      (c) => c.name === 'Tarihi Liderler ve Dâhiler'
    )!;
    const builtInTotal = data.categories.reduce(
      (sum, cat) => sum + (cat.characterCount ?? 0),
      0
    );
    expect(builtInTotal).toBe(10000);
    expect(leaderCat.characterCount).toBe(1000);

    const charsRes = await fetch(
      `${baseUrl}/api/characters?categoryId=${encodeURIComponent(leaderCat.id)}&limit=36&offset=0`
    );
    const charsData = (await charsRes.json()) as {
      characters: Character[];
      total: number;
    };
    expect(charsData.characters).toHaveLength(36);
    expect(charsData.total).toBe(1000);

    const scenariosRes = await fetch(
      `${baseUrl}/api/scenarios?categoryId=${encodeURIComponent(leaderCat.id)}`
    );
    expect(scenariosRes.status).toBe(200);
    const scenariosData = (await scenariosRes.json()) as {
      scenarios: ScenarioOption[];
    };
    expect(scenariosData.scenarios.length).toBeGreaterThanOrEqual(10);

    const firstChar = charsData.characters[0]!;
    const svgRes = await fetch(`${baseUrl}${firstChar.imageUrl}`);
    expect(svgRes.status).toBe(200);
    expect(svgRes.headers.get('content-type')).toContain('image/svg+xml');
    const svgText = await svgRes.text();
    expect(svgText).toContain('<svg');

    // Sports arena is athlete-based across disciplines
    const sportsCat = data.categories.find(
      (c) => c.id === 'cat-spor-arenasi'
    )!;
    expect(sportsCat.characterCount).toBe(1000);

    const footballRes = await fetch(
      `${baseUrl}/api/characters?categoryId=cat-spor-arenasi&q=futbol&limit=50`
    );
    const footballData = (await footballRes.json()) as {
      characters: Character[];
      total: number;
    };
    expect(footballData.total).toBeGreaterThanOrEqual(200);
    expect(footballData.characters).toHaveLength(50);
    expect(
      footballData.characters.some((c) => c.id === 'char-spor-arenasi-futbol')
    ).toBe(false);

    const messiRes = await fetch(
      `${baseUrl}/api/characters?categoryId=cat-spor-arenasi&q=Messi`
    );
    const messiData = (await messiRes.json()) as { characters: Character[] };
    expect(
      messiData.characters.some(
        (c) => c.id === 'char-spor-arenasi-lionel-messi'
      )
    ).toBe(true);

    const basketRes = await fetch(
      `${baseUrl}/api/characters?categoryId=cat-spor-arenasi&q=Jordan`
    );
    const basketData = (await basketRes.json()) as { characters: Character[] };
    expect(
      basketData.characters.some((c) => c.name === 'Michael Jordan')
    ).toBe(true);

    const tennisRes = await fetch(
      `${baseUrl}/api/characters?categoryId=cat-spor-arenasi&q=Federer`
    );
    const tennisData = (await tennisRes.json()) as { characters: Character[] };
    expect(
      tennisData.characters.some((c) => c.name === 'Roger Federer')
    ).toBe(true);
  });

  it('blocks external image URLs by default, allows safe CRUD + uploads, and stores content reports', async () => {
    const cat1Res = await fetch(`${baseUrl}/api/categories`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Özel Test Ligi',
        description: 'Test kategorisi',
        accentColor: '#2196F3',
        icon: '🔥',
      }),
    });
    expect(cat1Res.status).toBe(201);
    const { category: cat1 } = (await cat1Res.json()) as { category: Category };

    const cat2Res = await fetch(`${baseUrl}/api/categories`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'İkinci Test Ligi',
        description: 'Hedef kategori',
        accentColor: '#F44336',
        icon: '⚔️',
      }),
    });
    expect(cat2Res.status).toBe(201);
    const { category: cat2 } = (await cat2Res.json()) as { category: Category };

    // External URL blocked by default
    const blockedChar = await fetch(`${baseUrl}/api/characters`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        categoryId: cat1.id,
        name: 'Harici URL Kartı',
        description: 'Engellenmeli',
        imageUrl: 'https://evil.example/track.png',
        basePrice: 2,
      }),
    });
    expect(blockedChar.status).toBe(400);

    const charCreateRes = await fetch(`${baseUrl}/api/characters`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        categoryId: cat1.id,
        name: 'Özel Kahraman',
        description: 'Test açıklaması',
        imageUrl: '',
        basePrice: 4,
      }),
    });
    expect(charCreateRes.status).toBe(201);
    const { character } = (await charCreateRes.json()) as {
      character: Character;
    };
    expect(character.imageUrl).toContain('/api/portraits/');

    // Move character from cat1 to cat2
    const moveRes = await fetch(`${baseUrl}/api/characters/${character.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ categoryId: cat2.id, name: 'Taşınan Kahraman' }),
    });
    expect(moveRes.status).toBe(200);
    const moved = (await moveRes.json()) as { character: Character };
    expect(moved.character.categoryId).toBe(cat2.id);
    expect(moved.character.name).toBe('Taşınan Kahraman');

    // Valid PNG upload & invalid upload rejection
    const badUpload = await fetch(`${baseUrl}/api/uploads`, {
      method: 'POST',
      headers: { 'Content-Type': 'image/png' },
      body: Buffer.from('not-a-real-png-header'),
    });
    expect(badUpload.status).toBe(400);

    const pngHeader = Buffer.from([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
    ]);
    const goodUpload = await fetch(`${baseUrl}/api/uploads`, {
      method: 'POST',
      headers: { 'Content-Type': 'image/png' },
      body: pngHeader,
    });
    expect(goodUpload.status).toBe(201);
    const uploaded = (await goodUpload.json()) as { url: string };
    expect(uploaded.url.startsWith('/uploads/')).toBe(true);

    // Report creation
    const reportRes = await fetch(`${baseUrl}/api/reports`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        targetType: 'character',
        targetName: 'Taşınan Kahraman',
        reason: 'Telif / Marka İhlali İddiası',
        details: 'Deneme bildirimi',
      }),
    });
    expect(reportRes.status).toBe(201);
    const listReportsRes = await fetch(`${baseUrl}/api/reports`);
    expect(listReportsRes.status).toBe(200);
    const { reports } = (await listReportsRes.json()) as {
      reports: ContentReportRecord[];
    };
    expect(reports.length).toBeGreaterThanOrEqual(1);

    // Cleanup custom categories
    expect(
      (await fetch(`${baseUrl}/api/categories/${cat1.id}`, { method: 'DELETE' }))
        .status
    ).toBe(200);
    expect(
      (await fetch(`${baseUrl}/api/categories/${cat2.id}`, { method: 'DELETE' }))
        .status
    ).toBe(200);
  });

  it('runs a full realtime two-player online room, hides roomCode from recent games, and evicts idle rooms cleanly', async () => {
    const catsRes = await fetch(`${baseUrl}/api/categories`);
    const { categories } = (await catsRes.json()) as { categories: Category[] };
    const targetCategory = categories[0]!;

    const roomRes = await fetch(`${baseUrl}/api/rooms`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        categoryId: targetCategory.id,
        mode: 'online',
        hostRole: 'blue',
        blueName: 'Ahmet',
        redName: 'Mehmet',
        settings: {
          startingBudget: 20,
          characterLimit: 4,
          maxRosterSize: 2,
          equalSquadMode: true,
          turnRule: 'alternating',
          passRule: 'instant_award',
        },
      }),
    });
    expect(roomRes.status).toBe(201);
    const created = (await roomRes.json()) as CreateRoomResponse;
    expect(created.roomCode).toHaveLength(6);
    expect(created.state.status).toBe('lobby');
    expect(created.state.settings.currencySymbol).toBe('CR');

    // Privacy: public recent games list MUST NOT leak private roomCode
    const recentRes = await fetch(`${baseUrl}/api/games/recent`);
    const { games } = (await recentRes.json()) as { games: RecentGameSummary[] };
    expect(games.length).toBeGreaterThanOrEqual(1);
    expect(games[0]?.roomCode).toBeUndefined();

    const blueSocket = createClient(baseUrl, { transports: ['websocket'] });
    const redSocket = createClient(baseUrl, { transports: ['websocket'] });

    await Promise.all([
      new Promise<void>((r) => blueSocket.once('connect', () => r())),
      new Promise<void>((r) => redSocket.once('connect', () => r())),
    ]);

    try {
      const joinBlue = await emitAsync<JoinRoomResponse>(
        blueSocket,
        'room:join',
        {
          roomCode: created.roomCode,
          playerName: 'Ahmet',
          preferredRole: 'blue',
          playerToken: created.playerToken,
        }
      );
      expect(joinBlue.ok).toBe(true);
      expect(joinBlue.role).toBe('blue');

      const joinRed = await emitAsync<JoinRoomResponse>(
        redSocket,
        'room:join',
        {
          roomCode: created.roomCode,
          playerName: 'Mehmet',
          preferredRole: 'red',
        }
      );
      expect(joinRed.ok).toBe(true);
      expect(joinRed.role).toBe('red');
      const redToken = joinRed.playerToken!;

      // Host starts game
      const startRes = await emitAsync<SocketActionResponse>(
        blueSocket,
        'game:start',
        { roomCode: created.roomCode, playerToken: created.playerToken }
      );
      expect(startRes.ok).toBe(true);
      expect(startRes.state?.status).toBe('active');

      // Blue bids 3
      const bid1 = await emitAsync<SocketActionResponse>(
        blueSocket,
        'auction:bid',
        {
          roomCode: created.roomCode,
          team: 'blue',
          amount: 3,
          playerToken: created.playerToken,
        }
      );
      expect(bid1.ok).toBe(true);
      expect(bid1.state?.currentBid).toBe(3);

      // Blue cannot bid for Red in online mode!
      const spoofBid = await emitAsync<SocketActionResponse>(
        blueSocket,
        'auction:bid',
        {
          roomCode: created.roomCode,
          team: 'red',
          amount: 4,
          playerToken: created.playerToken,
        }
      );
      expect(spoofBid.ok).toBe(false);

      // Red disconnects and reconnects with saved token
      redSocket.disconnect();
      await new Promise((r) => setTimeout(r, 80));

      const redSocketReconnected = createClient(baseUrl, {
        transports: ['websocket'],
      });
      await new Promise<void>((r) =>
        redSocketReconnected.once('connect', () => r())
      );

      try {
        const rejoinRed = await emitAsync<JoinRoomResponse>(
          redSocketReconnected,
          'room:join',
          {
            roomCode: created.roomCode,
            playerName: 'Mehmet',
            playerToken: redToken,
          }
        );
        expect(rejoinRed.ok).toBe(true);
        expect(rejoinRed.role).toBe('red');
        expect(rejoinRed.state?.currentBid).toBe(3);

        // Red passes -> Blue wins card 1 for 3 CR
        const passRes = await emitAsync<SocketActionResponse>(
          redSocketReconnected,
          'auction:pass',
          {
            roomCode: created.roomCode,
            team: 'red',
            playerToken: redToken,
          }
        );
        expect(passRes.ok).toBe(true);
        expect(passRes.state?.players.blue.remainingBudget).toBe(17);
        expect(passRes.state?.players.blue.roster).toHaveLength(1);

        // Host undoes the pass/sale -> returns to active round 0 with bid 3 CR
        const undoRes = await emitAsync<SocketActionResponse>(
          blueSocket,
          'game:undo',
          {
            roomCode: created.roomCode,
            playerToken: created.playerToken,
          }
        );
        expect(undoRes.ok).toBe(true);
        expect(undoRes.state?.players.blue.remainingBudget).toBe(20);
        expect(undoRes.state?.currentRoundIndex).toBe(0);

        // Host starts a rematch in the same room
        const rematchRes = await emitAsync<SocketActionResponse>(
          blueSocket,
          'game:rematch',
          {
            roomCode: created.roomCode,
            playerToken: created.playerToken,
          }
        );
        expect(rematchRes.ok).toBe(true);
        expect(rematchRes.state?.status).toBe('active');
        expect(rematchRes.state?.players.blue.remainingBudget).toBe(20);
        expect(rematchRes.state?.players.red.remainingBudget).toBe(20);
        expect(rematchRes.state?.currentRoundIndex).toBe(0);

        // RAM eviction & seamless reload from SQLite
        const evictedCount = bundle.roomManager.evictInactiveRooms(0);
        expect(evictedCount).toBeGreaterThanOrEqual(1);
        expect(bundle.roomManager.getCachedRoomCount()).toBe(0);
        const reloaded = await bundle.roomManager.getRoomSnapshot(created.roomCode);
        expect(reloaded?.state.roomCode).toBe(created.roomCode);
        expect(bundle.roomManager.getCachedRoomCount()).toBe(1);
      } finally {
        redSocketReconnected.disconnect();
      }
    } finally {
      blueSocket.disconnect();
      redSocket.disconnect();
    }
  });

  it('enforces admin API key, fail-closed production mode, and HTTP rate limiting', async () => {
    const secDir = mkdtempSync(join(tmpdir(), 'suaron-sec-'));
    const secured = await createSuaronServer({
      dbPath: join(secDir, 'sec.db'),
      uploadsDir: join(secDir, 'uploads'),
      adminApiKey: 'super-secret-production-admin-key-1234',
      isProduction: true,
      rateLimitMax: 4,
    });

    await new Promise<void>((resolve) => {
      secured.httpServer.listen(0, '127.0.0.1', () => resolve());
    });
    const addr = secured.httpServer.address() as AddressInfo;
    const secUrl = `http://127.0.0.1:${addr.port}`;

    try {
      // 1. Unauthenticated write -> 401
      const unauthRes = await fetch(`${secUrl}/api/categories`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'Yetkisiz Deneme' }),
      });
      expect(unauthRes.status).toBe(401);

      // 2. Authorized write -> 201
      const authRes = await fetch(`${secUrl}/api/categories`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-admin-key': 'super-secret-production-admin-key-1234',
        },
        body: JSON.stringify({ name: 'Yetkili Özel Paket' }),
      });
      expect(authRes.status).toBe(201);

      // 3. Rate limit triggers 429 after max=4
      await fetch(`${secUrl}/api/health`);
      await fetch(`${secUrl}/api/health`);
      const limitedRes = await fetch(`${secUrl}/api/health`);
      expect(limitedRes.status).toBe(429);
    } finally {
      await secured.close();
      rmSync(secDir, { recursive: true, force: true });
    }

    // Production without ADMIN_API_KEY must fail-closed with 403
    const prodNoKeyDir = mkdtempSync(join(tmpdir(), 'suaron-failclosed-'));
    const failClosed = await createSuaronServer({
      dbPath: join(prodNoKeyDir, 'fc.db'),
      uploadsDir: join(prodNoKeyDir, 'uploads'),
      adminApiKey: '',
      isProduction: true,
    });
    await new Promise<void>((resolve) => {
      failClosed.httpServer.listen(0, '127.0.0.1', () => resolve());
    });
    const fcAddr = failClosed.httpServer.address() as AddressInfo;
    try {
      const fcRes = await fetch(
        `http://127.0.0.1:${fcAddr.port}/api/categories`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name: 'Anahtarsız Üretim' }),
        }
      );
      expect(fcRes.status).toBe(403);
    } finally {
      await failClosed.close();
      rmSync(prodNoKeyDir, { recursive: true, force: true });
    }
  });

  it('upgrades legacy partial DB cleanly without duplicates and avoids repeating cards/scenarios across matches', async () => {
    const legacyDir = mkdtempSync(join(tmpdir(), 'suaron-upgrade-'));
    const repo = new SqliteRepository(join(legacyDir, 'legacy.db'));
    await repo.init();

    try {
      await repo.createCategory({
        id: 'cat-tarihi-liderler',
        slug: 'tarihi-liderler',
        name: 'Tarihi Liderler ve Dâhiler',
        description: 'Eski kayıt',
        accentColor: '#EAB308',
        icon: '🏛️',
        isCustom: false,
      });
      await repo.createCharacter({
        id: 'char-tarihi-liderler-ataturk',
        categoryId: 'cat-tarihi-liderler',
        name: 'Mustafa Kemal Atatürk',
        description: 'Kullanıcı özel açıklaması korunmalı',
        imageUrl: '/api/portraits/char-tarihi-liderler-ataturk.svg',
        basePrice: 5,
      });

      await repo.createCategory({
        id: 'cat-spor-arenasi',
        slug: 'spor-arenasi',
        name: 'Spor Arenası',
        description: 'Eski branş açıklaması',
        accentColor: '#10B981',
        icon: '🏆',
        isCustom: false,
      });
      await repo.createCharacter({
        id: 'char-spor-arenasi-futbol',
        categoryId: 'cat-spor-arenasi',
        name: 'Futbol',
        description: 'Eski branş kartı',
        imageUrl: '/api/portraits/char-spor-arenasi-futbol.svg',
        basePrice: 5,
      });
      await repo.createCharacter({
        id: 'char-custom-user-1',
        categoryId: 'cat-spor-arenasi',
        name: 'Kullanıcının Özel Sporcusu',
        description: 'Kullanıcı eklediği kart silinmemeli',
        imageUrl: '/api/portraits/char-custom-user-1.svg',
        basePrice: 4,
      });

      await seedDatabaseIfEmpty(repo);

      const totalLeaders = await repo.countCharacters('cat-tarihi-liderler');
      expect(totalLeaders).toBe(1000);

      const totalSports = await repo.countCharacters('cat-spor-arenasi');
      expect(totalSports).toBe(1001);
      expect(await repo.getCharacterById('char-spor-arenasi-futbol')).toBeNull();
      expect(
        await repo.getCharacterById('char-spor-arenasi-lionel-messi')
      ).not.toBeNull();
      expect(
        await repo.getCharacterById('char-custom-user-1')
      ).not.toBeNull();

      const preserved = await repo.getCharacterById(
        'char-tarihi-liderler-ataturk'
      );
      expect(preserved?.description).toBe(
        'Kullanıcı özel açıklaması korunmalı'
      );

      const rm = new RoomManager(repo);
      try {
        const room1 = await rm.createRoom({
          categoryId: 'cat-tarihi-liderler',
          mode: 'local',
          hostRole: 'host',
          blueName: 'Mavi',
          redName: 'Kırmızı',
        });
        const snap1 = await repo.getGameByCode(room1.roomCode);
        const ids1 = new Set(snap1!.deck.map((c) => c.id));
        expect(ids1.size).toBe(10);
        expect(room1.state.scenarioTitle).toBeTruthy();

        const room2 = await rm.createRoom({
          categoryId: 'cat-tarihi-liderler',
          mode: 'local',
          hostRole: 'host',
          blueName: 'Mavi',
          redName: 'Kırmızı',
        });
        const snap2 = await repo.getGameByCode(room2.roomCode);
        const ids2 = new Set(snap2!.deck.map((c) => c.id));
        expect(ids2.size).toBe(10);
        expect([...ids2].some((id) => ids1.has(id))).toBe(false);

        const rematchRes = await rm.rematch(room2.roomCode, room2.playerToken);
        expect(rematchRes.ok).toBe(true);
        const snap3 = await repo.getGameByCode(room2.roomCode);
        const ids3 = snap3!.deck.map((c) => c.id);
        expect(ids3.some((id) => ids1.has(id) || ids2.has(id))).toBe(false);
        expect(rematchRes.state?.scenarioTitle).not.toBe(
          room2.state.scenarioTitle
        );
      } finally {
        rm.disposeAllTimers();
      }
    } finally {
      await repo.close();
      rmSync(legacyDir, { recursive: true, force: true });
    }
  });
});
