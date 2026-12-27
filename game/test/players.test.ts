import 'fake-indexeddb/auto';
import { expect, it } from 'vitest';
import { addPlayer, cleanName, nameProblem, players, removePlayer, summaries } from '../src/core/players.ts';
import { FIRST, loadSave, newSave, putSave, usePlayer } from '../src/core/store.ts';

const xp = async (id: string) => { usePlayer(id); return (await loadSave(9)).xp; };
it('keeps each player separate and gives old progress to the first', async () => {
  await putSave({ ...newSave(1), started: true, xp: 500 }); // played before names existed
  const a = await addPlayer('Maya', 1), b = await addPlayer('Leo', 2);
  expect(a.id).toBe(FIRST); expect(await xp(a.id)).toBe(500); expect(await xp(b.id)).toBe(0);
  await putSave({ ...newSave(2), started: true, xp: 70 }); // written as Leo
  expect(await xp(a.id)).toBe(500); expect(await xp(b.id)).toBe(70);
  expect((await summaries()).map((p) => p.name)).toEqual(['Maya', 'Leo']);
  await removePlayer(a.id); expect((await players()).map((p) => p.name)).toEqual(['Leo']); expect(await xp(b.id)).toBe(70);
  expect(await xp((await addPlayer('Ana', 3)).id)).toBe(0); // a reused place starts empty
});
it('tidies names and refuses repeats', () => {
  expect(cleanName('  Mary   Ann ')).toBe('Mary Ann'); const all = [{ id: 'x', name: 'Maya', created: 1 }];
  expect(nameProblem('', all)).not.toBe(''); expect(nameProblem('maya', all)).not.toBe(''); expect(nameProblem('Leo', all)).toBe('');
});
