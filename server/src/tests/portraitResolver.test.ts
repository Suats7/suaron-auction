import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { buildPortraitSvg } from '../routes/portraits.ts';
import { PortraitResolver } from '../services/portraitResolver.ts';

const VALID_JPEG = Buffer.from([
  0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01,
]);

describe('PortraitResolver & SVG card rendering', () => {
  const tempDirs: string[] = [];

  const makeTempDir = () => {
    const dir = mkdtempSync(join(tmpdir(), 'suaron-portrait-test-'));
    tempDirs.push(dir);
    return dir;
  };

  afterEach(() => {
    while (tempDirs.length > 0) {
      const dir = tempDirs.pop();
      if (dir) rmSync(dir, { recursive: true, force: true });
    }
  });

  it('shares cached portraits across all specialization variants and persists cleanly to disk', async () => {
    const cacheDir = makeTempDir();
    let apiCalls = 0;
    let imageCalls = 0;

    const mockFetch: typeof fetch = async (input) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.includes('wikipedia.org/w/api.php')) {
        apiCalls += 1;
        return new Response(
          JSON.stringify({
            query: {
              pages: {
                '101': {
                  title: 'İskender',
                  thumbnail: {
                    source:
                      'https://upload.wikimedia.org/wikipedia/commons/thumb/a/a1/Alexander.jpg/420px-Alexander.jpg',
                    width: 420,
                    height: 540,
                  },
                },
              },
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (url.includes('upload.wikimedia.org')) {
        imageCalls += 1;
        return new Response(VALID_JPEG, {
          status: 200,
          headers: { 'Content-Type': 'image/jpeg' },
        });
      }
      return new Response('not found', { status: 404 });
    };

    const resolver = new PortraitResolver({
      cacheDir,
      enabled: true,
      fetchImpl: mockFetch,
      minRequestIntervalMs: 0,
    });

    const first = await resolver.getPortraitDataUri({
      name: 'Büyük İskender · İkmal ve Kış Seferi Stratejisti',
      categorySlug: 'tarihi-liderler',
    });
    expect(first).toMatch(/^data:image\/jpeg;base64,/);
    expect(apiCalls).toBe(1);
    expect(imageCalls).toBe(1);

    // Different variant of the same base entity reuses memory cache with 0 network calls
    const second = await resolver.getPortraitDataUri({
      name: 'Büyük İskender · Meydan Savaşı Ustası',
      categorySlug: 'tarihi-liderler',
    });
    expect(second).toBe(first);
    expect(apiCalls).toBe(1);
    expect(imageCalls).toBe(1);

    // Disk persistence check via fresh resolver instance (and cachedOnly support)
    expect(readdirSync(cacheDir)).toHaveLength(1);
    const freshResolver = new PortraitResolver({
      cacheDir,
      enabled: false,
      fetchImpl: async () => {
        throw new Error('Should not fetch when cached on disk');
      },
    });
    const fromDisk = await freshResolver.getPortraitDataUri({
      name: 'Büyük İskender',
      categorySlug: 'tarihi-liderler',
      cachedOnly: true,
    });
    expect(fromDisk).toBe(first);
  });

  it('blocks non-allowlisted image hosts and invalid magic-byte responses', async () => {
    const cacheDir = makeTempDir();
    let mode: 'evil_host' | 'bad_magic' = 'evil_host';

    const mockFetch: typeof fetch = async (input) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.includes('wikipedia.org/w/api.php')) {
        return new Response(
          JSON.stringify({
            query: {
              pages: {
                '1': {
                  title: 'Test',
                  thumbnail: {
                    source:
                      mode === 'evil_host'
                        ? 'https://evil.example/payload.jpg'
                        : 'https://thumb.wikimedia.org/wikipedia/commons/bad.jpg',
                    width: 400,
                    height: 400,
                  },
                },
              },
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      return new Response(Buffer.from('<html>not-an-image</html>'), {
        status: 200,
        headers: { 'Content-Type': 'image/jpeg' },
      });
    };

    const resolver = new PortraitResolver({
      cacheDir,
      enabled: true,
      fetchImpl: mockFetch,
      minRequestIntervalMs: 0,
    });

    const rejectedHost = await resolver.getPortraitDataUri({
      name: 'Kötü Host Testi',
      categorySlug: 'tarihi-liderler',
    });
    expect(rejectedHost).toBeNull();

    mode = 'bad_magic';
    const rejectedBytes = await resolver.getPortraitDataUri({
      name: 'Bozuk Dosya Testi',
      categorySlug: 'tarihi-liderler',
    });
    expect(rejectedBytes).toBeNull();
    expect(readdirSync(cacheDir)).toHaveLength(0);
  });

  it('respects 429 rate-limit cooldown without throwing or caching permanent miss', async () => {
    const cacheDir = makeTempDir();
    let calls = 0;

    const mockFetch: typeof fetch = async () => {
      calls += 1;
      return new Response('You are making too many requests to the API.', {
        status: 429,
        headers: { 'Retry-After': '15' },
      });
    };

    const resolver = new PortraitResolver({
      cacheDir,
      enabled: true,
      fetchImpl: mockFetch,
      minRequestIntervalMs: 0,
    });

    const first = await resolver.getPortraitDataUri({
      name: 'Naim Süleymanoğlu',
      categorySlug: 'spor-arenasi',
    });
    expect(first).toBeNull();
    expect(calls).toBe(1);

    // Immediate subsequent call is suppressed by cooldown (0 extra fetch calls)
    const second = await resolver.getPortraitDataUri({
      name: 'Usain Bolt',
      categorySlug: 'spor-arenasi',
    });
    expect(second).toBeNull();
    expect(calls).toBe(1);

    // cachedOnly skips network even when cache is cold
    const cachedOnlyRes = await resolver.getPortraitDataUri({
      name: 'Aslan',
      categorySlug: 'doga-yirticilar',
      cachedOnly: true,
    });
    expect(cachedOnlyRes).toBeNull();
    expect(calls).toBe(1);
  });

  it('embeds photo cleanly in SVG without central initials crest and falls back offline', () => {
    const withPhoto = buildPortraitSvg({
      name: 'Büyük İskender · İkmal ve Kış Seferi Stratejisti',
      subtitle: 'Tarihi Liderler ve Dâhiler',
      accent: '#EAB308',
      badgeText: 'TARIHI LIDERLER',
      photoDataUri: `data:image/jpeg;base64,${VALID_JPEG.toString('base64')}`,
    });
    expect(withPhoto).toContain('preserveAspectRatio="xMidYMin slice"');
    expect(withPhoto).toContain('data:image/jpeg;base64,');
    expect(withPhoto).not.toContain('font-size="64"');
    expect(withPhoto).toContain('Büyük İskender');
    expect(withPhoto).toContain('İkmal ve Kış Seferi Stratejisti');

    const fallbackOffline = buildPortraitSvg({
      name: 'Büyük İskender · İkmal ve Kış Seferi Stratejisti',
      subtitle: 'Tarihi Liderler ve Dâhiler',
      accent: '#EAB308',
      badgeText: 'TARIHI LIDERLER',
      photoDataUri: null,
    });
    expect(fallbackOffline).toContain('font-size="64"');
    expect(fallbackOffline).toContain('Bİ');
  });
});
