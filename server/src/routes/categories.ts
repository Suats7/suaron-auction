import { randomUUID } from 'node:crypto';
import { Router, type RequestHandler } from 'express';
import {
  createCategorySchema,
  formatZodError,
  updateCategorySchema,
} from '@suaron/shared';
import type { IRepository } from '../db/repository.ts';

function slugifyTurkish(input: string): string {
  const map: Record<string, string> = {
    ç: 'c',
    Ç: 'c',
    ğ: 'g',
    Ğ: 'g',
    ı: 'i',
    İ: 'i',
    ö: 'o',
    Ö: 'o',
    ş: 's',
    Ş: 's',
    ü: 'u',
    Ü: 'u',
  };
  const replaced = input
    .split('')
    .map((ch) => map[ch] ?? ch)
    .join('')
    .toLowerCase();

  return (
    replaced
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48) || 'kategori'
  );
}

export function createCategoriesRouter(
  repo: IRepository,
  requireAdminAuth: RequestHandler
): Router {
  const router = Router();

  router.get('/', async (_req, res) => {
    const categories = await repo.listCategories();
    res.json({ categories });
  });

  router.post('/', requireAdminAuth, async (req, res) => {
    const parsed = createCategorySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: formatZodError(parsed.error) });
      return;
    }

    const baseSlug = slugifyTurkish(parsed.data.name);
    let slug = baseSlug;
    let suffix = 2;
    while (await repo.getCategoryBySlug(slug)) {
      slug = `${baseSlug}-${suffix}`;
      suffix += 1;
    }

    const category = await repo.createCategory({
      id: `cat-${randomUUID()}`,
      slug,
      name: parsed.data.name,
      description: parsed.data.description,
      accentColor: parsed.data.accentColor,
      icon: parsed.data.icon,
      isCustom: true,
    });

    res.status(201).json({ category });
  });

  router.put('/:id', requireAdminAuth, async (req, res) => {
    const parsed = updateCategorySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: formatZodError(parsed.error) });
      return;
    }

    const rawId = Array.isArray(req.params.id)
      ? req.params.id[0]
      : req.params.id;
    const existing = await repo.getCategoryById(rawId ?? '');
    if (!existing) {
      res.status(404).json({ error: 'Kategori bulunamadı.' });
      return;
    }

    let nextSlug: string | undefined;
    if (parsed.data.name && parsed.data.name !== existing.name) {
      const baseSlug = slugifyTurkish(parsed.data.name);
      let candidate = baseSlug;
      let suffix = 2;
      while (true) {
        const collision = await repo.getCategoryBySlug(candidate);
        if (!collision || collision.id === existing.id) break;
        candidate = `${baseSlug}-${suffix}`;
        suffix += 1;
      }
      nextSlug = candidate;
    }

    const updated = await repo.updateCategory(existing.id, {
      ...parsed.data,
      slug: nextSlug,
    });
    res.json({ category: updated });
  });

  router.delete('/:id', requireAdminAuth, async (req, res) => {
    const rawId = Array.isArray(req.params.id)
      ? req.params.id[0]
      : req.params.id;
    const deleted = await repo.deleteCategory(rawId ?? '');
    if (!deleted) {
      res.status(404).json({ error: 'Kategori bulunamadı.' });
      return;
    }
    res.json({ ok: true });
  });

  return router;
}
