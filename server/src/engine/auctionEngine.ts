import { randomUUID } from 'node:crypto';
import {
  DEFAULT_GAME_SETTINGS,
  type ActivityEventType,
  type ActivityLogEntry,
  type AuctionRoomState,
  type Character,
  type GameMode,
  type GameSettings,
  type GameSummaryStats,
  type HostRoleMode,
  type OwnedCharacter,
  type PersistedRoomSnapshot,
  type RoundResult,
  type TeamId,
} from '@suaron/shared';

export interface UndoSnapshot {
  state: AuctionRoomState;
  roundStartingTurn: TeamId;
}

export interface EngineSession {
  state: AuctionRoomState;
  deck: Character[];
  roundStartingTurn: TeamId;
  undoStack: UndoSnapshot[];
}

export interface EngineResult {
  ok: boolean;
  error?: string;
  event?: {
    type: ActivityEventType;
    actor: TeamId | 'host' | 'system';
    amount: number | null;
    roundIndex: number;
    payload: Record<string, unknown>;
  };
}

const MAX_UNDO_HISTORY = 50;
const MAX_ACTIVITY_LOG = 80;

export function shuffleCharacters(
  characters: Character[],
  rng: () => number = Math.random
): Character[] {
  const copy = characters.map((c) => ({ ...c }));
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const current = copy[i];
    const target = copy[j];
    if (current && target) {
      copy[i] = target;
      copy[j] = current;
    }
  }
  return copy;
}

export function extractBaseEntityKey(character: Character): string {
  const basePart = character.name.split(' · ')[0] ?? character.name;
  return basePart.trim().toLocaleLowerCase('tr');
}

export function selectDiverseDeck(
  characters: Character[],
  targetSize: number,
  recentCharacterIds?: ReadonlySet<string>,
  rng: () => number = Math.random
): Character[] {
  const shuffled = shuffleCharacters(characters, rng);
  if (targetSize <= 0 || shuffled.length === 0) return [];

  const cappedTarget = Math.min(targetSize, shuffled.length);
  const unseen =
    recentCharacterIds && recentCharacterIds.size > 0
      ? shuffled.filter((c) => !recentCharacterIds.has(c.id))
      : shuffled;
  const seen =
    recentCharacterIds && recentCharacterIds.size > 0
      ? shuffled.filter((c) => recentCharacterIds.has(c.id))
      : [];

  const deck: Character[] = [];
  const usedIds = new Set<string>();
  const usedBaseKeys = new Set<string>();

  const appendPass = (pool: Character[], enforceUniqueBase: boolean) => {
    for (const candidate of pool) {
      if (deck.length >= cappedTarget) break;
      if (usedIds.has(candidate.id)) continue;
      const baseKey = extractBaseEntityKey(candidate);
      if (enforceUniqueBase && usedBaseKeys.has(baseKey)) continue;
      usedIds.add(candidate.id);
      usedBaseKeys.add(baseKey);
      deck.push(candidate);
    }
  };

  // Prefer unseen cards with unique base entities first, then fill gracefully if needed.
  appendPass(unseen, true);
  appendPass(seen, true);
  appendPass(unseen, false);
  appendPass(seen, false);

  return deck;
}

export function mergeSettings(partial?: Partial<GameSettings>): GameSettings {
  return {
    ...DEFAULT_GAME_SETTINGS,
    ...partial,
    quickBidSteps: partial?.quickBidSteps
      ? [...partial.quickBidSteps]
      : [...DEFAULT_GAME_SETTINGS.quickBidSteps],
  };
}

function getOtherTeam(team: TeamId): TeamId {
  return team === 'blue' ? 'red' : 'blue';
}

function getTeamLabel(state: AuctionRoomState, team: TeamId): string {
  return state.players[team].name;
}

function resolveBudgetForTeam(settings: GameSettings, team: TeamId): number {
  if (team === 'blue' && settings.blueStartingBudget !== null) {
    return settings.blueStartingBudget;
  }
  if (team === 'red' && settings.redStartingBudget !== null) {
    return settings.redStartingBudget;
  }
  return settings.startingBudget;
}

function cloneState(state: AuctionRoomState): AuctionRoomState {
  return structuredClone(state);
}

function pushUndoSnapshot(session: EngineSession): void {
  session.undoStack.push({
    state: cloneState(session.state),
    roundStartingTurn: session.roundStartingTurn,
  });
  if (session.undoStack.length > MAX_UNDO_HISTORY) {
    session.undoStack.shift();
  }
  session.state.canUndo = session.undoStack.length > 0;
}

function addActivityLog(
  state: AuctionRoomState,
  type: ActivityEventType,
  message: string,
  actor: TeamId | 'host' | 'system',
  amount?: number
): void {
  const entry: ActivityLogEntry = {
    id: randomUUID(),
    type,
    message,
    actor,
    amount,
    createdAt: new Date().toISOString(),
  };
  state.activityLog = [entry, ...state.activityLog].slice(0, MAX_ACTIVITY_LOG);
}

export function getOpeningMinimumBid(
  character: Character | null,
  settings: GameSettings
): number {
  if (settings.startingPriceMode === 'character_base') {
    const base = character?.basePrice;
    if (typeof base === 'number' && base > 0) {
      return base;
    }
    return Math.max(1, settings.minBidIncrement);
  }
  if (settings.startingPriceMode === 'fixed') {
    return Math.max(1, settings.fixedStartingPrice);
  }
  return Math.max(1, settings.minBidIncrement);
}

export function getMinimumValidBid(state: AuctionRoomState): number {
  if (state.currentBidder === null) {
    return getOpeningMinimumBid(state.currentCharacter, state.settings);
  }
  return state.currentBid + state.settings.minBidIncrement;
}

function isRosterFull(state: AuctionRoomState, team: TeamId): boolean {
  return (
    state.settings.maxRosterSize !== null &&
    state.players[team].roster.length >= state.settings.maxRosterSize
  );
}

function canTeamParticipateInBidding(
  state: AuctionRoomState,
  team: TeamId
): boolean {
  const player = state.players[team];
  if (player.remainingBudget <= 0) return false;
  if (isRosterFull(state, team)) return false;
  return true;
}

function canAffordOpening(state: AuctionRoomState, team: TeamId): boolean {
  if (isRosterFull(state, team)) return false;
  const minOpen = getOpeningMinimumBid(state.currentCharacter, state.settings);
  return state.players[team].remainingBudget >= minOpen;
}

function pickStartingTurn(
  state: AuctionRoomState,
  previousStartingTurn: TeamId,
  roundIndex: number
): TeamId {
  let candidate: TeamId;
  switch (state.settings.firstTurnPolicy) {
    case 'always_blue':
      candidate = 'blue';
      break;
    case 'always_red':
      candidate = 'red';
      break;
    case 'higher_budget_first':
      candidate =
        state.players.red.remainingBudget > state.players.blue.remainingBudget
          ? 'red'
          : 'blue';
      break;
    case 'alternate_each_round':
    default:
      candidate = roundIndex === 0 ? 'blue' : getOtherTeam(previousStartingTurn);
      break;
  }

  if (canTeamParticipateInBidding(state, candidate)) {
    return candidate;
  }
  const other = getOtherTeam(candidate);
  if (canTeamParticipateInBidding(state, other)) {
    return other;
  }
  if (state.settings.equalSquadMode) {
    if (!isRosterFull(state, candidate)) return candidate;
    if (!isRosterFull(state, other)) return other;
  }
  return candidate;
}

function getTimerEndsAt(settings: GameSettings, nowMs: number): string | null {
  if (settings.roundTimerSeconds === null) return null;
  return new Date(nowMs + settings.roundTimerSeconds * 1000).toISOString();
}

function resolveWinnerBySettings(state: AuctionRoomState): {
  winner: TeamId | 'draw' | null;
  reason: string;
} {
  const blue = state.players.blue;
  const red = state.players.red;

  switch (state.settings.winnerRule) {
    case 'most_characters': {
      if (blue.roster.length > red.roster.length) {
        return {
          winner: 'blue',
          reason: `${blue.name} daha fazla karakter topladı (${blue.roster.length} - ${red.roster.length}).`,
        };
      }
      if (red.roster.length > blue.roster.length) {
        return {
          winner: 'red',
          reason: `${red.name} daha fazla karakter topladı (${red.roster.length} - ${blue.roster.length}).`,
        };
      }
      return {
        winner: 'draw',
        reason: `İki takım da eşit sayıda karakter topladı (${blue.roster.length}).`,
      };
    }
    case 'highest_remaining_budget': {
      if (blue.remainingBudget > red.remainingBudget) {
        return {
          winner: 'blue',
          reason: `${blue.name} daha yüksek kalan bütçeyle bitirdi (${blue.remainingBudget}${state.settings.currencySymbol}).`,
        };
      }
      if (red.remainingBudget > blue.remainingBudget) {
        return {
          winner: 'red',
          reason: `${red.name} daha yüksek kalan bütçeyle bitirdi (${red.remainingBudget}${state.settings.currencySymbol}).`,
        };
      }
      return {
        winner: 'draw',
        reason: 'İki takımın kalan bütçesi eşit.',
      };
    }
    case 'highest_spend': {
      if (blue.spentBudget > red.spentBudget) {
        return {
          winner: 'blue',
          reason: `${blue.name} açık artırmada daha yüksek toplam harcama yaptı (${blue.spentBudget}${state.settings.currencySymbol}).`,
        };
      }
      if (red.spentBudget > blue.spentBudget) {
        return {
          winner: 'red',
          reason: `${red.name} açık artırmada daha yüksek toplam harcama yaptı (${red.spentBudget}${state.settings.currencySymbol}).`,
        };
      }
      return {
        winner: 'draw',
        reason: 'İki takımın toplam harcaması eşit.',
      };
    }
    case 'roster_comparison':
    default:
      return {
        winner: null,
        reason:
          'Kazanan, iki takımın topladığı kadrolar karşılaştırılarak belirlenecek.',
      };
  }
}

export function createInitialSession(params: {
  gameId: string;
  roomCode: string;
  mode: GameMode;
  hostRole: HostRoleMode;
  categoryId: string;
  categoryName: string;
  scenarioTitle?: string | null;
  scenarioDescription?: string | null;
  blueName: string;
  redName: string;
  characters: Character[];
  recentCharacterIds?: ReadonlySet<string>;
  settings?: Partial<GameSettings>;
  rng?: () => number;
  now?: Date;
}): EngineSession {
  const nowIso = (params.now ?? new Date()).toISOString();
  const settings = mergeSettings(params.settings);

  let targetDeckSize: number;
  if (settings.equalSquadMode && params.characters.length >= 2) {
    const halfPool = Math.floor(params.characters.length / 2);
    const requestedCap =
      settings.maxRosterSize ??
      (settings.characterLimit !== null
        ? Math.floor(settings.characterLimit / 2)
        : halfPool);
    const effectiveCap = Math.max(1, Math.min(requestedCap, halfPool));
    settings.maxRosterSize = effectiveCap;
    targetDeckSize = effectiveCap * 2;
  } else {
    targetDeckSize =
      settings.characterLimit !== null
        ? Math.min(settings.characterLimit, params.characters.length)
        : params.characters.length;
  }

  const deck = selectDiverseDeck(
    params.characters,
    targetDeckSize,
    params.recentCharacterIds,
    params.rng
  );

  if (deck.length === 0) {
    throw new Error('Seçilen kategoride en az 1 karakter bulunmalıdır.');
  }

  const blueBudget = resolveBudgetForTeam(settings, 'blue');
  const redBudget = resolveBudgetForTeam(settings, 'red');
  const initialStatus = params.mode === 'local' ? 'active' : 'lobby';
  const firstCharacter = deck[0] ?? null;

  const state: AuctionRoomState = {
    gameId: params.gameId,
    roomCode: params.roomCode,
    mode: params.mode,
    hostRole: params.hostRole,
    categoryId: params.categoryId,
    categoryName: params.categoryName,
    scenarioTitle: params.scenarioTitle?.trim() || null,
    scenarioDescription: params.scenarioDescription?.trim() || null,
    status: initialStatus,
    settings,
    players: {
      blue: {
        team: 'blue',
        name: params.blueName.trim() || 'Mavi Takım',
        startingBudget: blueBudget,
        remainingBudget: blueBudget,
        spentBudget: 0,
        connected: params.mode === 'local' || params.hostRole === 'blue',
        roster: [],
      },
      red: {
        team: 'red',
        name: params.redName.trim() || 'Kırmızı Takım',
        startingBudget: redBudget,
        remainingBudget: redBudget,
        spentBudget: 0,
        connected: params.mode === 'local',
        roster: [],
      },
    },
    totalCharacters: deck.length,
    currentRoundIndex: 0,
    currentCharacter: firstCharacter,
    currentBid: 0,
    currentBidder: null,
    currentTurn: 'blue',
    passedTeams: [],
    roundBids: [],
    history: [],
    activityLog: [],
    timerEndsAt:
      initialStatus === 'active' ? getTimerEndsAt(settings, Date.now()) : null,
    pausedTimerRemainingMs: null,
    lastResolution: null,
    canUndo: false,
    winner: null,
    winnerReason: null,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  state.currentTurn = pickStartingTurn(state, 'red', 0);

  addActivityLog(
    state,
    'room_created',
    `${params.categoryName} kategorisinde ${deck.length} karakterlik oda oluşturuldu.`,
    'system'
  );

  if (initialStatus === 'active' && firstCharacter) {
    addActivityLog(
      state,
      'game_started',
      `Açık artırma başladı. İlk sahne: ${firstCharacter.name}`,
      'system'
    );
  }

  return {
    state,
    deck,
    roundStartingTurn: state.currentTurn,
    undoStack: [],
  };
}

export function startGameSession(session: EngineSession): EngineResult {
  const { state } = session;
  if (state.status !== 'lobby') {
    return { ok: false, error: 'Oyun zaten başlatılmış durumda.' };
  }
  const firstChar = session.deck[0] ?? null;
  if (!firstChar) {
    return { ok: false, error: 'Oyun başlatmak için karakter bulunamadı.' };
  }

  state.status = 'active';
  state.currentRoundIndex = 0;
  state.currentCharacter = firstChar;
  state.currentBid = 0;
  state.currentBidder = null;
  state.passedTeams = [];
  state.roundBids = [];
  state.currentTurn = pickStartingTurn(state, 'red', 0);
  session.roundStartingTurn = state.currentTurn;
  state.timerEndsAt = getTimerEndsAt(state.settings, Date.now());
  state.pausedTimerRemainingMs = null;
  state.updatedAt = new Date().toISOString();

  addActivityLog(
    state,
    'game_started',
    `Açık artırma başladı! İlk karakter: ${firstChar.name}`,
    'host'
  );

  return {
    ok: true,
    event: {
      type: 'game_started',
      actor: 'host',
      amount: null,
      roundIndex: 0,
      payload: { characterId: firstChar.id, characterName: firstChar.name },
    },
  };
}

export function updateSessionSettings(
  session: EngineSession,
  partial: Partial<GameSettings>
): EngineResult {
  const { state } = session;
  if (state.status !== 'lobby' && state.status !== 'paused') {
    return {
      ok: false,
      error:
        'Kurallar yalnızca lobi aşamasında veya oyun duraklatıldığında değiştirilebilir.',
    };
  }

  const nextSettings = mergeSettings({ ...state.settings, ...partial });
  state.settings = nextSettings;

  // In lobby, budgets and deck limits can be recalculated safely before bids begin.
  if (state.status === 'lobby') {
    const blueBudget = resolveBudgetForTeam(nextSettings, 'blue');
    const redBudget = resolveBudgetForTeam(nextSettings, 'red');
    state.players.blue.startingBudget = blueBudget;
    state.players.blue.remainingBudget = blueBudget;
    state.players.red.startingBudget = redBudget;
    state.players.red.remainingBudget = redBudget;

    if (nextSettings.equalSquadMode && session.deck.length >= 2) {
      const halfPool = Math.floor(session.deck.length / 2);
      const requestedCap =
        nextSettings.maxRosterSize ??
        (nextSettings.characterLimit !== null
          ? Math.floor(nextSettings.characterLimit / 2)
          : halfPool);
      const effectiveCap = Math.max(1, Math.min(requestedCap, halfPool));
      nextSettings.maxRosterSize = effectiveCap;
      session.deck = session.deck.slice(0, effectiveCap * 2);
      state.totalCharacters = session.deck.length;
    } else if (
      nextSettings.characterLimit !== null &&
      session.deck.length > nextSettings.characterLimit
    ) {
      session.deck = session.deck.slice(0, nextSettings.characterLimit);
      state.totalCharacters = session.deck.length;
    }
    state.currentTurn = pickStartingTurn(state, 'red', 0);
    session.roundStartingTurn = state.currentTurn;
  } else if (state.status === 'paused') {
    state.pausedTimerRemainingMs =
      nextSettings.roundTimerSeconds !== null
        ? nextSettings.roundTimerSeconds * 1000
        : null;
  }

  state.updatedAt = new Date().toISOString();
  addActivityLog(
    state,
    'settings_updated',
    'Oyun kuralları yönetici tarafından güncellendi.',
    'host'
  );

  return {
    ok: true,
    event: {
      type: 'settings_updated',
      actor: 'host',
      amount: null,
      roundIndex: state.currentRoundIndex,
      payload: { settings: nextSettings },
    },
  };
}

function advanceRoundOrFinish(session: EngineSession): void {
  const { state, deck } = session;
  const nextIndex = state.currentRoundIndex + 1;

  if (nextIndex >= deck.length) {
    state.status = 'finished';
    state.currentCharacter = null;
    state.currentBid = 0;
    state.currentBidder = null;
    state.passedTeams = [];
    state.roundBids = [];
    state.timerEndsAt = null;
    state.pausedTimerRemainingMs = null;

    const outcome = resolveWinnerBySettings(state);
    state.winner = outcome.winner;
    state.winnerReason = outcome.reason;
    state.updatedAt = new Date().toISOString();

    addActivityLog(
      state,
      'game_finished',
      `Tüm karakterler dağıtıldı! ${outcome.reason}`,
      'system'
    );
    return;
  }

  const nextChar = deck[nextIndex] ?? null;
  state.currentRoundIndex = nextIndex;
  state.currentCharacter = nextChar;
  state.currentBid = 0;
  state.currentBidder = null;
  state.passedTeams = [];
  state.roundBids = [];
  state.currentTurn = pickStartingTurn(
    state,
    session.roundStartingTurn,
    nextIndex
  );
  session.roundStartingTurn = state.currentTurn;
  state.timerEndsAt = getTimerEndsAt(state.settings, Date.now());
  state.pausedTimerRemainingMs = null;
  state.updatedAt = new Date().toISOString();
}

function awardCharacterToTeam(
  session: EngineSession,
  team: TeamId,
  price: number
): RoundResult {
  const { state } = session;
  const char = state.currentCharacter;
  if (!char) {
    throw new Error('Aktif karakter olmadan satış yapılamaz.');
  }
  const nowIso = new Date().toISOString();
  const player = state.players[team];
  const bidCount = state.roundBids.filter((b) => b.type === 'bid').length;

  player.remainingBudget -= price;
  player.spentBudget += price;
  player.roster.push({
    character: char,
    price,
    roundIndex: state.currentRoundIndex,
    acquiredAt: nowIso,
    bidCount,
  });

  const resolution: RoundResult = {
    roundIndex: state.currentRoundIndex,
    character: char,
    status: 'sold',
    winner: team,
    finalPrice: price,
    bidCount,
    resolvedAt: nowIso,
  };

  state.history.push(resolution);
  state.lastResolution = resolution;

  addActivityLog(
    state,
    'sold',
    `${char.name}, ${price}${state.settings.currencySymbol} karşılığında ${player.name} kadrosuna katıldı!`,
    team,
    price
  );

  // In Equal Squad Mode (e.g. 5v5), once one team fills its roster cap,
  // all remaining cards in the deck automatically go to the opponent at 0 cost.
  if (
    state.settings.equalSquadMode &&
    state.settings.maxRosterSize !== null &&
    player.roster.length >= state.settings.maxRosterSize
  ) {
    const other = getOtherTeam(team);
    const otherPlayer = state.players[other];
    let autoCount = 0;

    while (
      state.currentRoundIndex + 1 < session.deck.length &&
      otherPlayer.roster.length < state.settings.maxRosterSize
    ) {
      state.currentRoundIndex += 1;
      const remChar = session.deck[state.currentRoundIndex];
      if (!remChar) break;

      otherPlayer.roster.push({
        character: remChar,
        price: 0,
        roundIndex: state.currentRoundIndex,
        acquiredAt: nowIso,
        bidCount: 0,
      });

      const remResolution: RoundResult = {
        roundIndex: state.currentRoundIndex,
        character: remChar,
        status: 'sold',
        winner: other,
        finalPrice: 0,
        bidCount: 0,
        resolvedAt: nowIso,
      };
      state.history.push(remResolution);
      state.lastResolution = remResolution;
      autoCount += 1;
    }

    if (autoCount > 0) {
      addActivityLog(
        state,
        'sold',
        `${player.name} kadrosunu (${state.settings.maxRosterSize}/${state.settings.maxRosterSize}) tamamladı. Kalan ${autoCount} kart otomatik olarak 0${state.settings.currencySymbol} ile ${otherPlayer.name} kadrosuna eklendi!`,
        other,
        0
      );
    }
  }

  advanceRoundOrFinish(session);
  return resolution;
}

function skipCurrentCharacter(session: EngineSession): RoundResult {
  const { state } = session;
  const char = state.currentCharacter;
  if (!char) {
    throw new Error('Aktif karakter olmadan tur geçilemez.');
  }
  const nowIso = new Date().toISOString();
  const bidCount = state.roundBids.filter((b) => b.type === 'bid').length;

  const resolution: RoundResult = {
    roundIndex: state.currentRoundIndex,
    character: char,
    status: 'skipped',
    winner: null,
    finalPrice: 0,
    bidCount,
    resolvedAt: nowIso,
  };

  state.history.push(resolution);
  state.lastResolution = resolution;

  addActivityLog(
    state,
    'skipped',
    `${char.name} teklif almadığı için açık artırma dışı bırakıldı.`,
    'system'
  );

  advanceRoundOrFinish(session);
  return resolution;
}

export function placeBid(
  session: EngineSession,
  team: TeamId,
  amount: number
): EngineResult {
  const { state } = session;
  if (state.status !== 'active') {
    return {
      ok: false,
      error:
        state.status === 'paused'
          ? 'Oyun duraklatıldı. Devam ettirilmeden teklif verilemez.'
          : 'Aktif bir açık artırma turu bulunmuyor.',
    };
  }
  if (!state.currentCharacter) {
    return { ok: false, error: 'Sahnede karakter bulunmuyor.' };
  }

  const player = state.players[team];
  if (isRosterFull(state, team)) {
    return {
      ok: false,
      error: `${player.name} maksimum kadro sınırına (${state.settings.maxRosterSize}) ulaştı.`,
    };
  }

  const isEqualSquadFreeClaim =
    amount === 0 &&
    state.settings.equalSquadMode &&
    state.currentBidder === null &&
    state.players.blue.remainingBudget === 0 &&
    state.players.red.remainingBudget === 0;

  if (isEqualSquadFreeClaim) {
    if (state.passedTeams.includes(team)) {
      return { ok: false, error: `${player.name} bu karakter için pas geçti.` };
    }
    if (state.settings.turnRule === 'alternating' && state.currentTurn !== team) {
      const turnOwner = getTeamLabel(state, state.currentTurn);
      return { ok: false, error: `Teklif sırası ${turnOwner} tarafında.` };
    }

    pushUndoSnapshot(session);
    const roundIndexBefore = state.currentRoundIndex;
    const charBefore = state.currentCharacter;
    awardCharacterToTeam(session, team, 0);
    return {
      ok: true,
      event: {
        type: 'sold',
        actor: team,
        amount: 0,
        roundIndex: roundIndexBefore,
        payload: {
          characterId: charBefore.id,
          characterName: charBefore.name,
          via: 'equal_squad_free_claim',
        },
      },
    };
  }

  if (!Number.isInteger(amount) || amount <= 0) {
    return { ok: false, error: 'Teklif tutarı pozitif tam sayı olmalıdır.' };
  }

  if (player.remainingBudget <= 0) {
    return {
      ok: false,
      error: `${player.name} bütçesi tükendiği için teklif veremez.`,
    };
  }
  if (state.passedTeams.includes(team)) {
    return {
      ok: false,
      error: `${player.name} bu karakter için pas geçti.`,
    };
  }
  if (state.currentBidder === team) {
    return {
      ok: false,
      error: 'En yüksek teklif zaten sizde. Kendi teklifinizi artıramazsınız.',
    };
  }
  if (state.settings.turnRule === 'alternating' && state.currentTurn !== team) {
    const turnOwner = getTeamLabel(state, state.currentTurn);
    return {
      ok: false,
      error: `Teklif sırası ${turnOwner} tarafında.`,
    };
  }
  if (amount > player.remainingBudget) {
    return {
      ok: false,
      error: `Bütçe yetersiz! Kalan bütçeniz ${player.remainingBudget}${state.settings.currencySymbol}.`,
    };
  }

  const minValid = getMinimumValidBid(state);
  if (amount < minValid) {
    return {
      ok: false,
      error: `Minimum geçerli teklif ${minValid}${state.settings.currencySymbol} olmalıdır.`,
    };
  }

  pushUndoSnapshot(session);

  const nowIso = new Date().toISOString();
  const roundIndexBefore = state.currentRoundIndex;
  const charBefore = state.currentCharacter;
  state.currentBid = amount;
  state.currentBidder = team;
  state.roundBids.push({
    id: randomUUID(),
    roundIndex: roundIndexBefore,
    team,
    amount,
    type: 'bid',
    createdAt: nowIso,
  });

  const otherTeam = getOtherTeam(team);
  state.currentTurn = otherTeam;
  state.timerEndsAt = getTimerEndsAt(state.settings, Date.now());
  state.updatedAt = nowIso;

  addActivityLog(
    state,
    'bid',
    `${player.name}, ${charBefore.name} için ${amount}${state.settings.currencySymbol} teklif verdi.`,
    team,
    amount
  );

  // In Equal Squad Mode with instant_award, if the opponent cannot outbid
  // (0 budget, already passed, or roster full), immediately award the card.
  if (
    state.settings.equalSquadMode &&
    state.settings.passRule === 'instant_award' &&
    (state.passedTeams.includes(otherTeam) ||
      !canTeamParticipateInBidding(state, otherTeam) ||
      state.players[otherTeam].remainingBudget < amount + state.settings.minBidIncrement)
  ) {
    awardCharacterToTeam(session, team, amount);
    return {
      ok: true,
      event: {
        type: 'sold',
        actor: team,
        amount,
        roundIndex: roundIndexBefore,
        payload: {
          characterId: charBefore.id,
          characterName: charBefore.name,
          via: 'opponent_unable_to_outbid',
        },
      },
    };
  }

  return {
    ok: true,
    event: {
      type: 'bid',
      actor: team,
      amount,
      roundIndex: roundIndexBefore,
      payload: {
        characterId: charBefore.id,
        characterName: charBefore.name,
      },
    },
  };
}

export function passTurn(session: EngineSession, team: TeamId): EngineResult {
  const { state } = session;
  if (state.status !== 'active') {
    return {
      ok: false,
      error:
        state.status === 'paused'
          ? 'Oyun duraklatıldı. Pas geçmeden önce devam ettirin.'
          : 'Aktif bir açık artırma turu bulunmuyor.',
    };
  }
  if (!state.currentCharacter) {
    return { ok: false, error: 'Sahnede karakter bulunmuyor.' };
  }
  if (state.passedTeams.includes(team)) {
    return { ok: false, error: 'Bu turda zaten pas geçtiniz.' };
  }
  if (state.currentBidder === team) {
    return {
      ok: false,
      error: 'En yüksek teklif sizdeyken pas geçemezsiniz.',
    };
  }
  if (
    state.settings.turnRule === 'alternating' &&
    state.currentTurn !== team
  ) {
    const turnOwner = getTeamLabel(state, state.currentTurn);
    return { ok: false, error: `Şu an işlem sırası ${turnOwner} tarafında.` };
  }

  pushUndoSnapshot(session);

  const nowIso = new Date().toISOString();
  const roundIndexBefore = state.currentRoundIndex;
  const charBefore = state.currentCharacter;

  state.passedTeams = [...state.passedTeams, team];
  state.roundBids.push({
    id: randomUUID(),
    roundIndex: roundIndexBefore,
    team,
    amount: state.currentBid,
    type: 'pass',
    createdAt: nowIso,
  });

  addActivityLog(
    state,
    'pass',
    `${getTeamLabel(state, team)}, ${charBefore.name} için pas geçti.`,
    team
  );

  // Case 1: Someone already holds the highest bid.
  if (state.currentBidder !== null) {
    if (state.settings.passRule === 'instant_award') {
      const winnerTeam = state.currentBidder;
      const soldPrice = state.currentBid;
      awardCharacterToTeam(session, winnerTeam, soldPrice);
      return {
        ok: true,
        event: {
          type: 'sold',
          actor: winnerTeam,
          amount: soldPrice,
          roundIndex: roundIndexBefore,
          payload: {
            characterId: charBefore.id,
            characterName: charBefore.name,
            via: 'pass_instant_award',
          },
        },
      };
    }

    // manual_hammer mode: wait for host to click "Açık Artırmayı Tamamla"
    state.currentTurn = state.currentBidder;
    state.updatedAt = nowIso;
    return {
      ok: true,
      event: {
        type: 'pass',
        actor: team,
        amount: null,
        roundIndex: roundIndexBefore,
        payload: { waitingForHammer: true },
      },
    };
  }

  // Case 2: No bids placed yet.
  const other = getOtherTeam(team);
  if (state.settings.equalSquadMode) {
    const opponentAlreadyPassed = state.passedTeams.includes(other);
    const opponentCannotBid = !canAffordOpening(state, other);

    if (
      (opponentAlreadyPassed || opponentCannotBid) &&
      !isRosterFull(state, other)
    ) {
      addActivityLog(
        state,
        'pass',
        `${getTeamLabel(state, team)}, ${charBefore.name} kartını rakibe bıraktı (0${state.settings.currencySymbol}).`,
        team
      );
      awardCharacterToTeam(session, other, 0);
      return {
        ok: true,
        event: {
          type: 'sold',
          actor: other,
          amount: 0,
          roundIndex: roundIndexBefore,
          payload: {
            characterId: charBefore.id,
            characterName: charBefore.name,
            via: 'equal_squad_leave_to_opponent',
          },
        },
      };
    }

    state.currentTurn = other;
    state.timerEndsAt = getTimerEndsAt(state.settings, Date.now());
    state.updatedAt = nowIso;
    return {
      ok: true,
      event: {
        type: 'pass',
        actor: team,
        amount: null,
        roundIndex: roundIndexBefore,
        payload: { waitingForSecondTeam: true },
      },
    };
  }

  if (state.passedTeams.length < 2) {
    state.currentTurn = other;
    state.timerEndsAt = getTimerEndsAt(state.settings, Date.now());
    state.updatedAt = nowIso;
    return {
      ok: true,
      event: {
        type: 'pass',
        actor: team,
        amount: null,
        roundIndex: roundIndexBefore,
        payload: { waitingForSecondTeam: true },
      },
    };
  }

  // Both teams passed with zero bids.
  if (state.settings.unsoldHandling === 'award_free_turn') {
    const fallbackTeam = canTeamParticipateInBidding(
      state,
      session.roundStartingTurn
    )
      ? session.roundStartingTurn
      : canTeamParticipateInBidding(state, getOtherTeam(session.roundStartingTurn))
        ? getOtherTeam(session.roundStartingTurn)
        : null;

    if (fallbackTeam) {
      awardCharacterToTeam(session, fallbackTeam, 0);
      return {
        ok: true,
        event: {
          type: 'sold',
          actor: fallbackTeam,
          amount: 0,
          roundIndex: roundIndexBefore,
          payload: { characterId: charBefore.id, via: 'unsold_free_award' },
        },
      };
    }
  }

  skipCurrentCharacter(session);
  return {
    ok: true,
    event: {
      type: 'skipped',
      actor: 'system',
      amount: null,
      roundIndex: roundIndexBefore,
      payload: { characterId: charBefore.id, characterName: charBefore.name },
    },
  };
}

export function finalizeCurrentRound(session: EngineSession): EngineResult {
  const { state } = session;
  if (state.status !== 'active') {
    return {
      ok: false,
      error: 'Yalnızca aktif açık artırma tamamlanabilir.',
    };
  }
  if (!state.currentCharacter) {
    return { ok: false, error: 'Tamamlanacak aktif karakter yok.' };
  }

  pushUndoSnapshot(session);

  const roundIndexBefore = state.currentRoundIndex;
  const charBefore = state.currentCharacter;

  if (state.currentBidder !== null) {
    const winnerTeam = state.currentBidder;
    const price = state.currentBid;
    awardCharacterToTeam(session, winnerTeam, price);
    return {
      ok: true,
      event: {
        type: 'sold',
        actor: winnerTeam,
        amount: price,
        roundIndex: roundIndexBefore,
        payload: {
          characterId: charBefore.id,
          characterName: charBefore.name,
          via: 'manual_finalize',
        },
      },
    };
  }

  if (state.settings.equalSquadMode) {
    const blueCount = state.players.blue.roster.length;
    const redCount = state.players.red.roster.length;
    let recipient: TeamId =
      blueCount < redCount
        ? 'blue'
        : redCount < blueCount
          ? 'red'
          : getOtherTeam(state.currentTurn);
    if (isRosterFull(state, recipient)) {
      recipient = getOtherTeam(recipient);
    }
    awardCharacterToTeam(session, recipient, 0);
    return {
      ok: true,
      event: {
        type: 'sold',
        actor: recipient,
        amount: 0,
        roundIndex: roundIndexBefore,
        payload: {
          characterId: charBefore.id,
          characterName: charBefore.name,
          via: 'equal_squad_manual_assign',
        },
      },
    };
  }

  skipCurrentCharacter(session);
  return {
    ok: true,
    event: {
      type: 'skipped',
      actor: 'host',
      amount: null,
      roundIndex: roundIndexBefore,
      payload: {
        characterId: charBefore.id,
        characterName: charBefore.name,
        via: 'manual_skip',
      },
    },
  };
}

export function pauseGame(session: EngineSession): EngineResult {
  const { state } = session;
  if (state.status !== 'active') {
    return { ok: false, error: 'Yalnızca aktif oyun duraklatılabilir.' };
  }
  const nowMs = Date.now();
  if (state.timerEndsAt) {
    const remaining = new Date(state.timerEndsAt).getTime() - nowMs;
    state.pausedTimerRemainingMs = Math.max(0, remaining);
  }
  state.timerEndsAt = null;
  state.status = 'paused';
  state.updatedAt = new Date(nowMs).toISOString();

  addActivityLog(state, 'paused', 'Oyun yönetici tarafından duraklatıldı.', 'host');
  return {
    ok: true,
    event: {
      type: 'paused',
      actor: 'host',
      amount: null,
      roundIndex: state.currentRoundIndex,
      payload: {},
    },
  };
}

export function resumeGame(session: EngineSession): EngineResult {
  const { state } = session;
  if (state.status !== 'paused') {
    return { ok: false, error: 'Oyun zaten devam ediyor.' };
  }
  const nowMs = Date.now();
  if (state.pausedTimerRemainingMs !== null && state.pausedTimerRemainingMs > 0) {
    state.timerEndsAt = new Date(nowMs + state.pausedTimerRemainingMs).toISOString();
  } else {
    state.timerEndsAt = getTimerEndsAt(state.settings, nowMs);
  }
  state.pausedTimerRemainingMs = null;
  state.status = 'active';
  state.updatedAt = new Date(nowMs).toISOString();

  addActivityLog(state, 'resumed', 'Oyun devam ettirildi.', 'host');
  return {
    ok: true,
    event: {
      type: 'resumed',
      actor: 'host',
      amount: null,
      roundIndex: state.currentRoundIndex,
      payload: {},
    },
  };
}

export function undoLastAction(session: EngineSession): EngineResult {
  const snapshot = session.undoStack.pop();
  if (!snapshot) {
    return { ok: false, error: 'Geri alınabilecek bir işlem bulunmuyor.' };
  }

  // Preserve current connection indicators and activity log visibility while restoring financial & round state.
  const blueConnected = session.state.players.blue.connected;
  const redConnected = session.state.players.red.connected;
  const blueName = session.state.players.blue.name;
  const redName = session.state.players.red.name;

  session.state = cloneState(snapshot.state);
  session.roundStartingTurn = snapshot.roundStartingTurn;
  session.state.players.blue.connected = blueConnected;
  session.state.players.red.connected = redConnected;
  session.state.players.blue.name = blueName;
  session.state.players.red.name = redName;
  session.state.canUndo = session.undoStack.length > 0;
  session.state.timerEndsAt =
    session.state.status === 'active'
      ? getTimerEndsAt(session.state.settings, Date.now())
      : null;
  session.state.updatedAt = new Date().toISOString();

  addActivityLog(
    session.state,
    'undo',
    'Yönetici son işlemi geri aldı.',
    'host'
  );

  return {
    ok: true,
    event: {
      type: 'undo',
      actor: 'host',
      amount: null,
      roundIndex: session.state.currentRoundIndex,
      payload: {},
    },
  };
}

export function declareWinner(
  session: EngineSession,
  winner: TeamId | 'draw',
  customReason?: string
): EngineResult {
  const { state } = session;
  if (state.status !== 'finished') {
    return {
      ok: false,
      error: 'Kazanan yalnızca oyun tamamlandıktan sonra ilan edilebilir.',
    };
  }
  pushUndoSnapshot(session);

  let reason = customReason?.trim() ?? '';
  if (!reason) {
    if (winner === 'draw') {
      reason = 'Kadrolar eşit değerlendirildi — Berabere!';
    } else {
      reason = `${getTeamLabel(state, winner)} kadro karşılaştırmasıyla galip ilan edildi!`;
    }
  }

  state.winner = winner;
  state.winnerReason = reason;
  state.updatedAt = new Date().toISOString();

  addActivityLog(state, 'winner_declared', reason, 'host');
  return {
    ok: true,
    event: {
      type: 'winner_declared',
      actor: 'host',
      amount: null,
      roundIndex: state.currentRoundIndex,
      payload: { winner, reason },
    },
  };
}

export function updatePlayerNames(
  session: EngineSession,
  names: { blueName?: string; redName?: string }
): void {
  if (names.blueName?.trim()) {
    session.state.players.blue.name = names.blueName.trim();
  }
  if (names.redName?.trim()) {
    session.state.players.red.name = names.redName.trim();
  }
  session.state.updatedAt = new Date().toISOString();
}

export function computeGameSummary(state: AuctionRoomState): GameSummaryStats {
  const purchases: Array<OwnedCharacter & { team: TeamId }> = [
    ...state.players.blue.roster.map((item) => ({
      ...item,
      team: 'blue' as const,
    })),
    ...state.players.red.roster.map((item) => ({
      ...item,
      team: 'red' as const,
    })),
  ];

  let mostExpensivePurchase: (OwnedCharacter & { team: TeamId }) | null = null;
  let cheapestPurchase: (OwnedCharacter & { team: TeamId }) | null = null;

  for (const item of purchases) {
    if (!mostExpensivePurchase || item.price > mostExpensivePurchase.price) {
      mostExpensivePurchase = item;
    }
    if (!cheapestPurchase || item.price < cheapestPurchase.price) {
      cheapestPurchase = item;
    }
  }

  let mostContestedRound: RoundResult | null = null;
  let totalBids = 0;
  let totalSold = 0;
  let totalSkipped = 0;

  for (const round of state.history) {
    totalBids += round.bidCount;
    if (round.status === 'sold') {
      totalSold += 1;
    } else {
      totalSkipped += 1;
    }
    if (!mostContestedRound || round.bidCount > mostContestedRound.bidCount) {
      mostContestedRound = round;
    }
  }

  return {
    mostExpensivePurchase,
    cheapestPurchase,
    mostContestedRound,
    totalSold,
    totalSkipped,
    totalBids,
  };
}

export function toPersistedSnapshot(
  session: EngineSession,
  playerTokens: PersistedRoomSnapshot['playerTokens']
): PersistedRoomSnapshot {
  return {
    state: cloneState(session.state),
    deck: session.deck.map((c) => ({ ...c })),
    roundStartingTurn: session.roundStartingTurn,
    playerTokens: { ...playerTokens },
  };
}

export function fromPersistedSnapshot(
  snapshot: PersistedRoomSnapshot
): EngineSession {
  const cloned = cloneState(snapshot.state);
  cloned.scenarioTitle = cloned.scenarioTitle ?? null;
  cloned.scenarioDescription = cloned.scenarioDescription ?? null;
  return {
    state: cloned,
    deck: snapshot.deck.map((c) => ({ ...c })),
    roundStartingTurn: snapshot.roundStartingTurn,
    undoStack: [],
  };
}
