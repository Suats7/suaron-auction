import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type {
  Category,
  Character,
  ContentReportInput,
  ContentReportRecord,
  PersistedRoomSnapshot,
  RecentGameSummary,
} from '@suaron/shared';
import type {
  AppendAuctionEventInput,
  AuctionEventRecord,
  CreateCategoryInput,
  CreateCharacterInput,
  IRepository,
  ListCharactersOptions,
  UpdateCategoryInput,
  UpdateCharacterInput,
} from './repository.ts';
import { SCHEMA_SQL } from './schema.sql.ts';

interface CategoryRow {
  id: string;
  slug: string;
  name: string;
  description: string;
  accent_color: string;
  icon: string;
  is_custom: number;
  character_count?: number;
  created_at: string;
  updated_at: string;
}

interface CharacterRow {
  id: string;
  category_id: string;
  name: string;
  description: string;
  image_url: string;
  base_price: number | null;
  created_at: string;
  updated_at: string;
}

interface GameRow {
  snapshot_json: string;
}

interface EventRow {
  id: string;
  game_id: string;
  round_index: number;
  event_type: string;
  actor: string;
  amount: number | null;
  payload_json: string;
  created_at: string;
}

interface ReportRow {
  id: string;
  target_type: ContentReportRecord['targetType'];
  target_name: string;
  reason: string;
  details: string;
  created_at: string;
}

function mapCategory(row: CategoryRow): Category {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    description: row.description,
    accentColor: row.accent_color,
    icon: row.icon,
    isCustom: Boolean(row.is_custom),
    characterCount: row.character_count ?? 0,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapCharacter(row: CharacterRow): Character {
  return {
    id: row.id,
    categoryId: row.category_id,
    name: row.name,
    description: row.description,
    imageUrl: row.image_url,
    basePrice: row.base_price,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export class SqliteRepository implements IRepository {
  private readonly db: DatabaseSync;

  constructor(dbPath: string) {
    if (dbPath !== ':memory:') {
      mkdirSync(dirname(dbPath), { recursive: true });
    }
    this.db = new DatabaseSync(dbPath);
  }

  async init(): Promise<void> {
    this.db.exec('PRAGMA journal_mode = WAL;');
    this.db.exec('PRAGMA foreign_keys = ON;');
    this.db.exec(SCHEMA_SQL);
  }

  async close(): Promise<void> {
    this.db.close();
  }

  async listCategories(): Promise<Category[]> {
    const stmt = this.db.prepare(`
      SELECT
        c.*,
        COUNT(ch.id) AS character_count
      FROM categories c
      LEFT JOIN characters ch ON ch.category_id = c.id
      GROUP BY c.id
      ORDER BY c.is_custom ASC, c.created_at ASC, c.name ASC
    `);
    const rows = stmt.all() as unknown as CategoryRow[];
    return rows.map(mapCategory);
  }

  async getCategoryById(id: string): Promise<Category | null> {
    const stmt = this.db.prepare(`
      SELECT
        c.*,
        COUNT(ch.id) AS character_count
      FROM categories c
      LEFT JOIN characters ch ON ch.category_id = c.id
      WHERE c.id = ?
      GROUP BY c.id
    `);
    const row = stmt.get(id) as unknown as CategoryRow | undefined;
    return row ? mapCategory(row) : null;
  }

  async getCategoryBySlug(slug: string): Promise<Category | null> {
    const stmt = this.db.prepare(`
      SELECT
        c.*,
        COUNT(ch.id) AS character_count
      FROM categories c
      LEFT JOIN characters ch ON ch.category_id = c.id
      WHERE c.slug = ?
      GROUP BY c.id
    `);
    const row = stmt.get(slug) as unknown as CategoryRow | undefined;
    return row ? mapCategory(row) : null;
  }

  async createCategory(input: CreateCategoryInput): Promise<Category> {
    const now = new Date().toISOString();
    const stmt = this.db.prepare(`
      INSERT INTO categories (id, slug, name, description, accent_color, icon, is_custom, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    stmt.run(
      input.id,
      input.slug,
      input.name,
      input.description,
      input.accentColor,
      input.icon,
      input.isCustom ? 1 : 0,
      now,
      now
    );
    const created = await this.getCategoryById(input.id);
    if (!created) {
      throw new Error('Kategori oluşturuldu ancak okunamadı');
    }
    return created;
  }

  async updateCategory(
    id: string,
    input: UpdateCategoryInput
  ): Promise<Category | null> {
    const existing = await this.getCategoryById(id);
    if (!existing) return null;

    const now = new Date().toISOString();
    const stmt = this.db.prepare(`
      UPDATE categories
      SET slug = ?, name = ?, description = ?, accent_color = ?, icon = ?, updated_at = ?
      WHERE id = ?
    `);
    stmt.run(
      input.slug ?? existing.slug,
      input.name ?? existing.name,
      input.description ?? existing.description,
      input.accentColor ?? existing.accentColor,
      input.icon ?? existing.icon,
      now,
      id
    );
    return this.getCategoryById(id);
  }

  async deleteCategory(id: string): Promise<boolean> {
    const stmt = this.db.prepare('DELETE FROM categories WHERE id = ?');
    const result = stmt.run(id);
    return result.changes > 0;
  }

  private buildCharacterFilter(
    categoryId?: string,
    query?: string
  ): { whereClause: string; params: string[] } {
    const conditions: string[] = [];
    const params: string[] = [];

    if (categoryId) {
      conditions.push('category_id = ?');
      params.push(categoryId);
    }
    if (query && query.trim().length > 0) {
      const sanitized = query
        .trim()
        .slice(0, 80)
        .toLowerCase()
        .replace(/[\\%_]/g, '\\$&');
      conditions.push(
        "(LOWER(name) LIKE ? ESCAPE '\\' OR LOWER(description) LIKE ? ESCAPE '\\')"
      );
      const term = `%${sanitized}%`;
      params.push(term, term);
    }

    const whereClause =
      conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    return { whereClause, params };
  }

  async listCharacters(
    categoryId?: string,
    query?: string,
    options?: ListCharactersOptions
  ): Promise<Character[]> {
    const { whereClause, params } = this.buildCharacterFilter(categoryId, query);
    const sqlParams: Array<string | number> = [...params];
    let paginationClause = '';

    if (typeof options?.limit === 'number' && Number.isFinite(options.limit)) {
      const limit = Math.max(1, Math.floor(options.limit));
      const offset = Math.max(0, Math.floor(options.offset ?? 0));
      paginationClause = 'LIMIT ? OFFSET ?';
      sqlParams.push(limit, offset);
    }

    const stmt = this.db.prepare(`
      SELECT *
      FROM characters
      ${whereClause}
      ORDER BY created_at ASC, name ASC
      ${paginationClause}
    `);
    const rows = stmt.all(...sqlParams) as unknown as CharacterRow[];
    return rows.map(mapCharacter);
  }

  async countCharacters(categoryId?: string, query?: string): Promise<number> {
    const { whereClause, params } = this.buildCharacterFilter(categoryId, query);
    const stmt = this.db.prepare(`
      SELECT COUNT(*) AS total
      FROM characters
      ${whereClause}
    `);
    const row = stmt.get(...params) as unknown as { total: number } | undefined;
    return Number(row?.total ?? 0);
  }

  async seedBuiltInCatalog(
    categories: CreateCategoryInput[],
    characters: CreateCharacterInput[]
  ): Promise<void> {
    const now = new Date().toISOString();
    this.db.exec('BEGIN IMMEDIATE;');
    try {
      const countRow = this.db
        .prepare('SELECT COUNT(*) AS total FROM categories')
        .get() as unknown as { total: number } | undefined;
      const isFreshDb = Number(countRow?.total ?? 0) === 0;

      if (isFreshDb) {
        const insertCat = this.db.prepare(`
          INSERT OR IGNORE INTO categories (id, slug, name, description, accent_color, icon, is_custom, created_at, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        `);
        for (const cat of categories) {
          insertCat.run(
            cat.id,
            cat.slug,
            cat.name,
            cat.description,
            cat.accentColor,
            cat.icon,
            cat.isCustom ? 1 : 0,
            now,
            now
          );
        }
      }

      const existingCatRows = this.db
        .prepare('SELECT id FROM categories')
        .all() as unknown as Array<{ id: string }>;
      const validCategoryIds = new Set(existingCatRows.map((row) => row.id));

      const insertChar = this.db.prepare(`
        INSERT OR IGNORE INTO characters (id, category_id, name, description, image_url, base_price, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `);

      for (const ch of characters) {
        if (!validCategoryIds.has(ch.categoryId)) continue;
        insertChar.run(
          ch.id,
          ch.categoryId,
          ch.name,
          ch.description,
          ch.imageUrl,
          ch.basePrice,
          now,
          now
        );
      }

      this.db.exec('COMMIT;');
    } catch (err) {
      this.db.exec('ROLLBACK;');
      throw err;
    }
  }

  async replaceBuiltInCategoryPool(
    category: CreateCategoryInput,
    oldIdPrefix: string,
    characters: CreateCharacterInput[]
  ): Promise<void> {
    const now = new Date().toISOString();
    this.db.exec('BEGIN IMMEDIATE;');
    try {
      this.db
        .prepare(
          `
          UPDATE categories
          SET description = ?, updated_at = ?
          WHERE id = ?
        `
        )
        .run(category.description, now, category.id);

      const escapedPrefix = oldIdPrefix.replace(/[\\%_]/g, '\\$&');
      this.db
        .prepare(
          `
          DELETE FROM characters
          WHERE category_id = ? AND id LIKE ? ESCAPE '\\'
        `
        )
        .run(category.id, `${escapedPrefix}%`);

      const insertChar = this.db.prepare(`
        INSERT OR IGNORE INTO characters (id, category_id, name, description, image_url, base_price, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `);

      for (const ch of characters) {
        insertChar.run(
          ch.id,
          category.id,
          ch.name,
          ch.description,
          ch.imageUrl,
          ch.basePrice,
          now,
          now
        );
      }

      this.db.exec('COMMIT;');
    } catch (err) {
      this.db.exec('ROLLBACK;');
      throw err;
    }
  }

  async getCharacterById(id: string): Promise<Character | null> {
    const stmt = this.db.prepare('SELECT * FROM characters WHERE id = ?');
    const row = stmt.get(id) as unknown as CharacterRow | undefined;
    return row ? mapCharacter(row) : null;
  }

  async createCharacter(input: CreateCharacterInput): Promise<Character> {
    const now = new Date().toISOString();
    const stmt = this.db.prepare(`
      INSERT INTO characters (id, category_id, name, description, image_url, base_price, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    stmt.run(
      input.id,
      input.categoryId,
      input.name,
      input.description,
      input.imageUrl,
      input.basePrice,
      now,
      now
    );
    const created = await this.getCharacterById(input.id);
    if (!created) {
      throw new Error('Karakter oluşturuldu ancak okunamadı');
    }
    return created;
  }

  async updateCharacter(
    id: string,
    input: UpdateCharacterInput
  ): Promise<Character | null> {
    const existing = await this.getCharacterById(id);
    if (!existing) return null;

    const now = new Date().toISOString();
    const nextBasePrice =
      input.basePrice !== undefined ? input.basePrice : existing.basePrice;

    const stmt = this.db.prepare(`
      UPDATE characters
      SET category_id = ?, name = ?, description = ?, image_url = ?, base_price = ?, updated_at = ?
      WHERE id = ?
    `);
    stmt.run(
      input.categoryId ?? existing.categoryId,
      input.name ?? existing.name,
      input.description ?? existing.description,
      input.imageUrl ?? existing.imageUrl,
      nextBasePrice,
      now,
      id
    );
    return this.getCharacterById(id);
  }

  async deleteCharacter(id: string): Promise<boolean> {
    const stmt = this.db.prepare('DELETE FROM characters WHERE id = ?');
    const result = stmt.run(id);
    return result.changes > 0;
  }

  async saveGame(snapshot: PersistedRoomSnapshot): Promise<void> {
    const { state } = snapshot;
    const stmt = this.db.prepare(`
      INSERT INTO games (id, room_code, category_id, category_name, mode, status, settings_json, snapshot_json, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        status = excluded.status,
        settings_json = excluded.settings_json,
        snapshot_json = excluded.snapshot_json,
        updated_at = excluded.updated_at
    `);
    stmt.run(
      state.gameId,
      state.roomCode,
      state.categoryId,
      state.categoryName,
      state.mode,
      state.status,
      JSON.stringify(state.settings),
      JSON.stringify(snapshot),
      state.createdAt,
      state.updatedAt
    );
  }

  async getGameByCode(roomCode: string): Promise<PersistedRoomSnapshot | null> {
    const stmt = this.db.prepare(
      'SELECT snapshot_json FROM games WHERE room_code = ?'
    );
    const row = stmt.get(roomCode.toUpperCase()) as unknown as GameRow | undefined;
    if (!row) return null;
    return JSON.parse(row.snapshot_json) as PersistedRoomSnapshot;
  }

  async listRecentGames(limit = 12): Promise<RecentGameSummary[]> {
    const stmt = this.db.prepare(`
      SELECT snapshot_json
      FROM games
      ORDER BY updated_at DESC
      LIMIT ?
    `);
    const rows = stmt.all(limit) as unknown as GameRow[];
    return rows.map((row) => {
      const snap = JSON.parse(row.snapshot_json) as PersistedRoomSnapshot;
      const { state } = snap;
      return {
        gameId: state.gameId,
        categoryId: state.categoryId,
        categoryName: state.categoryName,
        mode: state.mode,
        status: state.status,
        blueName: state.players.blue.name,
        redName: state.players.red.name,
        blueSpent: state.players.blue.spentBudget,
        redSpent: state.players.red.spentBudget,
        winner: state.winner,
        updatedAt: state.updatedAt,
      };
    });
  }

  async createContentReport(
    id: string,
    input: ContentReportInput
  ): Promise<ContentReportRecord> {
    const now = new Date().toISOString();
    const stmt = this.db.prepare(`
      INSERT INTO content_reports (id, target_type, target_name, reason, details, created_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `);
    stmt.run(
      id,
      input.targetType,
      input.targetName,
      input.reason,
      input.details,
      now
    );
    return {
      id,
      ...input,
      createdAt: now,
    };
  }

  async listContentReports(limit = 50): Promise<ContentReportRecord[]> {
    const stmt = this.db.prepare(`
      SELECT *
      FROM content_reports
      ORDER BY created_at DESC
      LIMIT ?
    `);
    const rows = stmt.all(limit) as unknown as ReportRow[];
    return rows.map((row) => ({
      id: row.id,
      targetType: row.target_type,
      targetName: row.target_name,
      reason: row.reason,
      details: row.details,
      createdAt: row.created_at,
    }));
  }

  async appendAuctionEvent(event: AppendAuctionEventInput): Promise<void> {
    const stmt = this.db.prepare(`
      INSERT INTO auction_events (id, game_id, round_index, event_type, actor, amount, payload_json, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    stmt.run(
      event.id,
      event.gameId,
      event.roundIndex,
      event.eventType,
      event.actor,
      event.amount,
      JSON.stringify(event.payload),
      event.createdAt
    );
  }

  async listAuctionEvents(gameId: string): Promise<AuctionEventRecord[]> {
    const stmt = this.db.prepare(`
      SELECT *
      FROM auction_events
      WHERE game_id = ?
      ORDER BY created_at ASC
    `);
    const rows = stmt.all(gameId) as unknown as EventRow[];
    return rows.map((row) => ({
      id: row.id,
      gameId: row.game_id,
      roundIndex: row.round_index,
      eventType: row.event_type,
      actor: row.actor,
      amount: row.amount,
      payload: JSON.parse(row.payload_json) as Record<string, unknown>,
      createdAt: row.created_at,
    }));
  }
}
