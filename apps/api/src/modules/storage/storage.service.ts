import fs from 'fs/promises';
import path from 'path';
import crypto from 'crypto';
import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { ALLOWED_IMAGE_MIME_TYPES, MAX_IMAGE_SIZE_BYTES } from '@petshop/shared';
import { AppError } from '../../common/errors';
import { env } from '../../config/env';
import { logger } from '../../utils/logger';

export type StorageVisibility = 'public' | 'private';

export interface UploadedFileInput {
  buffer: Buffer;
  mimetype: string;
  originalname: string;
  size: number;
}

export interface SaveFileOptions {
  visibility?: StorageVisibility;
}

export interface StoredFileResult {
  url: string;
  key: string;
  bucketType: StorageVisibility;
  filename: string;
  size: number;
  mimetype: string;
}

export interface StoredObjectMetadata {
  key: string;
  size: number;
  contentType: string;
  exists: boolean;
}

export interface ImageStorageProvider {
  save(
    file: UploadedFileInput,
    folder?: string,
    options?: SaveFileOptions,
  ): Promise<StoredFileResult>;
  delete(fileUrlOrKey: string, visibility?: StorageVisibility): Promise<void>;
  getMetadata(
    fileUrlOrKey: string,
    visibility?: StorageVisibility,
  ): Promise<StoredObjectMetadata | null>;
  getPublicUrl(key: string): string;
  getSignedDownloadUrl(
    fileUrlOrKey: string,
    expiresInSeconds?: number,
  ): Promise<string>;
}

const MIME_TO_EXT: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'application/pdf': '.pdf',
};

const VALID_EXTENSIONS_FOR_MIME: Record<string, string[]> = {
  'image/jpeg': ['.jpg', '.jpeg'],
  'image/png': ['.png'],
  'image/webp': ['.webp'],
  'application/pdf': ['.pdf'],
};

const ALLOWED_PRIVATE_DOC_MIME_TYPES = [
  ...ALLOWED_IMAGE_MIME_TYPES,
  'application/pdf',
] as const;

export function hasValidImageSignature(buffer: Buffer, mimetype: string): boolean {
  if (buffer.length < 12) return false;
  if (mimetype === 'image/jpeg') {
    return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }
  if (mimetype === 'image/png') {
    return (
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47
    );
  }
  if (mimetype === 'image/webp') {
    return (
      buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buffer.subarray(8, 12).toString('ascii') === 'WEBP'
    );
  }
  if (mimetype === 'application/pdf') {
    return buffer.subarray(0, 5).toString('ascii') === '%PDF-';
  }
  return false;
}

function assertSafeExtension(originalname: string, mimetype: string): void {
  const ext = path.extname(originalname ?? '').toLowerCase();
  if (!ext) return;
  const allowedExts = VALID_EXTENSIONS_FOR_MIME[mimetype] ?? [];
  if (!allowedExts.includes(ext)) {
    throw new AppError(
      'File extension does not match declared MIME type.',
      'BAD_USER_INPUT',
    );
  }
}

export function validateImageFile(file: UploadedFileInput): void {
  if (
    !ALLOWED_IMAGE_MIME_TYPES.includes(
      file.mimetype as (typeof ALLOWED_IMAGE_MIME_TYPES)[number],
    )
  ) {
    throw new AppError(
      'Invalid image file type. Only JPEG, PNG, and WebP are allowed.',
      'BAD_USER_INPUT',
    );
  }
  if (file.size <= 0 || file.size > MAX_IMAGE_SIZE_BYTES || file.buffer.length === 0) {
    throw new AppError(
      `Image size must be between 1 byte and ${MAX_IMAGE_SIZE_BYTES / (1024 * 1024)} MB.`,
      'BAD_USER_INPUT',
    );
  }
  assertSafeExtension(file.originalname, file.mimetype);
  if (!hasValidImageSignature(file.buffer, file.mimetype)) {
    throw new AppError(
      'File signature does not match declared image MIME type.',
      'BAD_USER_INPUT',
    );
  }
}

export function validatePrivateDocumentFile(file: UploadedFileInput): void {
  if (
    !ALLOWED_PRIVATE_DOC_MIME_TYPES.includes(
      file.mimetype as (typeof ALLOWED_PRIVATE_DOC_MIME_TYPES)[number],
    )
  ) {
    throw new AppError(
      'Invalid document type. Only JPEG, PNG, WebP, and PDF are allowed.',
      'BAD_USER_INPUT',
    );
  }
  if (file.size <= 0 || file.size > MAX_IMAGE_SIZE_BYTES || file.buffer.length === 0) {
    throw new AppError(
      `Document size must be between 1 byte and ${MAX_IMAGE_SIZE_BYTES / (1024 * 1024)} MB.`,
      'BAD_USER_INPUT',
    );
  }
  assertSafeExtension(file.originalname, file.mimetype);
  if (!hasValidImageSignature(file.buffer, file.mimetype)) {
    throw new AppError(
      'File signature does not match declared document MIME type.',
      'BAD_USER_INPUT',
    );
  }
}

function sanitizeFolder(folder: string): string {
  const cleaned = folder.replace(/[^a-zA-Z0-9_-]/g, '');
  return cleaned || 'uploads';
}

function buildRandomObjectKey(folder: string, mimetype: string): {
  key: string;
  filename: string;
} {
  const safeFolder = sanitizeFolder(folder);
  const ext = MIME_TO_EXT[mimetype] ?? '.jpg';
  const filename = `${Date.now()}-${crypto.randomBytes(12).toString('hex')}${ext}`;
  return { key: `${safeFolder}/${filename}`, filename };
}

export class LocalDiskStorageProvider implements ImageStorageProvider {
  private readonly baseDir: string;
  private readonly privateDir: string;

  constructor(
    baseDir = path.resolve(process.cwd(), 'uploads'),
    privateDir = path.resolve(process.cwd(), 'private-uploads'),
  ) {
    this.baseDir = baseDir;
    this.privateDir = privateDir;
  }

  async save(
    file: UploadedFileInput,
    folder = 'products',
    options: SaveFileOptions = {},
  ): Promise<StoredFileResult> {
    const visibility = options.visibility ?? 'public';
    if (visibility === 'private') {
      validatePrivateDocumentFile(file);
    } else {
      validateImageFile(file);
    }

    const { key, filename } = buildRandomObjectKey(folder, file.mimetype);
    const rootDir = visibility === 'private' ? this.privateDir : this.baseDir;
    const targetPath = path.resolve(rootDir, key);
    if (!targetPath.startsWith(rootDir)) {
      throw new AppError('Invalid storage path', 'BAD_USER_INPUT');
    }

    await fs.mkdir(path.dirname(targetPath), { recursive: true });
    await fs.writeFile(targetPath, file.buffer);

    return {
      url: visibility === 'public' ? `/uploads/${key}` : `private://${key}`,
      key,
      bucketType: visibility,
      filename,
      size: file.size,
      mimetype: file.mimetype,
    };
  }

  private resolveLocalPath(
    fileUrlOrKey: string,
    visibility: StorageVisibility,
  ): { rootDir: string; fullPath: string } | null {
    const isPrivate = visibility === 'private' || fileUrlOrKey.startsWith('private://');
    const rootDir = isPrivate ? this.privateDir : this.baseDir;
    const stripped = fileUrlOrKey
      .replace(/^private:\/\//, '')
      .replace(/^\/uploads\//, '');
    const fullPath = path.resolve(rootDir, stripped);
    if (!fullPath.startsWith(rootDir)) {
      return null;
    }
    return { rootDir, fullPath };
  }

  async delete(fileUrlOrKey: string, visibility: StorageVisibility = 'public'): Promise<void> {
    const resolved = this.resolveLocalPath(fileUrlOrKey, visibility);
    if (!resolved) return;
    await fs.rm(resolved.fullPath, { force: true });
  }

  async getMetadata(
    fileUrlOrKey: string,
    visibility: StorageVisibility = 'public',
  ): Promise<StoredObjectMetadata | null> {
    const resolved = this.resolveLocalPath(fileUrlOrKey, visibility);
    if (!resolved) return null;
    try {
      const stat = await fs.stat(resolved.fullPath);
      const ext = path.extname(resolved.fullPath).toLowerCase();
      const contentType =
        Object.entries(MIME_TO_EXT).find(([, e]) => e === ext)?.[0] ?? 'application/octet-stream';
      return {
        key: fileUrlOrKey.replace(/^private:\/\//, '').replace(/^\/uploads\//, ''),
        size: stat.size,
        contentType,
        exists: true,
      };
    } catch {
      return null;
    }
  }

  getPublicUrl(key: string): string {
    const normalized = key.replace(/^\/+/, '').replace(/^uploads\//, '');
    return `/uploads/${normalized}`;
  }

  async getSignedDownloadUrl(fileUrlOrKey: string, expiresInSeconds = 300): Promise<string> {
    const key = fileUrlOrKey.replace(/^private:\/\//, '');
    const exp = Math.floor(Date.now() / 1000) + expiresInSeconds;
    const sig = crypto
      .createHmac('sha256', env.JWT_ACCESS_SECRET)
      .update(`${key}:${exp}`)
      .digest('hex');
    return `/api/uploads/private-download?key=${encodeURIComponent(key)}&exp=${exp}&sig=${sig}`;
  }
}

export interface CloudflareR2Config {
  accountId: string;
  accessKeyId: string;
  secretAccessKey: string;
  publicBucket: string;
  privateBucket: string;
  publicBaseUrl: string;
  client?: S3Client;
}

export class CloudflareR2StorageProvider implements ImageStorageProvider {
  private readonly client: S3Client;
  private readonly publicBucket: string;
  private readonly privateBucket: string;
  private readonly publicBaseUrl: string;

  constructor(config: CloudflareR2Config) {
    this.publicBucket = config.publicBucket;
    this.privateBucket = config.privateBucket;
    this.publicBaseUrl = config.publicBaseUrl.replace(/\/+$/, '');
    this.client =
      config.client ??
      new S3Client({
        region: 'auto',
        endpoint: `https://${config.accountId}.r2.cloudflarestorage.com`,
        credentials: {
          accessKeyId: config.accessKeyId,
          secretAccessKey: config.secretAccessKey,
        },
        maxAttempts: 2,
      });
  }

  private bucketFor(visibility: StorageVisibility): string {
    return visibility === 'private' ? this.privateBucket : this.publicBucket;
  }

  private extractKey(fileUrlOrKey: string): string {
    if (fileUrlOrKey.startsWith('private://')) {
      return fileUrlOrKey.slice('private://'.length);
    }
    if (fileUrlOrKey.startsWith(this.publicBaseUrl)) {
      return fileUrlOrKey.slice(this.publicBaseUrl.length).replace(/^\/+/, '');
    }
    return fileUrlOrKey.replace(/^\/+/, '');
  }

  async save(
    file: UploadedFileInput,
    folder = 'products',
    options: SaveFileOptions = {},
  ): Promise<StoredFileResult> {
    const visibility = options.visibility ?? 'public';
    if (visibility === 'private') {
      validatePrivateDocumentFile(file);
    } else {
      validateImageFile(file);
    }

    const { key, filename } = buildRandomObjectKey(folder, file.mimetype);
    const bucket = this.bucketFor(visibility);

    try {
      await this.client.send(
        new PutObjectCommand({
          Bucket: bucket,
          Key: key,
          Body: file.buffer,
          ContentType: file.mimetype,
          CacheControl:
            visibility === 'public'
              ? 'public, max-age=31536000, immutable'
              : 'private, no-store',
        }),
      );
    } catch (err) {
      logger.error({ err, bucketType: visibility, key }, 'Cloudflare R2 upload failed');
      throw new AppError('Object storage upload failed', 'INTERNAL_SERVER_ERROR');
    }

    return {
      url: visibility === 'public' ? this.getPublicUrl(key) : `private://${key}`,
      key,
      bucketType: visibility,
      filename,
      size: file.size,
      mimetype: file.mimetype,
    };
  }

  async delete(fileUrlOrKey: string, visibility: StorageVisibility = 'public'): Promise<void> {
    const isPrivate = visibility === 'private' || fileUrlOrKey.startsWith('private://');
    const bucket = this.bucketFor(isPrivate ? 'private' : 'public');
    const key = this.extractKey(fileUrlOrKey);
    if (!key) return;

    try {
      await this.client.send(
        new DeleteObjectCommand({
          Bucket: bucket,
          Key: key,
        }),
      );
    } catch (err: unknown) {
      const code = (err as { name?: string; $metadata?: { httpStatusCode?: number } })?.name;
      const status = (err as { $metadata?: { httpStatusCode?: number } })?.$metadata?.httpStatusCode;
      if (code === 'NoSuchKey' || status === 404) {
        return;
      }
      logger.error({ err, bucketType: isPrivate ? 'private' : 'public', key }, 'R2 delete failed');
      throw new AppError('Object storage deletion failed', 'INTERNAL_SERVER_ERROR');
    }
  }

  async getMetadata(
    fileUrlOrKey: string,
    visibility: StorageVisibility = 'public',
  ): Promise<StoredObjectMetadata | null> {
    const isPrivate = visibility === 'private' || fileUrlOrKey.startsWith('private://');
    const bucket = this.bucketFor(isPrivate ? 'private' : 'public');
    const key = this.extractKey(fileUrlOrKey);

    try {
      const head = await this.client.send(
        new HeadObjectCommand({
          Bucket: bucket,
          Key: key,
        }),
      );
      return {
        key,
        size: head.ContentLength ?? 0,
        contentType: head.ContentType ?? 'application/octet-stream',
        exists: true,
      };
    } catch (err: unknown) {
      const code = (err as { name?: string; $metadata?: { httpStatusCode?: number } })?.name;
      const status = (err as { $metadata?: { httpStatusCode?: number } })?.$metadata?.httpStatusCode;
      if (code === 'NotFound' || code === 'NoSuchKey' || status === 404) {
        return null;
      }
      logger.error({ err, key }, 'R2 head object failed');
      throw new AppError('Object storage metadata lookup failed', 'INTERNAL_SERVER_ERROR');
    }
  }

  getPublicUrl(key: string): string {
    const cleanKey = key.replace(/^\/+/, '');
    return `${this.publicBaseUrl}/${cleanKey}`;
  }

  async getSignedDownloadUrl(fileUrlOrKey: string, expiresInSeconds = 300): Promise<string> {
    const key = this.extractKey(fileUrlOrKey);
    try {
      const command = new GetObjectCommand({
        Bucket: this.privateBucket,
        Key: key,
      });
      return await getSignedUrl(this.client, command, { expiresIn: expiresInSeconds });
    } catch (err) {
      logger.error({ err, key }, 'R2 signed URL generation failed');
      throw new AppError('Failed to generate signed document URL', 'INTERNAL_SERVER_ERROR');
    }
  }
}

export function createStorageProvider(): ImageStorageProvider {
  if (env.STORAGE_PROVIDER === 'r2') {
    return new CloudflareR2StorageProvider({
      accountId: env.R2_ACCOUNT_ID!,
      accessKeyId: env.R2_ACCESS_KEY_ID!,
      secretAccessKey: env.R2_SECRET_ACCESS_KEY!,
      publicBucket: env.R2_PUBLIC_BUCKET!,
      privateBucket: env.R2_PRIVATE_BUCKET!,
      publicBaseUrl: env.R2_PUBLIC_BASE_URL!,
    });
  }
  return new LocalDiskStorageProvider();
}

export const imageStorage: ImageStorageProvider = createStorageProvider();
