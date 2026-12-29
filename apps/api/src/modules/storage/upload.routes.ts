import { Router, Request, Response } from 'express';
import multer from 'multer';
import { MAX_IMAGE_SIZE_BYTES, PermissionKey } from '@petshop/shared';
import { extractAuthUser } from '../../middleware/auth.middleware';
import { requireAuth, requirePermission } from '../../common/rbac';
import { imageStorage } from './storage.service';
import { AppError } from '../../common/errors';
import { prisma } from '../../database/prisma';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_IMAGE_SIZE_BYTES },
});

export const uploadRouter = Router();

function sendUploadError(res: Response, err: unknown, fallback: string): void {
  if (err instanceof AppError) {
    const status =
      err.extensions?.code === 'UNAUTHENTICATED'
        ? 401
        : err.extensions?.code === 'FORBIDDEN'
          ? 403
          : err.extensions?.code === 'CONFLICT'
            ? 409
            : err.extensions?.code === 'NOT_FOUND'
              ? 404
              : 400;
    res.status(status).json({ error: err.message });
    return;
  }
  res.status(500).json({ error: fallback });
}

uploadRouter.post(
  '/products',
  upload.single('image'),
  async (req: Request, res: Response) => {
    try {
      const user = extractAuthUser(req);
      requirePermission(user, PermissionKey.PRODUCT_MANAGE);

      if (!req.file) {
        res.status(400).json({ error: 'Image file is required' });
        return;
      }

      const saved = await imageStorage.save(req.file, 'products', { visibility: 'public' });
      res.status(201).json(saved);
    } catch (err) {
      sendUploadError(res, err, 'Image upload failed');
    }
  },
);

uploadRouter.post(
  '/seller-documents',
  upload.single('document'),
  async (req: Request, res: Response) => {
    try {
      const user = requireAuth(extractAuthUser(req));
      if (!req.file) {
        res.status(400).json({ error: 'Document file is required' });
        return;
      }

      const saved = await imageStorage.save(req.file, 'seller-docs', { visibility: 'private' });
      await prisma.auditLog.create({
        data: {
          actorId: user.id,
          action: 'PRIVATE_DOCUMENT_UPLOADED',
          entityType: 'StorageObject',
          entityId: saved.key,
          metadata: { mimetype: saved.mimetype, size: saved.size },
        },
      });
      res.status(201).json(saved);
    } catch (err) {
      sendUploadError(res, err, 'Document upload failed');
    }
  },
);

uploadRouter.get('/private-url', async (req: Request, res: Response) => {
  try {
    const user = requireAuth(extractAuthUser(req));
    const key = typeof req.query.key === 'string' ? req.query.key.trim() : '';
    if (!key) {
      res.status(400).json({ error: 'Document key is required' });
      return;
    }

    const isAdmin = user.permissions.includes(PermissionKey.SELLER_MANAGE);
    if (!isAdmin) {
      const docUrl = key.startsWith('private://') ? key : `private://${key}`;
      const doc = await prisma.sellerDocument.findFirst({
        where: {
          fileUrl: { in: [key, docUrl] },
          seller: { userId: user.id },
        },
      });
      if (!doc) {
        throw new AppError('Not authorized to access this private document', 'FORBIDDEN');
      }
    }

    const signedUrl = await imageStorage.getSignedDownloadUrl(key, 300);
    await prisma.auditLog.create({
      data: {
        actorId: user.id,
        action: 'PRIVATE_DOCUMENT_SIGNED_URL_ISSUED',
        entityType: 'StorageObject',
        entityId: key,
      },
    });
    res.status(200).json({ url: signedUrl, expiresInSeconds: 300 });
  } catch (err) {
    sendUploadError(res, err, 'Failed to generate signed URL');
  }
});

uploadRouter.delete('/objects', async (req: Request, res: Response) => {
  try {
    const user = extractAuthUser(req);
    requirePermission(user, PermissionKey.PRODUCT_MANAGE);

    const urlOrKey =
      typeof req.query.key === 'string'
        ? req.query.key.trim()
        : typeof req.body?.url === 'string'
          ? req.body.url.trim()
          : '';
    if (!urlOrKey) {
      res.status(400).json({ error: 'Object key or url is required' });
      return;
    }

    const referenced = await prisma.productImage.count({ where: { url: urlOrKey } });
    if (referenced > 0) {
      throw new AppError(
        'Cannot delete object while referenced by active product images',
        'CONFLICT',
      );
    }

    await imageStorage.delete(urlOrKey);
    res.status(200).json({ deleted: true });
  } catch (err) {
    sendUploadError(res, err, 'Object deletion failed');
  }
});
