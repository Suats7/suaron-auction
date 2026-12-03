import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Character } from '@suaron/shared';

export interface PortraitResolverOptions {
  cacheDir: string;
  enabled: boolean;
  fetchImpl?: typeof fetch;
  minRequestIntervalMs?: number;
  maxConcurrent?: number;
  maxMemoryEntries?: number;
}

export interface GetPortraitOptions {
  name: string;
  categorySlug: string;
  cachedOnly?: boolean;
}

const ALLOWED_IMAGE_HOSTS = new Set([
  'upload.wikimedia.org',
  'thumb.wikimedia.org',
]);

const WIKIMEDIA_USER_AGENT =
  'SuaronAuction/1.0 (https://github.com/suaron-auction; suaron@localhost)';

const MAX_IMAGE_BYTES = 1_572_864; // 1.5 MB
const MIN_IMAGE_DIMENSION = 120;
const REQUEST_TIMEOUT_MS = 4_500;
const RATE_LIMIT_COOLDOWN_MS = 15_000;
const NEGATIVE_CACHE_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours

const CATEGORY_HINTS: Record<string, string> = {
  'tarihi-liderler': 'komutan lider',
  'doga-yirticilar': 'hayvan',
  'antik-mitoloji': 'mitoloji',
  'dunya-sehirleri': 'şehir',
  'dunya-mutfagi': 'yemek',
  'spor-arenasi': 'sporcu',
  'klasik-edebiyat': 'roman karakter',
  'tarihi-icatlar': 'icat',
  'meslekler-ve-uzmanlar': 'meslek',
  'uzay-ve-kozmos': 'uzay astronomi',
};

const CACHE_FORMATS: Array<{ ext: string; mime: string }> = [
  { ext: 'jpg', mime: 'image/jpeg' },
  { ext: 'png', mime: 'image/png' },
  { ext: 'webp', mime: 'image/webp' },
  { ext: 'gif', mime: 'image/gif' },
];

interface DetectedImageFormat {
  ext: string;
  mime: string;
}

function detectImageFormat(buffer: Buffer): DetectedImageFormat | null {
  if (buffer.length < 12) return null;

  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { ext: 'jpg', mime: 'image/jpeg' };
  }
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47
  ) {
    return { ext: 'png', mime: 'image/png' };
  }
  if (
    buffer[0] === 0x52 &&
    buffer[1] === 0x49 &&
    buffer[2] === 0x46 &&
    buffer[3] === 0x46 &&
    buffer[8] === 0x57 &&
    buffer[9] === 0x45 &&
    buffer[10] === 0x42 &&
    buffer[11] === 0x50
  ) {
    return { ext: 'webp', mime: 'image/webp' };
  }
  if (
    buffer[0] === 0x47 &&
    buffer[1] === 0x49 &&
    buffer[2] === 0x46 &&
    buffer[3] === 0x38
  ) {
    return { ext: 'gif', mime: 'image/gif' };
  }
  return null;
}

export function extractBasePortraitName(rawName: string): string {
  const firstSegment = rawName.split(' · ')[0] ?? rawName;
  return firstSegment.trim();
}

function cleanSearchTitle(baseName: string): string {
  return baseName.replace(/\s*\([^)]*\)/g, '').trim() || baseName.trim();
}

function isSafeImageUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    return (
      parsed.protocol === 'https:' &&
      ALLOWED_IMAGE_HOSTS.has(parsed.hostname.toLowerCase())
    );
  } catch {
    return false;
  }
}

interface MediaWikiPage {
  index?: number;
  title?: string;
  thumbnail?: {
    source?: string;
    width?: number;
    height?: number;
  };
  pageprops?: {
    disambiguation?: string;
  };
}

interface MediaWikiQueryResponse {
  query?: {
    pages?: Record<string, MediaWikiPage>;
  };
}

type JsonFetchResult =
  | { status: 'ok'; pages: MediaWikiPage[] }
  | { status: 'rate_limited' }
  | { status: 'error' };

type ImageFetchResult =
  | { status: 'ok'; buffer: Buffer; format: DetectedImageFormat }
  | { status: 'rate_limited' }
  | { status: 'invalid' };

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export class PortraitResolver {
  private readonly cacheDir: string;
  private readonly enabled: boolean;
  private readonly fetchFn: typeof fetch;
  private readonly minRequestIntervalMs: number;
  private readonly maxConcurrent: number;
  private readonly maxMemoryEntries: number;

  private readonly memoryCache = new Map<string, string>();
  private readonly negativeCache = new Map<string, number>();
  private readonly inFlightLookups = new Map<string, Promise<string | null>>();

  private activeTasks = 0;
  private waitQueue: Array<() => void> = [];
  private lastNetworkRequestAt = 0;
  private cooldownUntil = 0;

  constructor(options: PortraitResolverOptions) {
    this.cacheDir = options.cacheDir;
    this.enabled = options.enabled;
    this.fetchFn = options.fetchImpl ?? fetch;
    this.minRequestIntervalMs = options.minRequestIntervalMs ?? 180;
    this.maxConcurrent = Math.max(1, options.maxConcurrent ?? 2);
    this.maxMemoryEntries = Math.max(20, options.maxMemoryEntries ?? 120);
  }

  getCacheKey(categorySlug: string, rawName: string): string {
    const baseName = extractBasePortraitName(rawName).toLocaleLowerCase('tr');
    const normalizedSlug = categorySlug.trim().toLocaleLowerCase('tr');
    return createHash('sha256')
      .update(`${normalizedSlug}::${baseName}`)
      .digest('hex')
      .slice(0, 24);
  }

  private setMemoryCache(key: string, dataUri: string): void {
    if (this.memoryCache.has(key)) {
      this.memoryCache.delete(key);
    } else if (this.memoryCache.size >= this.maxMemoryEntries) {
      const oldestKey = this.memoryCache.keys().next().value;
      if (oldestKey !== undefined) {
        this.memoryCache.delete(oldestKey);
      }
    }
    this.memoryCache.set(key, dataUri);
  }

  private readFromDisk(cacheKey: string): string | null {
    for (const fmt of CACHE_FORMATS) {
      const filePath = join(this.cacheDir, `${cacheKey}.${fmt.ext}`);
      if (!existsSync(filePath)) continue;
      try {
        const buffer = readFileSync(filePath);
        const detected = detectImageFormat(buffer);
        if (!detected || buffer.length > MAX_IMAGE_BYTES) continue;
        const dataUri = `data:${detected.mime};base64,${buffer.toString('base64')}`;
        this.setMemoryCache(cacheKey, dataUri);
        return dataUri;
      } catch {
        // Ignore corrupt or unreadable cache files
      }
    }
    return null;
  }

  private saveToDisk(
    cacheKey: string,
    buffer: Buffer,
    format: DetectedImageFormat
  ): string {
    mkdirSync(this.cacheDir, { recursive: true });
    const filePath = join(this.cacheDir, `${cacheKey}.${format.ext}`);
    writeFileSync(filePath, buffer);
    const dataUri = `data:${format.mime};base64,${buffer.toString('base64')}`;
    this.setMemoryCache(cacheKey, dataUri);
    return dataUri;
  }

  private async withRateLimitSlot<T>(task: () => Promise<T>): Promise<T> {
    if (this.activeTasks >= this.maxConcurrent) {
      await new Promise<void>((resolve) => {
        this.waitQueue.push(resolve);
      });
    }
    this.activeTasks += 1;
    try {
      const now = Date.now();
      const waitMs =
        this.minRequestIntervalMs > 0
          ? Math.max(0, this.lastNetworkRequestAt + this.minRequestIntervalMs - now)
          : 0;
      if (waitMs > 0) {
        await delay(waitMs);
      }
      this.lastNetworkRequestAt = Date.now();
      return await task();
    } finally {
      this.activeTasks -= 1;
      const next = this.waitQueue.shift();
      if (next) next();
    }
  }

  private triggerCooldown(retryAfterHeader: string | null): void {
    const parsedSec = retryAfterHeader ? Number(retryAfterHeader) : NaN;
    const headerMs =
      Number.isFinite(parsedSec) && parsedSec > 0
        ? Math.min(60_000, Math.floor(parsedSec * 1000))
        : RATE_LIMIT_COOLDOWN_MS;
    this.cooldownUntil = Math.max(
      this.cooldownUntil,
      Date.now() + Math.max(RATE_LIMIT_COOLDOWN_MS, headerMs)
    );
  }

  private async queryMediaWiki(url: string): Promise<JsonFetchResult> {
    if (Date.now() < this.cooldownUntil) {
      return { status: 'rate_limited' };
    }
    return this.withRateLimitSlot(async () => {
      if (Date.now() < this.cooldownUntil) {
        return { status: 'rate_limited' };
      }
      try {
        const res = await this.fetchFn(url, {
          headers: {
            'User-Agent': WIKIMEDIA_USER_AGENT,
            Accept: 'application/json',
          },
          signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
        });
        if (res.status === 429 || res.status >= 500) {
          this.triggerCooldown(res.headers.get('retry-after'));
          return { status: 'rate_limited' };
        }
        if (!res.ok) {
          return { status: 'error' };
        }
        const json = (await res.json()) as MediaWikiQueryResponse;
        const rawPages = Object.values(json.query?.pages ?? {});
        rawPages.sort((a, b) => (a.index ?? 99) - (b.index ?? 99));
        return { status: 'ok', pages: rawPages };
      } catch {
        return { status: 'error' };
      }
    });
  }

  private pickValidThumbnailUrl(pages: MediaWikiPage[]): string | null {
    for (const page of pages) {
      if (page.pageprops?.disambiguation !== undefined) continue;
      const thumb = page.thumbnail;
      if (!thumb?.source) continue;
      if (
        typeof thumb.width === 'number' &&
        thumb.width < MIN_IMAGE_DIMENSION
      ) {
        continue;
      }
      if (
        typeof thumb.height === 'number' &&
        thumb.height < MIN_IMAGE_DIMENSION
      ) {
        continue;
      }
      if (!isSafeImageUrl(thumb.source)) {
        continue;
      }
      return thumb.source;
    }
    return null;
  }

  private async downloadValidatedImage(url: string): Promise<ImageFetchResult> {
    if (!isSafeImageUrl(url)) {
      return { status: 'invalid' };
    }
    if (Date.now() < this.cooldownUntil) {
      return { status: 'rate_limited' };
    }

    return this.withRateLimitSlot(async () => {
      if (Date.now() < this.cooldownUntil) {
        return { status: 'rate_limited' };
      }
      try {
        const res = await this.fetchFn(url, {
          headers: { 'User-Agent': WIKIMEDIA_USER_AGENT },
          signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
        });
        if (res.status === 429 || res.status >= 500) {
          this.triggerCooldown(res.headers.get('retry-after'));
          return { status: 'rate_limited' };
        }
        if (!res.ok) {
          return { status: 'invalid' };
        }
        const finalUrl = res.url || url;
        if (!isSafeImageUrl(finalUrl)) {
          return { status: 'invalid' };
        }
        const lenHeader = Number(res.headers.get('content-length') ?? '0');
        if (Number.isFinite(lenHeader) && lenHeader > MAX_IMAGE_BYTES) {
          return { status: 'invalid' };
        }
        const buffer = Buffer.from(await res.arrayBuffer());
        if (buffer.length === 0 || buffer.length > MAX_IMAGE_BYTES) {
          return { status: 'invalid' };
        }
        const format = detectImageFormat(buffer);
        if (!format) {
          return { status: 'invalid' };
        }
        return { status: 'ok', buffer, format };
      } catch {
        return { status: 'invalid' };
      }
    });
  }

  private async resolveFromWikimedia(
    rawName: string,
    categorySlug: string,
    cacheKey: string
  ): Promise<string | null> {
    const cleanName = cleanSearchTitle(extractBasePortraitName(rawName));
    if (!cleanName) return null;

    let hitRateLimit = false;
    let candidateThumb: string | null = null;

    // 1. Direct exact/redirect title lookup on Turkish Wikipedia
    const directUrl =
      'https://tr.wikipedia.org/w/api.php?action=query' +
      `&titles=${encodeURIComponent(cleanName)}` +
      '&redirects=1&prop=pageimages|pageprops&piprop=thumbnail&pithumbsize=420&format=json';
    const directRes = await this.queryMediaWiki(directUrl);
    if (directRes.status === 'rate_limited') {
      hitRateLimit = true;
    } else if (directRes.status === 'ok') {
      candidateThumb = this.pickValidThumbnailUrl(directRes.pages);
    }

    // 2. Turkish Wikipedia search fallback with category hint
    if (!candidateThumb && !hitRateLimit) {
      const hint = CATEGORY_HINTS[categorySlug] ?? '';
      const searchQuery = hint ? `${cleanName} ${hint}` : cleanName;
      const trSearchUrl =
        'https://tr.wikipedia.org/w/api.php?action=query&generator=search' +
        `&gsrsearch=${encodeURIComponent(searchQuery)}` +
        '&gsrlimit=4&prop=pageimages|pageprops&piprop=thumbnail&pithumbsize=420&format=json';
      const trSearchRes = await this.queryMediaWiki(trSearchUrl);
      if (trSearchRes.status === 'rate_limited') {
        hitRateLimit = true;
      } else if (trSearchRes.status === 'ok') {
        candidateThumb = this.pickValidThumbnailUrl(trSearchRes.pages);
      }
    }

    // 3. English Wikipedia search fallback
    if (!candidateThumb && !hitRateLimit) {
      const enSearchUrl =
        'https://en.wikipedia.org/w/api.php?action=query&generator=search' +
        `&gsrsearch=${encodeURIComponent(cleanName)}` +
        '&gsrlimit=3&prop=pageimages|pageprops&piprop=thumbnail&pithumbsize=420&format=json';
      const enSearchRes = await this.queryMediaWiki(enSearchUrl);
      if (enSearchRes.status === 'rate_limited') {
        hitRateLimit = true;
      } else if (enSearchRes.status === 'ok') {
        candidateThumb = this.pickValidThumbnailUrl(enSearchRes.pages);
      }
    }

    if (!candidateThumb) {
      if (!hitRateLimit) {
        this.negativeCache.set(cacheKey, Date.now() + NEGATIVE_CACHE_TTL_MS);
      }
      return null;
    }

    const downloadRes = await this.downloadValidatedImage(candidateThumb);
    if (downloadRes.status === 'ok') {
      return this.saveToDisk(cacheKey, downloadRes.buffer, downloadRes.format);
    }
    if (downloadRes.status !== 'rate_limited') {
      this.negativeCache.set(cacheKey, Date.now() + NEGATIVE_CACHE_TTL_MS);
    }
    return null;
  }

  async getPortraitDataUri(options: GetPortraitOptions): Promise<string | null> {
    const cacheKey = this.getCacheKey(options.categorySlug, options.name);

    const memHit = this.memoryCache.get(cacheKey);
    if (memHit) {
      // Refresh LRU recency
      this.memoryCache.delete(cacheKey);
      this.memoryCache.set(cacheKey, memHit);
      return memHit;
    }

    const diskHit = this.readFromDisk(cacheKey);
    if (diskHit) {
      return diskHit;
    }

    if (options.cachedOnly || !this.enabled) {
      return null;
    }

    const negUntil = this.negativeCache.get(cacheKey);
    if (negUntil && Date.now() < negUntil) {
      return null;
    }

    const existingFlight = this.inFlightLookups.get(cacheKey);
    if (existingFlight) {
      return existingFlight;
    }

    const lookupPromise = this.resolveFromWikimedia(
      options.name,
      options.categorySlug,
      cacheKey
    ).finally(() => {
      this.inFlightLookups.delete(cacheKey);
    });
    this.inFlightLookups.set(cacheKey, lookupPromise);
    return lookupPromise;
  }

  prefetchCharacters(characters: Character[], categorySlug: string): void {
    if (!this.enabled || characters.length === 0) return;

    const uniqueByBase = new Map<string, Character>();
    for (const ch of characters) {
      const key = this.getCacheKey(categorySlug, ch.name);
      if (!uniqueByBase.has(key)) {
        uniqueByBase.set(key, ch);
      }
    }

    void (async () => {
      for (const ch of uniqueByBase.values()) {
        if (Date.now() < this.cooldownUntil) break;
        await this.getPortraitDataUri({
          name: ch.name,
          categorySlug,
        }).catch(() => null);
      }
    })();
  }
}
