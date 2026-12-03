import { randomUUID } from 'node:crypto';
import { Router, type RequestHandler } from 'express';
import { createReportSchema, formatZodError } from '@suaron/shared';
import type { IRepository } from '../db/repository.ts';

export function createReportsRouter(
  repo: IRepository,
  requireAdminAuth: RequestHandler,
  reportLimiter: RequestHandler
): Router {
  const router = Router();

  router.post('/', reportLimiter, async (req, res) => {
    const parsed = createReportSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: formatZodError(parsed.error) });
      return;
    }

    const report = await repo.createContentReport(randomUUID(), parsed.data);
    res.status(201).json({ report });
  });

  router.get('/', requireAdminAuth, async (_req, res) => {
    const reports = await repo.listContentReports(50);
    res.json({ reports });
  });

  return router;
}
