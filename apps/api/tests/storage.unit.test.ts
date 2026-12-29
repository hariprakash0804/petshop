import fs from 'fs/promises';
import os from 'os';
import path from 'path';
import request from 'supertest';
import { S3Client } from '@aws-sdk/client-s3';
import { PermissionKey, RoleName } from '@petshop/shared';
import {
  CloudflareR2StorageProvider,
  LocalDiskStorageProvider,
  validateImageFile,
  validatePrivateDocumentFile,
} from '../src/modules/storage/storage.service';
import { createApp } from '../src/app';
import { prisma } from '../src/database/prisma';
import { signAccessToken } from '../src/utils/crypto';

jest.mock('@aws-sdk/s3-request-presigner', () => ({
  getSignedUrl: jest.fn(async (_client: unknown, cmd: { input?: { Bucket?: string; Key?: string } }) => {
    return `https://signed.r2.example/${cmd?.input?.Bucket}/${cmd?.input?.Key}?X-Amz-Signature=mock`;
  }),
}));

const JPEG_HEADER = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0]);
const WEBP_HEADER = Buffer.from([
  0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50,
]);
const PDF_HEADER = Buffer.from('%PDF-1.7\n1 0 obj\n<<>>\nendobj\n');

describe('Phase 9.4 Storage Validation, LocalDisk, Mocked R2 & Route Authorization', () => {
  it('accepts valid JPEG, WebP, and private PDF files with matching magic bytes', () => {
    expect(() =>
      validateImageFile({
        buffer: JPEG_HEADER,
        mimetype: 'image/jpeg',
        originalname: 'dog.jpg',
        size: 1024,
      }),
    ).not.toThrow();

    expect(() =>
      validateImageFile({
        buffer: WEBP_HEADER,
        mimetype: 'image/webp',
        originalname: 'cat.webp',
        size: 2048,
      }),
    ).not.toThrow();

    expect(() =>
      validatePrivateDocumentFile({
        buffer: PDF_HEADER,
        mimetype: 'application/pdf',
        originalname: 'vet-cert.pdf',
        size: 1024,
      }),
    ).not.toThrow();
  });

  it('rejects unsupported MIME types, spoofed signatures, extension mismatch, empty, and oversized files', () => {
    expect(() =>
      validateImageFile({
        buffer: Buffer.from('<svg></svg>'),
        mimetype: 'image/svg+xml',
        originalname: 'xss.svg',
        size: 100,
      }),
    ).toThrow('Invalid image file type');

    expect(() =>
      validateImageFile({
        buffer: Buffer.from('<html><script>alert(1)</script></html>'),
        mimetype: 'image/jpeg',
        originalname: 'fake.jpg',
        size: 100,
      }),
    ).toThrow('File signature does not match');

    expect(() =>
      validateImageFile({
        buffer: JPEG_HEADER,
        mimetype: 'image/jpeg',
        originalname: 'malicious.php',
        size: 100,
      }),
    ).toThrow('File extension does not match');

    expect(() =>
      validateImageFile({
        buffer: Buffer.alloc(0),
        mimetype: 'image/jpeg',
        originalname: 'empty.jpg',
        size: 0,
      }),
    ).toThrow('Image size must be between');

    expect(() =>
      validateImageFile({
        buffer: JPEG_HEADER,
        mimetype: 'image/jpeg',
        originalname: 'huge.jpg',
        size: 6 * 1024 * 1024,
      }),
    ).toThrow('Image size must be between');
  });

  it('supports LocalDiskStorageProvider upload, metadata, signed local URL, and delete', async () => {
    const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'petshop-storage-'));
    const local = new LocalDiskStorageProvider(
      path.join(tmpDir, 'public'),
      path.join(tmpDir, 'private'),
    );

    const saved = await local.save(
      { buffer: JPEG_HEADER, mimetype: 'image/jpeg', originalname: 'food.jpg', size: 12 },
      'products',
      { visibility: 'public' },
    );
    expect(saved.url.startsWith('/uploads/products/')).toBe(true);
    expect(saved.url).not.toContain('food.jpg');

    const meta = await local.getMetadata(saved.url, 'public');
    expect(meta?.exists).toBe(true);

    await local.delete(saved.url, 'public');
    await local.delete(saved.url, 'public'); // repeated delete is safe
    expect(await local.getMetadata(saved.url, 'public')).toBeNull();

    const priv = await local.save(
      { buffer: PDF_HEADER, mimetype: 'application/pdf', originalname: 'license.pdf', size: PDF_HEADER.length },
      'seller-docs',
      { visibility: 'private' },
    );
    expect(priv.url.startsWith('private://seller-docs/')).toBe(true);
    const signed = await local.getSignedDownloadUrl(priv.url, 300);
    expect(signed).toContain('/api/uploads/private-download?key=');

    await fs.rm(tmpDir, { recursive: true, force: true });
  });

  it('supports CloudflareR2StorageProvider upload, delete, public/signed URLs, and safe error handling via mocked S3Client', async () => {
    const sendMock = jest.fn(async (cmd: { constructor: { name: string }; input?: unknown }) => {
      if (cmd.constructor.name === 'HeadObjectCommand') {
        return { ContentLength: 12, ContentType: 'image/jpeg' };
      }
      return {};
    });

    const r2 = new CloudflareR2StorageProvider({
      accountId: 'acc123',
      accessKeyId: 'key123',
      secretAccessKey: 'secret123',
      publicBucket: 'petshop-public',
      privateBucket: 'petshop-private',
      publicBaseUrl: 'https://media.petshop.in',
      client: { send: sendMock } as unknown as S3Client,
    });

    const pub = await r2.save(
      { buffer: JPEG_HEADER, mimetype: 'image/jpeg', originalname: 'puppy.jpg', size: 12 },
      'products',
      { visibility: 'public' },
    );
    expect(pub.bucketType).toBe('public');
    expect(pub.url).toMatch(/^https:\/\/media\.petshop\.in\/products\/.+\.jpg$/);
    expect(r2.getPublicUrl(pub.key)).toBe(pub.url);

    const priv = await r2.save(
      { buffer: PDF_HEADER, mimetype: 'application/pdf', originalname: 'kyc.pdf', size: PDF_HEADER.length },
      'seller-docs',
      { visibility: 'private' },
    );
    expect(priv.bucketType).toBe('private');
    expect(priv.url).toMatch(/^private:\/\/seller-docs\/.+\.pdf$/);

    const signed = await r2.getSignedDownloadUrl(priv.url, 120);
    expect(signed).toContain('https://signed.r2.example/petshop-private/');

    const meta = await r2.getMetadata(pub.url, 'public');
    expect(meta?.exists).toBe(true);

    // Repeated delete including 404/NoSuchKey is idempotent
    sendMock.mockRejectedValueOnce({ name: 'NoSuchKey', $metadata: { httpStatusCode: 404 } });
    await expect(r2.delete(pub.url, 'public')).resolves.toBeUndefined();

    // Timeout / invalid credential failure masks internal secrets
    sendMock.mockRejectedValueOnce(new Error('InvalidAccessKeyId secret123 timeout'));
    await expect(
      r2.save(
        { buffer: JPEG_HEADER, mimetype: 'image/jpeg', originalname: 'p.jpg', size: 12 },
        'products',
      ),
    ).rejects.toThrow('Object storage upload failed');
  });

  it('enforces upload authorization and prevents cross-user private document access', async () => {
    const { app, apolloServer } = await createApp();
    const u1 = '99999999-9999-4999-8999-999999999991';
    const u2 = '99999999-9999-4999-8999-999999999992';

    for (const u of [
      { id: u1, email: 'doc-owner@petshop.local', firstName: 'Doc', lastName: 'Owner' },
      { id: u2, email: 'doc-other@petshop.local', firstName: 'Doc', lastName: 'Other' },
    ]) {
      await prisma.user.upsert({
        where: { id: u.id },
        update: {},
        create: { ...u, passwordHash: 'test-hash' },
      });
    }

    const seller = await prisma.sellerProfile.create({
      data: {
        userId: u1,
        sellerName: 'Doc Owner',
        businessName: 'Doc Kennel',
        slug: `doc-kennel-${Date.now()}`,
        sellerType: 'PET_SHOP_OWNER',
        email: 'doc-owner@petshop.local',
        phone: '9876543210',
        businessAddress: '1 Storage St',
        city: 'Chennai',
        state: 'Tamil Nadu',
        postalCode: '600001',
        certificateNumber: 'DOC-01',
        certificateAuthority: 'TNAWB',
        certificateIssueDate: new Date('2025-01-01'),
        certificateExpiryDate: new Date('2028-01-01'),
        welfareDeclarationAccepted: true,
        status: 'PENDING',
      },
    });

    await prisma.sellerDocument.create({
      data: {
        sellerId: seller.id,
        documentType: 'PET_SHOP_CERT',
        documentNumber: 'DOC-01',
        issuingAuthority: 'TNAWB',
        issueDate: new Date('2025-01-01'),
        expiryDate: new Date('2028-01-01'),
        fileUrl: 'private://seller-docs/owner-cert.pdf',
      },
    });

    const token1 = signAccessToken({
      sub: u1,
      email: 'doc-owner@petshop.local',
      roles: [RoleName.SELLER],
      permissions: [],
    });
    const token2 = signAccessToken({
      sub: u2,
      email: 'doc-other@petshop.local',
      roles: [RoleName.CUSTOMER],
      permissions: [],
    });

    try {
      // Unauthenticated upload rejected
      const unauthUpload = await request(app).post('/api/uploads/products');
      expect(unauthUpload.status).toBe(401);

      // Customer without PRODUCT_MANAGE rejected
      const custUpload = await request(app)
        .post('/api/uploads/products')
        .set('Authorization', `Bearer ${token2}`)
        .attach('image', JPEG_HEADER, 'dog.jpg');
      expect(custUpload.status).toBe(403);

      // Unauthenticated private URL rejected
      const unauthPriv = await request(app).get(
        '/api/uploads/private-url?key=seller-docs/owner-cert.pdf',
      );
      expect(unauthPriv.status).toBe(401);

      // Cross-user private document access rejected
      const crossPriv = await request(app)
        .get('/api/uploads/private-url?key=seller-docs/owner-cert.pdf')
        .set('Authorization', `Bearer ${token2}`);
      expect(crossPriv.status).toBe(403);

      // Owner can request signed URL
      const ownerPriv = await request(app)
        .get('/api/uploads/private-url?key=seller-docs/owner-cert.pdf')
        .set('Authorization', `Bearer ${token1}`);
      expect(ownerPriv.status).toBe(200);
      expect(ownerPriv.body.url).toBeTruthy();
    } finally {
      await prisma.auditLog.deleteMany({ where: { actorId: { in: [u1, u2] } } });
      await prisma.sellerDocument.deleteMany({ where: { sellerId: seller.id } });
      await prisma.sellerProfile.deleteMany({ where: { id: seller.id } });
      await prisma.user.deleteMany({ where: { id: { in: [u1, u2] } } });
      await apolloServer.stop();
      await prisma.$disconnect();
    }
  });
});
