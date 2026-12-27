import { expect, it } from 'vitest';
import { cut } from '../src/ai/cache.ts';

it('keeps every byte when the stream reuses its buffer', async () => {
  const total = 1000, shared = new Uint8Array(70); let at = 0;
  const reader = { read: async () => { if (at >= total) return { done: true, value: undefined }; const n = Math.min(70, total - at); for (let i = 0; i < n; i++) shared[i] = (at + i) % 251; at += n; return { done: false, value: shared.subarray(0, n) }; } } as unknown as ReadableStreamDefaultReader<Uint8Array>;
  const pieces: Uint8Array[] = []; for await (const p of cut(reader, 256)) pieces.push(p);
  expect(pieces.map((p) => p.length)).toEqual([256, 256, 256, 232]);
  expect(pieces.flatMap((p) => [...p])).toEqual(Array.from({ length: total }, (_, i) => i % 251));
});
