import { validateImageFile } from '../src/modules/storage/storage.service';

describe('Image Storage Validation', () => {
  it('accepts valid JPEG, PNG, and WebP files within size limit', () => {
    expect(() =>
      validateImageFile({
        buffer: Buffer.from('fake-jpeg'),
        mimetype: 'image/jpeg',
        originalname: 'dog.jpg',
        size: 1024,
      }),
    ).not.toThrow();

    expect(() =>
      validateImageFile({
        buffer: Buffer.from('fake-webp'),
        mimetype: 'image/webp',
        originalname: 'cat.webp',
        size: 2048,
      }),
    ).not.toThrow();
  });

  it('rejects unsupported MIME types and oversized files', () => {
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
        buffer: Buffer.alloc(10),
        mimetype: 'image/png',
        originalname: 'huge.png',
        size: 6 * 1024 * 1024,
      }),
    ).toThrow('Image size must be between');
  });
});
