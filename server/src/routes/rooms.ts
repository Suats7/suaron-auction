import { Router, type RequestHandler } from 'express';
import { createRoomSchema, formatZodError } from '@suaron/shared';
import type { IRepository } from '../db/repository.ts';
import { listScenariosForCategory } from '../db/scenarios.ts';
import type { RoomManager } from '../engine/roomManager.ts';

export function createRoomsRouter(
  repo: IRepository,
  roomManager: RoomManager,
  createRoomLimiter: RequestHandler,
  hidePublicRecentGames = false
): Router {
  const router = Router();

  router.get('/scenarios', async (req, res) => {
    const categoryId =
      typeof req.query.categoryId === 'string' && req.query.categoryId.trim()
        ? req.query.categoryId.trim()
        : undefined;
    const category = categoryId ? await repo.getCategoryById(categoryId) : null;
    const scenarios = listScenariosForCategory(category?.slug);
    res.json({ scenarios });
  });

  router.post('/rooms', createRoomLimiter, async (req, res) => {
    const parsed = createRoomSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: formatZodError(parsed.error) });
      return;
    }

    try {
      const created = await roomManager.createRoom({
        categoryId: parsed.data.categoryId,
        mode: parsed.data.mode,
        hostRole: parsed.data.hostRole,
        blueName: parsed.data.blueName,
        redName: parsed.data.redName,
        scenarioTitle: parsed.data.scenarioTitle,
        scenarioDescription: parsed.data.scenarioDescription,
        settings: parsed.data.settings,
      });
      res.status(201).json(created);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Oda oluşturulurken hata oluştu.';
      res.status(400).json({ error: message });
    }
  });

  router.get('/rooms/:code', async (req, res) => {
    const snapshot = await roomManager.getRoomSnapshot(req.params.code ?? '');
    if (!snapshot) {
      res.status(404).json({ error: 'Oda bulunamadı.' });
      return;
    }
    res.json(snapshot);
  });

  router.get('/games/recent', async (_req, res) => {
    if (hidePublicRecentGames) {
      res.json({ games: [] });
      return;
    }
    const games = await repo.listRecentGames(12);
    res.json({ games });
  });

  return router;
}
