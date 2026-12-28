import { Router, Request, Response } from 'express';
import multer from 'multer';
import { MAX_IMAGE_SIZE_BYTES, PermissionKey } from '@petshop/shared';
import { extractAuthUser } from '../../middleware/auth.middleware';
import { requirePermission } from '../../common/rbac';
import { imageStorage } from './storage.service';
import { AppError } from '../../common/errors';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_IMAGE_SIZE_BYTES },
});

export const uploadRouter = Router();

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

      const saved = await imageStorage.save(req.file, 'products');
      res.status(201).json(saved);
    } catch (err) {
      if (err instanceof AppError) {
        const status = err.extensions?.code === 'UNAUTHENTICATED' ? 401 : err.extensions?.code === 'FORBIDDEN' ? 403 : 400;
        res.status(status).json({ error: err.message });
        return;
      }
      res.status(500).json({ error: 'Image upload failed' });
    }
  },
);
