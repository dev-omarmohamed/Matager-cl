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

  it('generates signed URLs with expiry and HMAC signature', async () => {
    const url = await service.getSignedUrl('s1/products/img.png', 300);
    expect(url).toContain('https://cdn.matager.eg/uploads/s1/products/img.png?expires=');
    expect(url).toContain('&sig=');
  });
});
