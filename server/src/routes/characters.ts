import { randomUUID } from 'node:crypto';
import { Router, type RequestHandler } from 'express';
import {
  createCharacterSchema,
  formatZodError,
  updateCharacterSchema,
} from '@suaron/shared';
import type { IRepository } from '../db/repository.ts';

const LOCAL_IMAGE_PATH_REGEX =
  /^\/(?:api\/portraits\/[A-Za-z0-9_-]+(?:\.[A-Za-z0-9_-]+)*\.svg|uploads\/[A-Za-z0-9_-]+(?:\.[A-Za-z0-9_-]+)*\.(?:png|jpe?g|webp|gif))$/;

function isPrivateOrLoopbackHostname(rawHostname: string): boolean {
  const host = rawHostname.trim().toLowerCase().replace(/^\[|\]$/g, '');
  if (
    !host ||
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host === '0.0.0.0' ||
    host === '::1' ||
    host === '::'
  ) {
    return true;
  }
  if (/^127\./.test(host) || /^10\./.test(host) || /^192\.168\./.test(host)) {
    return true;
  }
  if (/^169\.254\./.test(host) || /^100\.(?:6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./.test(host)) {
    return true;
  }
  const match172 = host.match(/^172\.(\d{1,3})\./);
  if (match172) {
    const secondOctet = Number(match172[1]);
    if (secondOctet >= 16 && secondOctet <= 31) return true;
  }
  if (/^(?:fc|fd|fe80)[0-9a-f:]*$/i.test(host)) {
    return true;
  }
  return false;
}

function isAllowedImageUrl(
  url: string,
  allowExternalImageUrls: boolean
): boolean {
  const trimmed = url.trim();
  if (!trimmed) return true;
  if (trimmed.includes('..')) return false;
  if (LOCAL_IMAGE_PATH_REGEX.test(trimmed)) {
    return true;
  }
  if (!allowExternalImageUrls) {
    return false;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return false;
    }
    return !isPrivateOrLoopbackHostname(parsed.hostname);
  } catch {
    return false;
  }
}

export function createCharactersRouter(
  repo: IRepository,
  requireAdminAuth: RequestHandler,
  allowExternalImageUrls = false
): Router {
  const router = Router();

  router.get('/', async (req, res) => {
    const categoryId =
      typeof req.query.categoryId === 'string' && req.query.categoryId.trim()
        ? req.query.categoryId.trim()
        : undefined;
    const query =
      typeof req.query.q === 'string' && req.query.q.trim()
        ? req.query.q.trim()
        : undefined;

    const rawLimit =
      typeof req.query.limit === 'string' ? Number(req.query.limit) : NaN;
    const rawOffset =
      typeof req.query.offset === 'string' ? Number(req.query.offset) : 0;

    const limit =
      Number.isFinite(rawLimit) && rawLimit > 0
        ? Math.min(200, Math.floor(rawLimit))
        : 200;
    const offset =
      Number.isFinite(rawOffset) && rawOffset >= 0
        ? Math.floor(rawOffset)
        : 0;

    const [characters, total] = await Promise.all([
      repo.listCharacters(categoryId, query, { limit, offset }),
      repo.countCharacters(categoryId, query),
    ]);
    res.json({ characters, total });
  });

  router.post('/', requireAdminAuth, async (req, res) => {
    const parsed = createCharacterSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: formatZodError(parsed.error) });
      return;
    }

    if (!isAllowedImageUrl(parsed.data.imageUrl, allowExternalImageUrls)) {
      res.status(400).json({
        error:
          'Güvenlik politikası gereği harici görsel URL’leri kapalıdır. Yalnızca dosya yükleyin veya otomatik kart portresi kullanın.',
      });
      return;
    }

    const category = await repo.getCategoryById(parsed.data.categoryId);
    if (!category) {
      res.status(404).json({ error: 'Seçilen kategori bulunamadı.' });
      return;
    }

    const id = `char-${randomUUID()}`;
    const imageUrl =
      parsed.data.imageUrl.trim() || `/api/portraits/${id}.svg`;

    const character = await repo.createCharacter({
      id,
      categoryId: parsed.data.categoryId,
      name: parsed.data.name,
      description: parsed.data.description,
      imageUrl,
      basePrice: parsed.data.basePrice,
    });

    res.status(201).json({ character });
  });

  router.put('/:id', requireAdminAuth, async (req, res) => {
    const parsed = updateCharacterSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: formatZodError(parsed.error) });
      return;
    }

    if (
      parsed.data.imageUrl !== undefined &&
      !isAllowedImageUrl(parsed.data.imageUrl, allowExternalImageUrls)
    ) {
      res.status(400).json({
        error:
          'Güvenlik politikası gereği harici görsel URL’leri kapalıdır. Yalnızca dosya yükleyin veya otomatik kart portresi kullanın.',
      });
      return;
    }

    const rawId = Array.isArray(req.params.id)
      ? req.params.id[0]
      : req.params.id;
    const existing = await repo.getCharacterById(rawId ?? '');
    if (!existing) {
      res.status(404).json({ error: 'Karakter bulunamadı.' });
      return;
    }

    if (parsed.data.categoryId) {
      const targetCategory = await repo.getCategoryById(parsed.data.categoryId);
      if (!targetCategory) {
        res.status(404).json({ error: 'Hedef kategori bulunamadı.' });
        return;
      }
    }

    const nextImageUrl =
      parsed.data.imageUrl !== undefined
        ? parsed.data.imageUrl.trim() || `/api/portraits/${existing.id}.svg`
        : undefined;

    const updated = await repo.updateCharacter(existing.id, {
      ...parsed.data,
      imageUrl: nextImageUrl,
    });

    res.json({ character: updated });
  });

  router.delete('/:id', requireAdminAuth, async (req, res) => {
    const rawId = Array.isArray(req.params.id)
      ? req.params.id[0]
      : req.params.id;
    const deleted = await repo.deleteCharacter(rawId ?? '');
    if (!deleted) {
      res.status(404).json({ error: 'Karakter bulunamadı.' });
      return;
    }
    res.json({ ok: true });
  });

  return router;
}
