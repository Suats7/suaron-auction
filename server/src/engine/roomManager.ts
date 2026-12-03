import {
  createHash,
  randomInt,
  randomUUID,
  timingSafeEqual,
} from 'node:crypto';
import type {
  AuctionRoomState,
  Character,
  CreateRoomResponse,
  GameMode,
  GameSettings,
  GameSummaryStats,
  HostRoleMode,
  JoinRoomResponse,
  ParticipantRole,
  PersistedRoomSnapshot,
  SocketActionResponse,
  TeamId,
} from '@suaron/shared';
import type { IRepository } from '../db/repository.ts';
import {
  listScenariosForCategory,
  pickRandomScenario,
} from '../db/scenarios.ts';
import type { PortraitResolver } from '../services/portraitResolver.ts';
import {
  computeGameSummary,
  createInitialSession,
  declareWinner,
  finalizeCurrentRound,
  fromPersistedSnapshot,
  pauseGame,
  placeBid,
  passTurn,
  resumeGame,
  startGameSession,
  toPersistedSnapshot,
  undoLastAction,
  updatePlayerNames,
  updateSessionSettings,
  type EngineResult,
  type EngineSession,
} from './auctionEngine.ts';

const ROOM_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const MAX_ACTIVE_ROOMS = 500;
const DEFAULT_ROOM_IDLE_MS = 2 * 60 * 60 * 1000;
const MAX_RECENT_CARDS_PER_CATEGORY = 500;

function safeTokenEqual(a?: string | null, b?: string | null): boolean {
  if (!a || !b) return false;
  const hashA = createHash('sha256').update(a, 'utf8').digest();
  const hashB = createHash('sha256').update(b, 'utf8').digest();
  return timingSafeEqual(hashA, hashB);
}

interface ManagedRoom {
  session: EngineSession;
  playerTokens: PersistedRoomSnapshot['playerTokens'];
  timerHandle: ReturnType<typeof setTimeout> | null;
  lastActivityAt: number;
}

export type RoomStateBroadcastListener = (
  roomCode: string,
  state: AuctionRoomState,
  summary: GameSummaryStats
) => void;

export class RoomManager {
  private readonly rooms = new Map<string, ManagedRoom>();
  private readonly recentCardsByCategory = new Map<string, string[]>();
  private readonly repo: IRepository;
  private readonly portraitResolver?: PortraitResolver;
  private onRoomUpdate?: RoomStateBroadcastListener;
  private readonly evictionInterval: ReturnType<typeof setInterval>;

  constructor(repo: IRepository, portraitResolver?: PortraitResolver) {
    this.repo = repo;
    this.portraitResolver = portraitResolver;
    this.evictionInterval = setInterval(() => {
      this.evictInactiveRooms();
    }, 10 * 60 * 1000);
    this.evictionInterval.unref();
  }

  private getRecentCharacterSet(categoryId: string): Set<string> {
    return new Set(this.recentCardsByCategory.get(categoryId) ?? []);
  }

  private recordPlayedDeck(
    categoryId: string,
    deck: Character[],
    poolSize: number
  ): void {
    const existing = this.recentCardsByCategory.get(categoryId) ?? [];
    const seen = new Set(existing);
    for (const card of deck) {
      if (!seen.has(card.id)) {
        existing.push(card.id);
        seen.add(card.id);
      }
    }
    const maxTrack = Math.min(
      MAX_RECENT_CARDS_PER_CATEGORY,
      Math.max(deck.length, poolSize)
    );
    // Reset older half once nearly the whole pool has been visited so cycles stay fresh.
    if (existing.length >= Math.max(1, poolSize - deck.length)) {
      const keepCount = Math.floor(existing.length / 2);
      this.recentCardsByCategory.set(
        categoryId,
        keepCount > 0 ? existing.slice(-keepCount) : []
      );
      return;
    }
    if (existing.length > maxTrack) {
      this.recentCardsByCategory.set(
        categoryId,
        existing.slice(existing.length - maxTrack)
      );
      return;
    }
    this.recentCardsByCategory.set(categoryId, existing);
  }

  getCachedRoomCount(): number {
    return this.rooms.size;
  }

  evictInactiveRooms(maxIdleMs = DEFAULT_ROOM_IDLE_MS): number {
    const cutoff = Date.now() - maxIdleMs;
    let evicted = 0;
    for (const [code, room] of this.rooms.entries()) {
      if (room.lastActivityAt <= cutoff) {
        this.clearTimer(room);
        this.rooms.delete(code);
        evicted += 1;
      }
    }
    return evicted;
  }

  setUpdateListener(listener: RoomStateBroadcastListener): void {
    this.onRoomUpdate = listener;
  }

  private async generateUniqueRoomCode(): Promise<string> {
    for (let attempt = 0; attempt < 25; attempt += 1) {
      let code = '';
      for (let i = 0; i < 6; i += 1) {
        code += ROOM_ALPHABET[randomInt(ROOM_ALPHABET.length)] ?? 'A';
      }
      if (!this.rooms.has(code)) {
        const existing = await this.repo.getGameByCode(code);
        if (!existing) return code;
      }
    }
    return randomUUID().slice(0, 6).toUpperCase();
  }

  private clearTimer(room: ManagedRoom): void {
    if (room.timerHandle) {
      clearTimeout(room.timerHandle);
      room.timerHandle = null;
    }
  }

  private syncRoundTimer(room: ManagedRoom): void {
    this.clearTimer(room);
    const { state } = room.session;
    if (state.status !== 'active' || !state.timerEndsAt) {
      return;
    }
    const remainingMs = new Date(state.timerEndsAt).getTime() - Date.now();
    const delayMs = Math.max(50, remainingMs);
    const roomCode = state.roomCode;
    const expectedRound = state.currentRoundIndex;
    const expectedEndsAt = state.timerEndsAt;

    room.timerHandle = setTimeout(() => {
      void this.handleTimerExpired(roomCode, expectedRound, expectedEndsAt);
    }, delayMs);
  }

  private async handleTimerExpired(
    roomCode: string,
    expectedRound: number,
    expectedEndsAt: string
  ): Promise<void> {
    const room = this.rooms.get(roomCode);
    if (!room) return;
    const { state } = room.session;
    if (
      state.status !== 'active' ||
      state.currentRoundIndex !== expectedRound ||
      state.timerEndsAt !== expectedEndsAt
    ) {
      return;
    }

    const result = finalizeCurrentRound(room.session);
    if (!result.ok) return;

    await this.persistAndNotify(room, result);
  }

  private async persistAndNotify(
    room: ManagedRoom,
    result?: EngineResult
  ): Promise<void> {
    room.lastActivityAt = Date.now();
    const snapshot = toPersistedSnapshot(room.session, room.playerTokens);
    await this.repo.saveGame(snapshot);

    if (result?.event) {
      await this.repo.appendAuctionEvent({
        id: randomUUID(),
        gameId: room.session.state.gameId,
        roundIndex: result.event.roundIndex,
        eventType: result.event.type,
        actor: result.event.actor,
        amount: result.event.amount,
        payload: result.event.payload,
        createdAt: new Date().toISOString(),
      });
    }

    this.syncRoundTimer(room);
    const summary = computeGameSummary(room.session.state);
    this.onRoomUpdate?.(room.session.state.roomCode, room.session.state, summary);
  }

  async getManagedRoom(roomCode: string): Promise<ManagedRoom | null> {
    const normalized = roomCode.trim().toUpperCase();
    const cached = this.rooms.get(normalized);
    if (cached) {
      cached.lastActivityAt = Date.now();
      return cached;
    }

    const persisted = await this.repo.getGameByCode(normalized);
    if (!persisted) return null;

    if (this.rooms.size >= MAX_ACTIVE_ROOMS) {
      this.evictInactiveRooms(30 * 60 * 1000);
    }

    const session = fromPersistedSnapshot(persisted);
    const managed: ManagedRoom = {
      session,
      playerTokens: { ...persisted.playerTokens },
      timerHandle: null,
      lastActivityAt: Date.now(),
    };
    this.rooms.set(normalized, managed);
    this.syncRoundTimer(managed);
    return managed;
  }

  async getRoomSnapshot(roomCode: string): Promise<{
    state: AuctionRoomState;
    summary: GameSummaryStats;
  } | null> {
    const room = await this.getManagedRoom(roomCode);
    if (!room) return null;
    return {
      state: room.session.state,
      summary: computeGameSummary(room.session.state),
    };
  }

  async createRoom(params: {
    categoryId: string;
    mode: GameMode;
    hostRole: HostRoleMode;
    blueName: string;
    redName: string;
    scenarioTitle?: string;
    scenarioDescription?: string;
    settings?: Partial<GameSettings>;
  }): Promise<CreateRoomResponse> {
    const category = await this.repo.getCategoryById(params.categoryId);
    if (!category) {
      throw new Error('Seçilen kategori bulunamadı.');
    }
    const characters = await this.repo.listCharacters(category.id);
    if (characters.length === 0) {
      throw new Error(
        `"${category.name}" kategorisinde henüz karakter yok. Önce karakter ekleyin.`
      );
    }

    if (this.rooms.size >= MAX_ACTIVE_ROOMS) {
      this.evictInactiveRooms(30 * 60 * 1000);
      if (this.rooms.size >= MAX_ACTIVE_ROOMS) {
        throw new Error(
          'Sunucu şu anda maksimum aktif oda kapasitesine ulaştı. Lütfen kısa süre sonra tekrar deneyin.'
        );
      }
    }

    const customTitle = params.scenarioTitle?.trim();
    const matchedScenario = customTitle
      ? listScenariosForCategory(category.slug).find(
          (s) => s.title === customTitle
        )
      : undefined;
    const chosenScenario = customTitle
      ? {
          title: customTitle,
          description:
            params.scenarioDescription?.trim() ||
            matchedScenario?.description ||
            `${category.name} kategorisinde özel maç senaryosu.`,
        }
      : pickRandomScenario(category.slug);

    const roomCode = await this.generateUniqueRoomCode();
    const gameId = randomUUID();
    const hostToken = randomUUID();
    const blueToken =
      params.mode === 'online' && params.hostRole === 'blue' ? hostToken : null;

    const session = createInitialSession({
      gameId,
      roomCode,
      mode: params.mode,
      hostRole: params.hostRole,
      categoryId: category.id,
      categoryName: category.name,
      scenarioTitle: chosenScenario.title,
      scenarioDescription: chosenScenario.description,
      blueName: params.blueName,
      redName: params.redName,
      characters,
      recentCharacterIds: this.getRecentCharacterSet(category.id),
      settings: params.settings,
    });
    this.recordPlayedDeck(category.id, session.deck, characters.length);
    this.portraitResolver?.prefetchCharacters(session.deck, category.slug);

    const room: ManagedRoom = {
      session,
      playerTokens: {
        blue: blueToken,
        red: null,
        host: hostToken,
      },
      timerHandle: null,
      lastActivityAt: Date.now(),
    };

    this.rooms.set(roomCode, room);
    await this.persistAndNotify(room);

    const role: ParticipantRole =
      params.mode === 'local'
        ? 'host'
        : params.hostRole === 'blue'
          ? 'blue'
          : 'host';

    return {
      roomCode,
      playerToken: hostToken,
      role,
      state: session.state,
      summary: computeGameSummary(session.state),
    };
  }

  async joinRoom(params: {
    roomCode: string;
    playerName: string;
    preferredRole?: ParticipantRole;
    playerToken?: string;
  }): Promise<JoinRoomResponse> {
    const room = await this.getManagedRoom(params.roomCode);
    if (!room) {
      return { ok: false, error: 'Oda bulunamadı. Oda kodunu kontrol edin.' };
    }

    const { session, playerTokens } = room;
    const { state } = session;
    const cleanName = params.playerName.trim();

    // 1. Token-based reconnect preserves exact previous role.
    if (params.playerToken) {
      if (safeTokenEqual(params.playerToken, playerTokens.blue)) {
        state.players.blue.connected = true;
        if (cleanName) state.players.blue.name = cleanName;
        state.updatedAt = new Date().toISOString();
        await this.persistAndNotify(room);
        return {
          ok: true,
          role: 'blue',
          playerToken: params.playerToken,
          state,
          summary: computeGameSummary(state),
        };
      }
      if (safeTokenEqual(params.playerToken, playerTokens.red)) {
        state.players.red.connected = true;
        if (cleanName) state.players.red.name = cleanName;
        state.updatedAt = new Date().toISOString();
        await this.persistAndNotify(room);
        return {
          ok: true,
          role: 'red',
          playerToken: params.playerToken,
          state,
          summary: computeGameSummary(state),
        };
      }
      if (safeTokenEqual(params.playerToken, playerTokens.host)) {
        state.updatedAt = new Date().toISOString();
        await this.persistAndNotify(room);
        return {
          ok: true,
          role: 'host',
          playerToken: params.playerToken,
          state,
          summary: computeGameSummary(state),
        };
      }
    }

    // Local rooms allow connecting as spectator or rejoining with host token above.
    if (state.mode === 'local') {
      return {
        ok: true,
        role: 'spectator',
        playerToken: randomUUID(),
        state,
        summary: computeGameSummary(state),
      };
    }

    // 2. Assign requested or unclaimed online slot (never allow hijacking a claimed seat).
    let assignedRole: ParticipantRole = 'spectator';
    const wantRole = params.preferredRole;

    if (wantRole === 'spectator') {
      assignedRole = 'spectator';
    } else if (wantRole === 'blue') {
      if (playerTokens.blue !== null) {
        return {
          ok: false,
          error: 'Mavi Takım koltuğu zaten başka bir oyuncu tarafından alınmış.',
        };
      }
      assignedRole = 'blue';
    } else if (wantRole === 'red') {
      if (playerTokens.red !== null) {
        return {
          ok: false,
          error: 'Kırmızı Takım koltuğu zaten başka bir oyuncu tarafından alınmış.',
        };
      }
      assignedRole = 'red';
    } else {
      // Auto-assign first unclaimed player slot; disconnected seats stay reserved for token holders.
      if (playerTokens.blue === null) {
        assignedRole = 'blue';
      } else if (playerTokens.red === null) {
        assignedRole = 'red';
      } else {
        assignedRole = 'spectator';
      }
    }

    const issuedToken = randomUUID();
    if (assignedRole === 'blue') {
      playerTokens.blue = issuedToken;
      state.players.blue.connected = true;
      if (cleanName) state.players.blue.name = cleanName;
      state.activityLog = [
        {
          id: randomUUID(),
          type: 'player_joined' as const,
          message: `${state.players.blue.name} (Mavi Takım) odaya katıldı.`,
          actor: 'blue' as const,
          createdAt: new Date().toISOString(),
        },
        ...state.activityLog,
      ].slice(0, 80);
    } else if (assignedRole === 'red') {
      playerTokens.red = issuedToken;
      state.players.red.connected = true;
      if (cleanName) state.players.red.name = cleanName;
      state.activityLog = [
        {
          id: randomUUID(),
          type: 'player_joined' as const,
          message: `${state.players.red.name} (Kırmızı Takım) odaya katıldı.`,
          actor: 'red' as const,
          createdAt: new Date().toISOString(),
        },
        ...state.activityLog,
      ].slice(0, 80);
    }

    state.updatedAt = new Date().toISOString();
    await this.persistAndNotify(room);

    return {
      ok: true,
      role: assignedRole,
      playerToken: issuedToken,
      state,
      summary: computeGameSummary(state),
    };
  }

  async markDisconnected(roomCode: string, role: ParticipantRole): Promise<void> {
    const room = this.rooms.get(roomCode.toUpperCase());
    if (!room) return;
    if (room.session.state.mode !== 'online') return;
    if (role !== 'blue' && role !== 'red') return;

    room.session.state.players[role].connected = false;
    room.session.state.updatedAt = new Date().toISOString();
    room.session.state.activityLog = [
      {
        id: randomUUID(),
        type: 'player_disconnected' as const,
        message: `${room.session.state.players[role].name} bağlantısı kesildi. Yeniden bağlanması bekleniyor...`,
        actor: role,
        createdAt: new Date().toISOString(),
      },
      ...room.session.state.activityLog,
    ].slice(0, 80);

    await this.persistAndNotify(room);
  }

  private isHost(room: ManagedRoom, token?: string): boolean {
    return safeTokenEqual(token, room.playerTokens.host);
  }

  private canControlTeam(
    room: ManagedRoom,
    team: TeamId,
    token?: string
  ): boolean {
    if (room.session.state.mode === 'local') {
      return this.isHost(room, token);
    }
    // In online mode, enforce strict team ownership so Blue cannot bid for Red.
    return safeTokenEqual(token, room.playerTokens[team]);
  }

  async startGame(
    roomCode: string,
    playerToken?: string
  ): Promise<SocketActionResponse> {
    const room = await this.getManagedRoom(roomCode);
    if (!room) return { ok: false, error: 'Oda bulunamadı.' };
    if (!this.isHost(room, playerToken)) {
      return { ok: false, error: 'Oyunu yalnızca oda yöneticisi başlatabilir.' };
    }
    const result = startGameSession(room.session);
    if (!result.ok) return { ok: false, error: result.error };
    await this.persistAndNotify(room, result);
    return {
      ok: true,
      state: room.session.state,
      summary: computeGameSummary(room.session.state),
    };
  }

  async bid(
    roomCode: string,
    team: TeamId,
    amount: number,
    playerToken?: string
  ): Promise<SocketActionResponse> {
    const room = await this.getManagedRoom(roomCode);
    if (!room) return { ok: false, error: 'Oda bulunamadı.' };
    if (!this.canControlTeam(room, team, playerToken)) {
      return {
        ok: false,
        error: 'Yalnızca kendi takımınız adına teklif verebilirsiniz.',
      };
    }

    const result = placeBid(room.session, team, amount);
    if (!result.ok) return { ok: false, error: result.error };
    await this.persistAndNotify(room, result);
    return {
      ok: true,
      state: room.session.state,
      summary: computeGameSummary(room.session.state),
    };
  }

  async pass(
    roomCode: string,
    team: TeamId,
    playerToken?: string
  ): Promise<SocketActionResponse> {
    const room = await this.getManagedRoom(roomCode);
    if (!room) return { ok: false, error: 'Oda bulunamadı.' };
    if (!this.canControlTeam(room, team, playerToken)) {
      return {
        ok: false,
        error: 'Yalnızca kendi takımınız adına pas geçebilirsiniz.',
      };
    }

    const result = passTurn(room.session, team);
    if (!result.ok) return { ok: false, error: result.error };
    await this.persistAndNotify(room, result);
    return {
      ok: true,
      state: room.session.state,
      summary: computeGameSummary(room.session.state),
    };
  }

  async finalizeRound(
    roomCode: string,
    playerToken?: string
  ): Promise<SocketActionResponse> {
    const room = await this.getManagedRoom(roomCode);
    if (!room) return { ok: false, error: 'Oda bulunamadı.' };
    if (!this.isHost(room, playerToken)) {
      return {
        ok: false,
        error: 'Açık artırmayı yalnızca oda yöneticisi tamamlayabilir.',
      };
    }

    const result = finalizeCurrentRound(room.session);
    if (!result.ok) return { ok: false, error: result.error };
    await this.persistAndNotify(room, result);
    return {
      ok: true,
      state: room.session.state,
      summary: computeGameSummary(room.session.state),
    };
  }

  async pause(
    roomCode: string,
    playerToken?: string
  ): Promise<SocketActionResponse> {
    const room = await this.getManagedRoom(roomCode);
    if (!room) return { ok: false, error: 'Oda bulunamadı.' };
    if (!this.isHost(room, playerToken)) {
      return { ok: false, error: 'Oyunu yalnızca yönetici duraklatabilir.' };
    }

    const result = pauseGame(room.session);
    if (!result.ok) return { ok: false, error: result.error };
    await this.persistAndNotify(room, result);
    return {
      ok: true,
      state: room.session.state,
      summary: computeGameSummary(room.session.state),
    };
  }

  async resume(
    roomCode: string,
    playerToken?: string
  ): Promise<SocketActionResponse> {
    const room = await this.getManagedRoom(roomCode);
    if (!room) return { ok: false, error: 'Oda bulunamadı.' };
    if (!this.isHost(room, playerToken)) {
      return { ok: false, error: 'Oyunu yalnızca yönetici devam ettirebilir.' };
    }

    const result = resumeGame(room.session);
    if (!result.ok) return { ok: false, error: result.error };
    await this.persistAndNotify(room, result);
    return {
      ok: true,
      state: room.session.state,
      summary: computeGameSummary(room.session.state),
    };
  }

  async undo(
    roomCode: string,
    playerToken?: string
  ): Promise<SocketActionResponse> {
    const room = await this.getManagedRoom(roomCode);
    if (!room) return { ok: false, error: 'Oda bulunamadı.' };
    if (!this.isHost(room, playerToken)) {
      return {
        ok: false,
        error: 'Geri alma işlemini yalnızca yönetici yapabilir.',
      };
    }

    const result = undoLastAction(room.session);
    if (!result.ok) return { ok: false, error: result.error };
    await this.persistAndNotify(room, result);
    return {
      ok: true,
      state: room.session.state,
      summary: computeGameSummary(room.session.state),
    };
  }

  async updateSettings(
    roomCode: string,
    partial: Partial<GameSettings>,
    playerToken?: string
  ): Promise<SocketActionResponse> {
    const room = await this.getManagedRoom(roomCode);
    if (!room) return { ok: false, error: 'Oda bulunamadı.' };
    if (!this.isHost(room, playerToken)) {
      return {
        ok: false,
        error: 'Oyun ayarlarını yalnızca yönetici değiştirebilir.',
      };
    }

    const result = updateSessionSettings(room.session, partial);
    if (!result.ok) return { ok: false, error: result.error };
    await this.persistAndNotify(room, result);
    return {
      ok: true,
      state: room.session.state,
      summary: computeGameSummary(room.session.state),
    };
  }

  async updateNames(
    roomCode: string,
    names: { blueName?: string; redName?: string },
    playerToken?: string
  ): Promise<SocketActionResponse> {
    const room = await this.getManagedRoom(roomCode);
    if (!room) return { ok: false, error: 'Oda bulunamadı.' };
    if (!this.isHost(room, playerToken)) {
      return {
        ok: false,
        error: 'Takım adlarını yalnızca yönetici düzenleyebilir.',
      };
    }

    updatePlayerNames(room.session, names);
    await this.persistAndNotify(room);
    return {
      ok: true,
      state: room.session.state,
      summary: computeGameSummary(room.session.state),
    };
  }

  async declareWinner(
    roomCode: string,
    winner: TeamId | 'draw',
    reason: string | undefined,
    playerToken?: string
  ): Promise<SocketActionResponse> {
    const room = await this.getManagedRoom(roomCode);
    if (!room) return { ok: false, error: 'Oda bulunamadı.' };
    if (!this.isHost(room, playerToken)) {
      return {
        ok: false,
        error: 'Kazananı yalnızca yönetici onaylayabilir.',
      };
    }

    const result = declareWinner(room.session, winner, reason);
    if (!result.ok) return { ok: false, error: result.error };
    await this.persistAndNotify(room, result);
    return {
      ok: true,
      state: room.session.state,
      summary: computeGameSummary(room.session.state),
    };
  }

  async rematch(
    roomCode: string,
    playerToken?: string
  ): Promise<SocketActionResponse> {
    const room = await this.getManagedRoom(roomCode);
    if (!room) return { ok: false, error: 'Oda bulunamadı.' };
    if (!this.isHost(room, playerToken)) {
      return {
        ok: false,
        error: 'Yeni maçı yalnızca yönetici başlatabilir.',
      };
    }

    const prevState = room.session.state;
    const [characters, category] = await Promise.all([
      this.repo.listCharacters(prevState.categoryId),
      this.repo.getCategoryById(prevState.categoryId),
    ]);
    if (characters.length === 0) {
      return {
        ok: false,
        error: 'Bu kategoride karakter kalmadığı için yeni maç başlatılamıyor.',
      };
    }

    const nextScenario = pickRandomScenario(
      category?.slug,
      prevState.scenarioTitle
    );

    const nextSession = createInitialSession({
      gameId: prevState.gameId,
      roomCode: prevState.roomCode,
      mode: prevState.mode,
      hostRole: prevState.hostRole,
      categoryId: prevState.categoryId,
      categoryName: prevState.categoryName,
      scenarioTitle: nextScenario.title,
      scenarioDescription: nextScenario.description,
      blueName: prevState.players.blue.name,
      redName: prevState.players.red.name,
      characters,
      recentCharacterIds: this.getRecentCharacterSet(prevState.categoryId),
      settings: prevState.settings,
    });
    this.recordPlayedDeck(
      prevState.categoryId,
      nextSession.deck,
      characters.length
    );
    if (category) {
      this.portraitResolver?.prefetchCharacters(nextSession.deck, category.slug);
    }

    // Preserve online connection status and start directly if online players are present.
    nextSession.state.players.blue.connected = prevState.players.blue.connected;
    nextSession.state.players.red.connected = prevState.players.red.connected;
    if (prevState.mode === 'online') {
      startGameSession(nextSession);
    }

    room.session = nextSession;
    await this.persistAndNotify(room);

    return {
      ok: true,
      state: room.session.state,
      summary: computeGameSummary(room.session.state),
    };
  }

  disposeAllTimers(): void {
    clearInterval(this.evictionInterval);
    for (const room of this.rooms.values()) {
      this.clearTimer(room);
    }
  }
}
