// =============================================================================
// Cloudflare R2 Compatible Storage Adapter (In-Memory + Optional Local FS Backing)
// Used by Vite/Express local dev server (.data/r2_dev_bucket/) & E2E tests
// =============================================================================

import fs from 'fs';
import path from 'path';
import type { R2Bucket, R2ListOptions, R2Object, R2ObjectBody, R2Objects, R2PutOptions } from '../src/types';
import { sha256Hex } from '../src/crypto';

interface StoredR2Entry {
  bytes: Uint8Array;
  etag: string;
  httpMetadata?: R2PutOptions['httpMetadata'];
  customMetadata?: Record<string, string>;
  uploaded: Date;
}

async function toUint8Array(
  value: ArrayBuffer | Uint8Array | ReadableStream<Uint8Array> | string | null
): Promise<Uint8Array> {
  if (value === null) return new Uint8Array(0);
  if (typeof value === 'string') return new TextEncoder().encode(value);
  if (value instanceof Uint8Array) return new Uint8Array(value);
  if (value instanceof ArrayBuffer) return new Uint8Array(value);
  // ReadableStream
  const reader = value.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  while (true) {
    const { done, value: chunk } = await reader.read();
    if (done) break;
    if (chunk) {
      chunks.push(chunk);
      total += chunk.byteLength;
    }
  }
  const merged = new Uint8Array(total);
  let offset = 0;
  for (const c of chunks) {
    merged.set(c, offset);
    offset += c.byteLength;
  }
  return merged;
}

export class MemoryOrDiskR2Bucket implements R2Bucket {
  private readonly store = new Map<string, StoredR2Entry>();
  private readonly rootDir?: string;

  constructor(options?: { diskDir?: string }) {
    if (options?.diskDir) {
      this.rootDir = path.resolve(options.diskDir);
      fs.mkdirSync(this.rootDir, { recursive: true });
    }
  }

  private safeDiskPath(key: string): string | null {
    if (!this.rootDir) return null;
    const normalized = key.replace(/^\/+/, '').replace(/\.\./g, '_');
    const resolved = path.resolve(this.rootDir, normalized);
    if (!resolved.startsWith(this.rootDir)) {
      throw new Error('Path traversal rejected in R2 adapter');
    }
    return resolved;
  }

  private writeToDisk(key: string, entry: StoredR2Entry) {
    const filePath = this.safeDiskPath(key);
    if (!filePath) return;
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    fs.writeFileSync(filePath, entry.bytes);
    fs.writeFileSync(
      `${filePath}.meta.json`,
      JSON.stringify({
        etag: entry.etag,
        httpMetadata: entry.httpMetadata,
        customMetadata: entry.customMetadata,
        uploaded: entry.uploaded.toISOString(),
      })
    );
  }

  private readFromDisk(key: string): StoredR2Entry | null {
    const filePath = this.safeDiskPath(key);
    if (!filePath || !fs.existsSync(filePath)) return null;
    const bytes = new Uint8Array(fs.readFileSync(filePath));
    let meta: any = {};
    try {
      if (fs.existsSync(`${filePath}.meta.json`)) {
        meta = JSON.parse(fs.readFileSync(`${filePath}.meta.json`, 'utf-8'));
      }
    } catch {}
    return {
      bytes,
      etag: meta.etag || `"${bytes.byteLength}"`,
      httpMetadata: meta.httpMetadata,
      customMetadata: meta.customMetadata,
      uploaded: meta.uploaded ? new Date(meta.uploaded) : new Date(),
    };
  }

  private deleteFromDisk(key: string) {
    const filePath = this.safeDiskPath(key);
    if (!filePath) return;
    try {
      if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
      if (fs.existsSync(`${filePath}.meta.json`)) fs.unlinkSync(`${filePath}.meta.json`);
    } catch {}
  }

  private getEntry(key: string): StoredR2Entry | null {
    const inMem = this.store.get(key);
    if (inMem) return inMem;
    const onDisk = this.readFromDisk(key);
    if (onDisk) {
      this.store.set(key, onDisk);
      return onDisk;
    }
    return null;
  }

  async head(key: string): Promise<R2Object | null> {
    const entry = this.getEntry(key);
    if (!entry) return null;
    return {
      key,
      size: entry.bytes.byteLength,
      etag: entry.etag,
      httpMetadata: entry.httpMetadata,
      customMetadata: entry.customMetadata,
      uploaded: entry.uploaded,
    };
  }

  async get(key: string): Promise<R2ObjectBody | null> {
    const entry = this.getEntry(key);
    if (!entry) return null;
    const copy = new Uint8Array(entry.bytes);
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(copy);
        controller.close();
      },
    });
    return {
      key,
      size: copy.byteLength,
      etag: entry.etag,
      httpMetadata: entry.httpMetadata,
      customMetadata: entry.customMetadata,
      uploaded: entry.uploaded,
      body: stream,
      async arrayBuffer() {
        return copy.buffer.slice(copy.byteOffset, copy.byteOffset + copy.byteLength);
      },
    };
  }

  async put(
    key: string,
    value: ArrayBuffer | Uint8Array | ReadableStream<Uint8Array> | string | null,
    options?: R2PutOptions
  ): Promise<R2Object | null> {
    const bytes = await toUint8Array(value);
    const digest = await sha256Hex(bytes);
    const entry: StoredR2Entry = {
      bytes,
      etag: `"${digest.slice(0, 32)}"`,
      httpMetadata: options?.httpMetadata,
      customMetadata: options?.customMetadata,
      uploaded: new Date(),
    };
    this.store.set(key, entry);
    this.writeToDisk(key, entry);
    return {
      key,
      size: bytes.byteLength,
      etag: entry.etag,
      httpMetadata: entry.httpMetadata,
      customMetadata: entry.customMetadata,
      uploaded: entry.uploaded,
    };
  }

  async delete(keys: string | string[]): Promise<void> {
    const arr = Array.isArray(keys) ? keys : [keys];
    for (const k of arr) {
      this.store.delete(k);
      this.deleteFromDisk(k);
    }
  }

  async list(options?: R2ListOptions): Promise<R2Objects> {
    const prefix = options?.prefix || '';
    const limit = Math.max(1, Math.min(1000, Number(options?.limit || 1000)));
    const objects: R2Object[] = [];
    for (const [key, entry] of this.store.entries()) {
      if (prefix && !key.startsWith(prefix)) continue;
      objects.push({
        key,
        size: entry.bytes.byteLength,
        etag: entry.etag,
        httpMetadata: entry.httpMetadata,
        customMetadata: entry.customMetadata,
        uploaded: entry.uploaded,
      });
      if (objects.length >= limit) break;
    }
    return {
      objects,
      truncated: false,
    };
  }

  // Test helper: inspect raw stored keys count
  listRawKeys(): string[] {
    return Array.from(this.store.keys());
  }
}
