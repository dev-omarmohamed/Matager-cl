import * as fs from 'fs/promises';
import * as path from 'path';
import { BadRequestException } from '@nestjs/common';
import { StorageService } from './storage.service';

describe('StorageService', () => {
  const firestoreMock = {
    create: jest.fn().mockImplementation(async (_col, data) => ({ id: 'file_1', ...data })),
  } as any;

  const firebaseAdminMock = {
    isConfigured: false,
  } as any;

  const configMock = {
    get: jest.fn((key: string, def?: any) => {
      if (key === 'STORAGE_DRIVER') return 'local';
      if (key === 'STORAGE_LOCAL_DIR') return './uploads-test';
      if (key === 'CDN_BASE_URL') return 'https://cdn.matager.eg/uploads';
      if (key === 'MAX_UPLOAD_SIZE_MB') return 5;
      return def;
    }),
  } as any;

  const service = new StorageService(firestoreMock, firebaseAdminMock, configMock);

  afterAll(async () => {
    await fs.rm(path.resolve('./uploads-test'), { recursive: true, force: true }).catch(() => null);
  });

  it('rejects files whose magic bytes do not match declared MIME type', async () => {
    const fakePng = {
      originalname: 'evil.png',
      mimetype: 'image/png',
      size: 16,
      buffer: Buffer.from('<script>alert(1)</script>'),
    } as Express.Multer.File;

    await expect(
      service.handleUpload(
        { id: 'u1', email: 'a@b.com', name: 'A', role: 'STORE_OWNER' as any },
        fakePng,
        { storeId: 's1' },
      ),
    ).rejects.toThrow(BadRequestException);
  });

  it('uploads valid PNG files and returns both publicUrl and url', async () => {
    const validPng = {
      originalname: 'logo.png',
      mimetype: 'image/png',
      size: 16,
      buffer: Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0, 0, 0, 0, 0]),
    } as Express.Multer.File;

    const result = await service.handleUpload(
      { id: 'u1', email: 'a@b.com', name: 'A', role: 'SUPER_ADMIN' as any },
      validPng,
      { storeId: 's1', folder: 'store-logos' },
    );

    expect(result.publicUrl).toContain('https://cdn.matager.eg/uploads/s1/store-logos/');
    expect(result.url).toBe(result.publicUrl);
    expect(result.mimeType).toBe('image/png');
  });

  it('generates signed URLs with expiry and HMAC signature', async () => {
    const url = await service.getSignedUrl('s1/products/img.png', 300);
    expect(url).toContain('https://cdn.matager.eg/uploads/s1/products/img.png?expires=');
    expect(url).toContain('&sig=');
  });
});
