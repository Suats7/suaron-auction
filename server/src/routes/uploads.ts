import { randomUUID } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import express, { Router, type RequestHandler } from 'express';

function detectImageExtension(buffer: Buffer): string | null {
  if (buffer.length < 12) return null;

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47
  ) {
    return 'png';
  }
  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'jpg';
  }
  // GIF: GIF8
  if (
    buffer[0] === 0x47 &&
    buffer[1] === 0x49 &&
    buffer[2] === 0x46 &&
    buffer[3] === 0x38
  ) {
    return 'gif';
  }
  // WEBP: RIFF....WEBP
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
    return 'webp';
  }
  return null;
}

export function createUploadsRouter(
  uploadsDir: string,
  requireAdminAuth: RequestHandler,
  uploadLimiter: RequestHandler
): Router {
  mkdirSync(uploadsDir, { recursive: true });
  const router = Router();

  router.post(
    '/',
    uploadLimiter,
    requireAdminAuth,
    express.raw({
      type: ['image/png', 'image/jpeg', 'image/webp', 'image/gif'],
      limit: '3mb',
    }),
    (req, res) => {
      const body = req.body;
      if (!Buffer.isBuffer(body) || body.length === 0) {
        res.status(400).json({
          error: 'Geçerli bir PNG, JPEG, WEBP veya GIF görseli gönderin (maks. 3MB).',
        });
        return;
      }

      const ext = detectImageExtension(body);
      if (!ext) {
        res.status(400).json({
          error: 'Dosya içeriği geçerli bir görsel formatıyla eşleşmiyor.',
        });
        return;
      }

      const fileName = `${randomUUID()}.${ext}`;
      const targetPath = join(uploadsDir, fileName);
      writeFileSync(targetPath, body);

      res.status(201).json({ url: `/uploads/${fileName}` });
    }
  );

  return router;
}
