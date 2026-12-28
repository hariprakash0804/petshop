import fs from 'fs/promises';
import path from 'path';
import crypto from 'crypto';
import { ALLOWED_IMAGE_MIME_TYPES, MAX_IMAGE_SIZE_BYTES } from '@petshop/shared';
import { AppError } from '../../common/errors';

export interface UploadedFileInput {
  buffer: Buffer;
  mimetype: string;
  originalname: string;
  size: number;
}

export interface StoredFileResult {
  url: string;
  filename: string;
  size: number;
  mimetype: string;
}

export interface ImageStorageProvider {
  save(file: UploadedFileInput, folder?: string): Promise<StoredFileResult>;
  delete(fileUrl: string): Promise<void>;
}

const MIME_TO_EXT: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
};

export function validateImageFile(file: UploadedFileInput): void {
  if (!ALLOWED_IMAGE_MIME_TYPES.includes(file.mimetype as (typeof ALLOWED_IMAGE_MIME_TYPES)[number])) {
    throw new AppError(
      'Invalid image file type. Only JPEG, PNG, and WebP are allowed.',
      'BAD_USER_INPUT',
    );
  }
  if (file.size <= 0 || file.size > MAX_IMAGE_SIZE_BYTES) {
    throw new AppError(
      `Image size must be between 1 byte and ${MAX_IMAGE_SIZE_BYTES / (1024 * 1024)} MB.`,
      'BAD_USER_INPUT',
    );
  }
}

export class LocalDiskStorageProvider implements ImageStorageProvider {
  private readonly baseDir: string;

  constructor(baseDir = path.resolve(process.cwd(), 'uploads')) {
    this.baseDir = baseDir;
  }

  async save(file: UploadedFileInput, folder = 'products'): Promise<StoredFileResult> {
    validateImageFile(file);

    const ext = MIME_TO_EXT[file.mimetype] ?? '.jpg';
    const filename = `${Date.now()}-${crypto.randomBytes(8).toString('hex')}${ext}`;
    const targetDir = path.join(this.baseDir, folder);
    await fs.mkdir(targetDir, { recursive: true });
    await fs.writeFile(path.join(targetDir, filename), file.buffer);

    return {
      url: `/uploads/${folder}/${filename}`,
      filename,
      size: file.size,
      mimetype: file.mimetype,
    };
  }

  async delete(fileUrl: string): Promise<void> {
    if (!fileUrl.startsWith('/uploads/')) {
      return;
    }
    const relative = fileUrl.replace(/^\/uploads\//, '');
    const fullPath = path.resolve(this.baseDir, relative);
    if (!fullPath.startsWith(this.baseDir)) {
      return;
    }
    await fs.rm(fullPath, { force: true });
  }
}

export const imageStorage: ImageStorageProvider = new LocalDiskStorageProvider();
