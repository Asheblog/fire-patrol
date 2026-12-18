import { mkdtempSync, rmSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { StorageService } from './storage.service';

describe('StorageService image signature validation', () => {
  let dir: string;
  const oldUpload = process.env.UPLOAD_DIR;
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'fp-storage-'));
    process.env.UPLOAD_DIR = dir;
  });
  afterEach(() => {
    process.env.UPLOAD_DIR = oldUpload;
    rmSync(dir, { recursive: true, force: true });
  });

  it('rejects SVG uploads', () => {
    const storage = new StorageService();
    const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>');
    expect(() => storage.saveImage({ mimetype: 'image/svg+xml', originalname: 'x.svg', size: svg.length, buffer: svg } as never)).toThrow();
  });

  it('rejects a spoofed extension and derives the extension from real PNG bytes', () => {
    const storage = new StorageService();
    const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
    const saved = storage.saveImage({ mimetype: 'image/png', originalname: 'evil.html', size: png.length, buffer: png } as never, 'branding');
    expect(saved.key).toMatch(/\.png$/);
    const bad = Buffer.from('<html><script>alert(1)</script></html>');
    expect(() => storage.saveImage({ mimetype: 'image/png', originalname: 'fake.png', size: bad.length, buffer: bad } as never)).toThrow();
  });
});
