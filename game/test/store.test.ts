import 'fake-indexeddb/auto';
import { expect, it } from 'vitest';
import { allRounds, loadSave, newSave, putSave, wipe } from '../src/core/store.ts';

it('stays erased when the closing page tries to save again', async () => {
  const old = { ...newSave(1), started: true, xp: 4321 };
  await putSave(old); expect((await loadSave(2)).xp).toBe(4321);
  const erasing = wipe(); await putSave(old); await erasing; await putSave(old);
  const s = await loadSave(3); expect(s.started).toBe(false); expect(s.xp).toBe(0); expect(await allRounds()).toEqual([]);
});
