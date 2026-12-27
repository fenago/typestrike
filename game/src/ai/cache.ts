// Keeps the downloaded model in IndexedDB, in 32 MB pieces, so it survives restarts in every browser.
import type { ModelCache, ModelSource } from '@litert-lm/core';
import { openDB } from 'idb';

const PIECE = 32 * 1024 * 1024;
const db = () => openDB('typestrike-model', 1, { upgrade(d) { d.createObjectStore('info'); d.createObjectStore('pieces'); } });
interface Info { key: string; url: string; size: number; pieces: number; storedAt: number; sha256?: string }
const keyOf = (s: ModelSource | string) => (typeof s === 'string' ? s : (s.cacheKey ?? s.sha256 ?? s.url));
const range = (key: string) => IDBKeyRange.bound([key, 0], [key, Number.MAX_SAFE_INTEGER]);

/** Cuts a stream into pieces. The library reuses its read buffer, so each chunk is copied before the next read. */
export async function* cut(reader: ReadableStreamDefaultReader<Uint8Array>, piece: number, check = () => {}): AsyncGenerator<Uint8Array<ArrayBuffer>> {
  let buf = new Uint8Array(piece), held = 0;
  for (;;) {
    check(); const { done, value } = await reader.read(); if (done) break;
    for (let at = 0; at < value.byteLength;) { const n = Math.min(piece - held, value.byteLength - at); buf.set(value.subarray(at, at + n), held); held += n; at += n; if (held === piece) { yield buf; buf = new Uint8Array(piece); held = 0; } }
  }
  if (held) yield buf.subarray(0, held);
}

export const modelCache = {
  name: 'IndexedDB',
  async get(source: ModelSource) {
    const d = await db(); const key = keyOf(source); const info = (await d.get('info', key)) as Info | undefined;
    if (!info) return undefined;
    const parts = (await d.getAll('pieces', range(key))) as Blob[];
    const whole = new Blob(parts); return parts.length === info.pieces && whole.size === info.size ? whole : undefined;
  },
  async put(source: ModelSource, data: ReadableStream<Uint8Array> | Blob, options?: { signal?: AbortSignal }) {
    const d = await db(); const key = keyOf(source); const reader = (data instanceof Blob ? data.stream() : data).getReader();
    let n = 0, size = 0;
    try {
      await d.delete('info', key); await d.delete('pieces', range(key));
      for await (const p of cut(reader, PIECE, () => options?.signal?.throwIfAborted())) { await d.put('pieces', new Blob([p]), [key, n++]); size += p.byteLength; }
      if (source.size && size !== source.size) throw new Error('The download was cut short.');
      await d.put('info', { key, url: source.url, size, pieces: n, storedAt: Date.now(), sha256: source.sha256 } satisfies Info, key);
      void navigator.storage?.persist?.();
    } catch (e) { await reader.cancel().catch(() => {}); await d.delete('pieces', range(key)).catch(() => {}); throw e; }
  },
  async list() { return ((await (await db()).getAll('info')) as Info[]).map((i) => ({ ...i, storedAt: new Date(i.storedAt) })); },
  async delete(source: ModelSource | string) { const d = await db(), key = keyOf(source); const had = !!(await d.get('info', key)); await d.delete('info', key); await d.delete('pieces', range(key)); return had; },
  async clear() { const d = await db(); await d.clear('info'); await d.clear('pieces'); },
} satisfies ModelCache;
