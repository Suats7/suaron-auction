import type {
  Category,
  Character,
  ContentReportInput,
  ContentReportRecord,
  PersistedRoomSnapshot,
  RecentGameSummary,
} from '@suaron/shared';

export interface CreateCategoryInput {
  id: string;
  slug: string;
  name: string;
  description: string;
  accentColor: string;
  icon: string;
  isCustom: boolean;
}

export interface UpdateCategoryInput {
  slug?: string;
  name?: string;
  description?: string;
  accentColor?: string;
  icon?: string;
}

export interface CreateCharacterInput {
  id: string;
  categoryId: string;
  name: string;
  description: string;
  imageUrl: string;
  basePrice: number | null;
}

export interface UpdateCharacterInput {
  categoryId?: string;
  name?: string;
  description?: string;
  imageUrl?: string;
  basePrice?: number | null;
}

export interface ListCharactersOptions {
  limit?: number;
  offset?: number;
}

export interface AppendAuctionEventInput {
  id: string;
  gameId: string;
  roundIndex: number;
  eventType: string;
  actor: string;
  amount: number | null;
  payload: Record<string, unknown>;
  createdAt: string;
}

export interface AuctionEventRecord {
  id: string;
  gameId: string;
  roundIndex: number;
  eventType: string;
  actor: string;
  amount: number | null;
  payload: Record<string, unknown>;
  createdAt: string;
}

/**
 * Storage abstraction designed so SQLite can be swapped for PostgreSQL
 * without modifying the game engine, REST routes, or Socket.IO layer.
 */
export interface IRepository {
  init(): Promise<void>;
  close(): Promise<void>;

  listCategories(): Promise<Category[]>;
  getCategoryById(id: string): Promise<Category | null>;
  getCategoryBySlug(slug: string): Promise<Category | null>;
  createCategory(input: CreateCategoryInput): Promise<Category>;
  updateCategory(id: string, input: UpdateCategoryInput): Promise<Category | null>;
  deleteCategory(id: string): Promise<boolean>;

  listCharacters(
    categoryId?: string,
    query?: string,
    options?: ListCharactersOptions
  ): Promise<Character[]>;
  countCharacters(categoryId?: string, query?: string): Promise<number>;
  getCharacterById(id: string): Promise<Character | null>;
  createCharacter(input: CreateCharacterInput): Promise<Character>;
  updateCharacter(id: string, input: UpdateCharacterInput): Promise<Character | null>;
  deleteCharacter(id: string): Promise<boolean>;
  seedBuiltInCatalog(
    categories: CreateCategoryInput[],
    characters: CreateCharacterInput[]
  ): Promise<void>;
  replaceBuiltInCategoryPool(
    category: CreateCategoryInput,
    oldIdPrefix: string,
    characters: CreateCharacterInput[]
  ): Promise<void>;

  saveGame(snapshot: PersistedRoomSnapshot): Promise<void>;
  getGameByCode(roomCode: string): Promise<PersistedRoomSnapshot | null>;
  listRecentGames(limit?: number): Promise<RecentGameSummary[]>;

  appendAuctionEvent(event: AppendAuctionEventInput): Promise<void>;
  listAuctionEvents(gameId: string): Promise<AuctionEventRecord[]>;

  createContentReport(
    id: string,
    input: ContentReportInput
  ): Promise<ContentReportRecord>;
  listContentReports(limit?: number): Promise<ContentReportRecord[]>;
}
