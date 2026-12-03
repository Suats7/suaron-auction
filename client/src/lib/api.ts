import type {
  AdminStatusResponse,
  AuctionRoomState,
  Category,
  Character,
  CharacterListResult,
  ContentReportInput,
  ContentReportRecord,
  CreateRoomResponse,
  GameMode,
  GameSettings,
  GameSummaryStats,
  HostRoleMode,
  RecentGameSummary,
  ScenarioOption,
} from '@suaron/shared';

const ADMIN_KEY_STORAGE = 'suaron_admin_api_key';

export function getStoredAdminKey(): string {
  try {
    return sessionStorage.getItem(ADMIN_KEY_STORAGE) ?? '';
  } catch {
    return '';
  }
}

export function setStoredAdminKey(key: string): void {
  try {
    const trimmed = key.trim();
    if (trimmed) {
      sessionStorage.setItem(ADMIN_KEY_STORAGE, trimmed);
    } else {
      sessionStorage.removeItem(ADMIN_KEY_STORAGE);
    }
  } catch {
    // ignore storage errors
  }
}

function buildAdminHeaders(extra?: Record<string, string>): Record<string, string> {
  const headers: Record<string, string> = { ...extra };
  const adminKey = getStoredAdminKey();
  if (adminKey) {
    headers['x-admin-key'] = adminKey;
  }
  return headers;
}

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    credentials: 'same-origin',
    ...init,
  });
  const data = (await response.json().catch(() => ({}))) as {
    error?: string;
  } & T;
  if (!response.ok) {
    throw new Error(data.error ?? `İstek başarısız (${response.status})`);
  }
  return data;
}

export const api = {
  async getAccessStatus(): Promise<{ protected: boolean; authorized: boolean }> {
    return requestJson<{ protected: boolean; authorized: boolean }>(
      '/api/access/status'
    );
  },

  async loginAccess(passcode: string): Promise<{ ok: boolean }> {
    return requestJson<{ ok: boolean }>('/api/access/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ passcode }),
    });
  },

  async logoutAccess(): Promise<{ ok: boolean }> {
    return requestJson<{ ok: boolean }>('/api/access/logout', {
      method: 'POST',
    });
  },

  async getAdminStatus(): Promise<AdminStatusResponse> {
    return requestJson<AdminStatusResponse>('/api/admin/status', {
      headers: buildAdminHeaders(),
    });
  },

  async listCategories(): Promise<Category[]> {
    const res = await requestJson<{ categories: Category[] }>('/api/categories');
    return res.categories;
  },

  async createCategory(payload: {
    name: string;
    description: string;
    accentColor: string;
    icon: string;
  }): Promise<Category> {
    const res = await requestJson<{ category: Category }>('/api/categories', {
      method: 'POST',
      headers: buildAdminHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    });
    return res.category;
  },

  async updateCategory(
    id: string,
    payload: Partial<{
      name: string;
      description: string;
      accentColor: string;
      icon: string;
    }>
  ): Promise<Category> {
    const res = await requestJson<{ category: Category }>(
      `/api/categories/${encodeURIComponent(id)}`,
      {
        method: 'PUT',
        headers: buildAdminHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify(payload),
      }
    );
    return res.category;
  },

  async deleteCategory(id: string): Promise<void> {
    await requestJson<{ ok: boolean }>(
      `/api/categories/${encodeURIComponent(id)}`,
      { method: 'DELETE', headers: buildAdminHeaders() }
    );
  },

  async listCharactersPage(
    categoryId?: string,
    q?: string,
    options?: { limit?: number; offset?: number }
  ): Promise<CharacterListResult> {
    const params = new URLSearchParams();
    if (categoryId) params.set('categoryId', categoryId);
    if (q) params.set('q', q);
    if (typeof options?.limit === 'number') {
      params.set('limit', String(options.limit));
    }
    if (typeof options?.offset === 'number') {
      params.set('offset', String(options.offset));
    }
    const qs = params.toString();
    const res = await requestJson<{ characters: Character[]; total?: number }>(
      `/api/characters${qs ? `?${qs}` : ''}`
    );
    return {
      characters: res.characters,
      total: typeof res.total === 'number' ? res.total : res.characters.length,
    };
  },

  async listCharacters(categoryId?: string, q?: string): Promise<Character[]> {
    const res = await this.listCharactersPage(categoryId, q);
    return res.characters;
  },

  async listScenarios(categoryId?: string): Promise<ScenarioOption[]> {
    const params = new URLSearchParams();
    if (categoryId) params.set('categoryId', categoryId);
    const qs = params.toString();
    const res = await requestJson<{ scenarios: ScenarioOption[] }>(
      `/api/scenarios${qs ? `?${qs}` : ''}`
    );
    return res.scenarios;
  },

  async createCharacter(payload: {
    categoryId: string;
    name: string;
    description: string;
    imageUrl: string;
    basePrice: number | null;
  }): Promise<Character> {
    const res = await requestJson<{ character: Character }>('/api/characters', {
      method: 'POST',
      headers: buildAdminHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    });
    return res.character;
  },

  async updateCharacter(
    id: string,
    payload: Partial<{
      categoryId: string;
      name: string;
      description: string;
      imageUrl: string;
      basePrice: number | null;
    }>
  ): Promise<Character> {
    const res = await requestJson<{ character: Character }>(
      `/api/characters/${encodeURIComponent(id)}`,
      {
        method: 'PUT',
        headers: buildAdminHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify(payload),
      }
    );
    return res.character;
  },

  async deleteCharacter(id: string): Promise<void> {
    await requestJson<{ ok: boolean }>(
      `/api/characters/${encodeURIComponent(id)}`,
      { method: 'DELETE', headers: buildAdminHeaders() }
    );
  },

  async uploadImage(file: File): Promise<string> {
    const response = await fetch('/api/uploads', {
      method: 'POST',
      credentials: 'same-origin',
      headers: buildAdminHeaders({ 'Content-Type': file.type }),
      body: file,
    });
    const data = (await response.json().catch(() => ({}))) as {
      url?: string;
      error?: string;
    };
    if (!response.ok || !data.url) {
      throw new Error(data.error ?? 'Görsel yüklenemedi.');
    }
    return data.url;
  },

  async submitReport(
    payload: ContentReportInput
  ): Promise<ContentReportRecord> {
    const res = await requestJson<{ report: ContentReportRecord }>(
      '/api/reports',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      }
    );
    return res.report;
  },

  async createRoom(payload: {
    categoryId: string;
    mode: GameMode;
    hostRole: HostRoleMode;
    blueName: string;
    redName: string;
    scenarioTitle?: string;
    scenarioDescription?: string;
    settings?: Partial<GameSettings>;
  }): Promise<CreateRoomResponse> {
    return requestJson<CreateRoomResponse>('/api/rooms', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
  },

  async getRoom(
    roomCode: string
  ): Promise<{ state: AuctionRoomState; summary: GameSummaryStats }> {
    return requestJson<{ state: AuctionRoomState; summary: GameSummaryStats }>(
      `/api/rooms/${encodeURIComponent(roomCode.toUpperCase())}`
    );
  },

  async listRecentGames(): Promise<RecentGameSummary[]> {
    const res = await requestJson<{ games: RecentGameSummary[] }>(
      '/api/games/recent'
    );
    return res.games;
  },
};
