import { randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

export interface FileStorage {
  /** Saves an image and returns its public URL. */
  save(data: Buffer, ext: string): Promise<string>;
}

/** Saves to a local folder served at /uploads. Use S3-compatible storage in production. */
export class LocalStorage implements FileStorage {
  constructor(
    private dir: string,
    private publicUrl: string,
  ) {}

  async save(data: Buffer, ext: string) {
    await mkdir(this.dir, { recursive: true });
    const name = `${randomUUID()}.${ext}`;
    await writeFile(join(this.dir, name), data);
    return `${this.publicUrl}/uploads/${name}`;
  }
}

/** Vercel Blob (BLOB_READ_WRITE_TOKEN), for hosts without a writable disk. */
export class BlobStorage implements FileStorage {
  async save(data: Buffer, ext: string) {
    const { put } = await import('@vercel/blob');
    const type = ext === 'jpg' ? 'image/jpeg' : `image/${ext}`;
    const blob = await put(`dachas/${randomUUID()}.${ext}`, data, { access: 'public', contentType: type });
    return blob.url;
  }
}

export function createStorage(cfg: { uploadDir: string; publicUrl: string }): FileStorage {
  return process.env.BLOB_READ_WRITE_TOKEN ? new BlobStorage() : new LocalStorage(cfg.uploadDir, cfg.publicUrl);
}
