export type TeamId = 'blue' | 'red';

export type ParticipantRole = 'blue' | 'red' | 'host' | 'spectator';

export type HostRoleMode = 'blue' | 'host';

export type GameMode = 'local' | 'online';

export type GameStatus =
  | 'lobby'
  | 'active'
  | 'paused'
  | 'round_resolved'
  | 'finished';

export type CurrencySymbol = 'CR' | 'P' | '$' | '₺' | '€' | 'M$';

export type StartingPriceMode = 'zero' | 'character_base' | 'fixed';

export type TurnRule = 'alternating' | 'free';

export type FirstTurnPolicy =
  | 'alternate_each_round'
  | 'always_blue'
  | 'always_red'
  | 'higher_budget_first';

export type PassRule = 'instant_award' | 'manual_hammer';

export type UnsoldHandling = 'skip' | 'award_free_turn';

export type WinnerRule =
  | 'roster_comparison'
  | 'most_characters'
  | 'highest_remaining_budget'
  | 'highest_spend';

export interface Category {
  id: string;
  slug: string;
  name: string;
  description: string;
  accentColor: string;
  icon: string;
  isCustom: boolean;
  characterCount?: number;
  createdAt: string;
  updatedAt: string;
}

export interface Character {
  id: string;
  categoryId: string;
  name: string;
  description: string;
  imageUrl: string;
  basePrice: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface GameSettings {
  startingBudget: number;
  blueStartingBudget: number | null;
  redStartingBudget: number | null;
  currencySymbol: CurrencySymbol;
  minBidIncrement: number;
  startingPriceMode: StartingPriceMode;
  fixedStartingPrice: number;
  turnRule: TurnRule;
  firstTurnPolicy: FirstTurnPolicy;
  passRule: PassRule;
  unsoldHandling: UnsoldHandling;
  characterLimit: number | null;
  maxRosterSize: number | null;
  equalSquadMode: boolean;
  roundTimerSeconds: number | null;
  winnerRule: WinnerRule;
  quickBidSteps: [number, number, number];
}

export interface OwnedCharacter {
  character: Character;
  price: number;
  roundIndex: number;
  acquiredAt: string;
  bidCount: number;
}

export interface PlayerState {
  team: TeamId;
  name: string;
  startingBudget: number;
  remainingBudget: number;
  spentBudget: number;
  connected: boolean;
  roster: OwnedCharacter[];
}

export interface BidEntry {
  id: string;
  roundIndex: number;
  team: TeamId;
  amount: number;
  type: 'bid' | 'pass';
  createdAt: string;
}

export interface RoundResult {
  roundIndex: number;
  character: Character;
  status: 'sold' | 'skipped';
  winner: TeamId | null;
  finalPrice: number;
  bidCount: number;
  resolvedAt: string;
}

export type ActivityEventType =
  | 'room_created'
  | 'player_joined'
  | 'player_disconnected'
  | 'game_started'
  | 'bid'
  | 'pass'
  | 'sold'
  | 'skipped'
  | 'paused'
  | 'resumed'
  | 'undo'
  | 'settings_updated'
  | 'winner_declared'
  | 'game_finished';

export interface ActivityLogEntry {
  id: string;
  type: ActivityEventType;
  message: string;
  actor: TeamId | 'host' | 'system';
  amount?: number;
  createdAt: string;
}

export interface AuctionRoomState {
  gameId: string;
  roomCode: string;
  mode: GameMode;
  hostRole: HostRoleMode;
  categoryId: string;
  categoryName: string;
  scenarioTitle?: string | null;
  scenarioDescription?: string | null;
  status: GameStatus;
  settings: GameSettings;
  players: Record<TeamId, PlayerState>;
  totalCharacters: number;
  currentRoundIndex: number;
  currentCharacter: Character | null;
  currentBid: number;
  currentBidder: TeamId | null;
  currentTurn: TeamId;
  passedTeams: TeamId[];
  roundBids: BidEntry[];
  history: RoundResult[];
  activityLog: ActivityLogEntry[];
  timerEndsAt: string | null;
  pausedTimerRemainingMs: number | null;
  lastResolution: RoundResult | null;
  canUndo: boolean;
  winner: TeamId | 'draw' | null;
  winnerReason: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface GameSummaryStats {
  mostExpensivePurchase: OwnedCharacter & { team: TeamId } | null;
  cheapestPurchase: OwnedCharacter & { team: TeamId } | null;
  mostContestedRound: RoundResult | null;
  totalSold: number;
  totalSkipped: number;
  totalBids: number;
}

export interface RecentGameSummary {
  gameId: string;
  roomCode?: string;
  categoryId: string;
  categoryName: string;
  mode: GameMode;
  status: GameStatus;
  blueName: string;
  redName: string;
  blueSpent: number;
  redSpent: number;
  winner: TeamId | 'draw' | null;
  updatedAt: string;
}

export interface AdminStatusResponse {
  protected: boolean;
  authenticated: boolean;
  readOnlyProduction: boolean;
  allowExternalImageUrls: boolean;
}

export type ReportTargetType = 'category' | 'character' | 'room' | 'other';

export interface ContentReportInput {
  targetType: ReportTargetType;
  targetName: string;
  reason: string;
  details: string;
}

export interface ContentReportRecord extends ContentReportInput {
  id: string;
  createdAt: string;
}

export interface CreateRoomResponse {
  roomCode: string;
  playerToken: string;
  role: ParticipantRole;
  state: AuctionRoomState;
  summary: GameSummaryStats;
}

export interface JoinRoomResponse {
  ok: boolean;
  error?: string;
  role?: ParticipantRole;
  playerToken?: string;
  state?: AuctionRoomState;
  summary?: GameSummaryStats;
}

export interface SocketActionResponse {
  ok: boolean;
  error?: string;
  state?: AuctionRoomState;
  summary?: GameSummaryStats;
}

export interface PersistedRoomSnapshot {
  state: AuctionRoomState;
  deck: Character[];
  roundStartingTurn: TeamId;
  playerTokens: {
    blue: string | null;
    red: string | null;
    host: string;
  };
}

export interface RulePreset {
  id: string;
  name: string;
  description: string;
  settings: Partial<GameSettings>;
}

export interface CharacterListResult {
  characters: Character[];
  total: number;
}

export interface ScenarioOption {
  id: string;
  title: string;
  description: string;
  categorySlug: string | 'all';
}
