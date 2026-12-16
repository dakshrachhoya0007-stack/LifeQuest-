import fs from 'fs';
import path from 'path';
import type { Express, Request, Response } from 'express';
import { resolveOptionalViewerId, resolveVerifiedCaller } from './authGuard.ts';

const MAX_AVATAR_BYTES = 2 * 1024 * 1024; // 2 MB strict limit

type AllowedAvatarExt = 'png' | 'jpg' | 'webp';

interface DetectedImageType {
  ext: AllowedAvatarExt;
  mime: 'image/png' | 'image/jpeg' | 'image/webp';
}

function detectImageMagicBytes(buf: Buffer): DetectedImageType | null {
  if (!buf || buf.length < 12) return null;
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return { ext: 'png', mime: 'image/png' };
  }
  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return { ext: 'jpg', mime: 'image/jpeg' };
  }
  // WebP: RIFF....WEBP
  if (
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return { ext: 'webp', mime: 'image/webp' };
  }
  return null;
}

function sanitizeUidForFilename(userId: string): string {
  return userId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64);
}

function isOwnedSupabaseAvatarUrl(rawUrl: string, userId: string): boolean {
  try {
    const u = new URL(rawUrl);
    if (u.protocol !== 'https:' && u.hostname !== 'localhost' && u.hostname !== '127.0.0.1') {
      return false;
    }
    const cleanPath = u.pathname;
    const expectedPrefix = `/storage/v1/object/public/avatars/${userId}/`;
    return cleanPath.startsWith(expectedPrefix) && !cleanPath.includes('..');
  } catch {
    return false;
  }
}

export function createAvatarStorageService(
  rootDir: string,
  deps?: {
    onAvatarUpdated?: (userId: string, avatarUrl: string | null) => void;
    canViewIdentity?: (targetId: string, viewerId: string | null) => boolean;
    getFallbackAvatarUrl?: (userId: string) => string | null;
  }
) {
  const UPLOAD_DIR = path.join(rootDir, '.lifequest_uploads', 'avatars');
  const AVATAR_META_PATH = path.join(rootDir, '.lifequest_avatars.json');

  const ensureDir = () => {
    if (!fs.existsSync(UPLOAD_DIR)) {
      fs.mkdirSync(UPLOAD_DIR, { recursive: true });
    }
  };

  const readMeta = (): Record<string, { avatarUrl: string | null; fileName?: string | null; updatedAt: string }> => {
    try {
      if (fs.existsSync(AVATAR_META_PATH)) {
        const parsed = JSON.parse(fs.readFileSync(AVATAR_META_PATH, 'utf8'));
        if (parsed && typeof parsed === 'object') return parsed;
      }
    } catch {
      // ignore
    }
    return {};
  };

  const writeMeta = (
    meta: Record<string, { avatarUrl: string | null; fileName?: string | null; updatedAt: string }>
  ) => {
    fs.writeFileSync(AVATAR_META_PATH, JSON.stringify(meta, null, 2), 'utf8');
  };

  const removeLocalAvatarFile = (fileName?: string | null) => {
    if (!fileName) return;
    const safeName = path.basename(fileName);
    const full = path.resolve(UPLOAD_DIR, safeName);
    if (!full.startsWith(path.resolve(UPLOAD_DIR) + path.sep)) return;
    if (fs.existsSync(full)) {
      try {
        fs.unlinkSync(full);
      } catch {
        // ignore cleanup error
      }
    }
  };

  const getAvatarUrlSync = (userId: string): string | null => {
    const meta = readMeta();
    return meta[userId]?.avatarUrl || null;
  };

  const registerRoutes = (app: Express) => {
    app.get('/api/profile/avatar', async (req: Request, res: Response) => {
      const auth = await resolveVerifiedCaller(req);
      if (!auth.ok || !auth.userId) {
        res.status(auth.status || 401).json({ success: false, error: auth.error });
        return;
      }
      const meta = readMeta();
      res.json({
        success: true,
        avatarUrl: meta[auth.userId]?.avatarUrl || null,
      });
    });

    app.post('/api/profile/avatars/resolve', async (req: Request, res: Response) => {
      const auth = await resolveVerifiedCaller(req);
      const viewerId = auth.ok && auth.userId ? auth.userId : await resolveOptionalViewerId(req);
      const body = req.body && typeof req.body === 'object' ? req.body : {};
      const userIds: string[] = Array.isArray(body.userIds)
        ? body.userIds.map((id: unknown) => String(id || '').trim()).filter(Boolean).slice(0, 150)
        : [];
      const meta = readMeta();
      const avatars: Record<string, string | null> = {};
      for (const targetId of userIds) {
        if (deps?.canViewIdentity && !deps.canViewIdentity(targetId, viewerId)) {
          avatars[targetId] = null;
          continue;
        }
        const resolved =
          meta[targetId]?.avatarUrl ??
          deps?.getFallbackAvatarUrl?.(targetId) ??
          null;
        avatars[targetId] = resolved || null;
      }
      res.json({ success: true, avatars });
    });

    app.post('/api/profile/avatar', async (req: Request, res: Response) => {
      const body = req.body && typeof req.body === 'object' ? req.body : {};
      const auth = await resolveVerifiedCaller(req, {
        expectedOwnerId: body.userId ? String(body.userId) : undefined,
      });
      if (!auth.ok || !auth.userId) {
        res.status(auth.status || 401).json({ success: false, error: auth.error });
        return;
      }

      const supabaseStorageUrl =
        typeof body.supabaseStorageUrl === 'string'
          ? body.supabaseStorageUrl.trim()
          : typeof body.avatarUrl === 'string'
          ? body.avatarUrl.trim()
          : '';
      const imageBase64 =
        typeof body.imageBase64 === 'string'
          ? body.imageBase64.trim()
          : typeof body.dataUrl === 'string'
          ? body.dataUrl.trim()
          : '';

      const meta = readMeta();
      const prev = meta[auth.userId];

      // Path A: Verified Supabase Storage URL scoped strictly to auth.userId folder
      if (supabaseStorageUrl) {
        if (!isOwnedSupabaseAvatarUrl(supabaseStorageUrl, auth.userId)) {
          res.status(403).json({
            success: false,
            error: 'Avatar URL must belong to your own Storage folder.',
          });
          return;
        }
        removeLocalAvatarFile(prev?.fileName);
        meta[auth.userId] = {
          avatarUrl: supabaseStorageUrl,
          fileName: null,
          updatedAt: new Date().toISOString(),
        };
        writeMeta(meta);
        deps?.onAvatarUpdated?.(auth.userId, supabaseStorageUrl);
        res.json({ success: true, avatarUrl: supabaseStorageUrl });
        return;
      }

      // Path B: Server-validated cropped image bytes (PNG, JPEG, WebP <= 2MB)
      if (!imageBase64) {
        res.status(400).json({ success: false, error: 'Missing avatar image data.' });
        return;
      }

      let rawBase64 = imageBase64;
      if (rawBase64.startsWith('data:')) {
        const mimeMatch = /^data:(image\/(?:png|jpeg|jpg|webp));base64,/i.exec(rawBase64);
        if (!mimeMatch) {
          res.status(400).json({
            success: false,
            error: 'Only PNG, JPEG, and WebP images are supported.',
          });
          return;
        }
        rawBase64 = rawBase64.slice(rawBase64.indexOf(',') + 1);
      }

      const buf = Buffer.from(rawBase64, 'base64');
      if (buf.length === 0 || buf.length > MAX_AVATAR_BYTES) {
        res.status(400).json({
          success: false,
          error: 'Avatar image must be non-empty and 2 MB or smaller.',
        });
        return;
      }

      const detected = detectImageMagicBytes(buf);
      if (!detected) {
        res.status(400).json({
          success: false,
          error: 'Invalid image file signature. Only PNG, JPEG, and WebP files are allowed.',
        });
        return;
      }

      ensureDir();
      removeLocalAvatarFile(prev?.fileName);

      const safeUid = sanitizeUidForFilename(auth.userId);
      const fileName = `avatar_${safeUid}_${Date.now()}.${detected.ext}`;
      const filePath = path.resolve(UPLOAD_DIR, fileName);
      if (!filePath.startsWith(path.resolve(UPLOAD_DIR) + path.sep)) {
        res.status(400).json({ success: false, error: 'Invalid upload destination.' });
        return;
      }

      fs.writeFileSync(filePath, buf);
      const publicPath = `/api/uploads/avatars/${encodeURIComponent(fileName)}`;

      meta[auth.userId] = {
        avatarUrl: publicPath,
        fileName,
        updatedAt: new Date().toISOString(),
      };
      writeMeta(meta);
      deps?.onAvatarUpdated?.(auth.userId, publicPath);

      res.json({ success: true, avatarUrl: publicPath, mimeType: detected.mime, sizeBytes: buf.length });
    });

    app.delete('/api/profile/avatar', async (req: Request, res: Response) => {
      const auth = await resolveVerifiedCaller(req);
      if (!auth.ok || !auth.userId) {
        res.status(auth.status || 401).json({ success: false, error: auth.error });
        return;
      }
      const meta = readMeta();
      const prev = meta[auth.userId];
      removeLocalAvatarFile(prev?.fileName);
      meta[auth.userId] = {
        avatarUrl: null,
        fileName: null,
        updatedAt: new Date().toISOString(),
      };
      writeMeta(meta);
      deps?.onAvatarUpdated?.(auth.userId, null);
      res.json({ success: true, avatarUrl: null });
    });

    app.get('/api/uploads/avatars/:filename', (req: Request, res: Response) => {
      const filename = String(req.params.filename || '').trim();
      if (!/^[a-zA-Z0-9._-]+\.(png|jpg|jpeg|webp)$/i.test(filename) || filename.includes('..')) {
        res.status(404).end();
        return;
      }
      ensureDir();
      const filePath = path.resolve(UPLOAD_DIR, filename);
      if (!filePath.startsWith(path.resolve(UPLOAD_DIR) + path.sep) || !fs.existsSync(filePath)) {
        res.status(404).end();
        return;
      }
      const ext = path.extname(filename).toLowerCase();
      const mime =
        ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg';
      res.setHeader('Content-Type', mime);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.sendFile(filePath);
    });
  };

  return {
    registerRoutes,
    getAvatarUrlSync,
  };
}
