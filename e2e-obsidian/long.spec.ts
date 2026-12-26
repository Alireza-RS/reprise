// Songs as long as real ones, inside Obsidian: they come with the vault, and
// so do the recordings of whoever has sung them. The first page does not wait
// for those, and each of the others is there at once.

import { mkdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { installEar, nextPiece } from '../e2e/ear';
import { madeUpFlow } from '../e2e/madeup';
import type { TakeNotes } from '../src/features/voice/takes';
import { performAllNotes, ticksToSeconds } from '../src/engine/score/score';
import { sectionsOf } from '../src/engine/songs/glance';
import { inSections, loadSong } from '../src/engine/songs/library';
import type { RecordingEntry } from '../src/store/vault';
import { longSong } from '../tests/helpers/long';
import { expect, RECORD, test, VAULT_DATABASE } from './obsidian';

const PARTS = 30;

const kept = (id: string, minutes: number, isPiano: boolean) => ({
  ...inSections({
    abc: longSong({ minutes, isPiano, isSung: !isPiano }),
    title: id,
    source: 'made up',
    instrument: 'keys' as const,
  }),
  id,
  origin: 'mine' as const,
  addedAt: 1,
});
const [six, fifteen] = [kept('six', 6, false), kept('fifteen', 15, true)];

const doc = (kind: string, id: string, data: unknown) => {
  const updatedAt = Date.UTC(2026, 10, 1);
  return { key: `${kind}:${id}`, kind, id, updatedAt, deviceId: 'test', data };
};

/** The first take of a part of the song and the latest, as they are listed beside the files. */
const takesOf = (part: number): RecordingEntry[] => {
  const bars = `${8 * part + 1}-${8 * part + 8}`;
  const meta: TakeNotes = {
    ...{ song: 'six', title: 'six', part: bars, bars: `bars ${bars}`, shift: 0, bpm: 96 },
    ...{ right: 1, total: 1, within: 50, lead: 300 },
    notes: [[0, 500, 60, 'right']],
    line: [
      [0, 60],
      [500, 60],
    ],
  };
  return [0, 1].map((k) => ({
    id: `take-${part}-${k}`,
    kind: 'take',
    createdAt: Date.UTC(2026, 9, 1 + part, 12 + k),
    mime: 'audio/webm',
    file: `take-${part}-${k}.webm`,
    meta,
  }));
};

test('songs of six and fifteen minutes and sixty recordings come with the vault', async ({
  obsidian,
}) => {
  test.setTimeout(150_000);
  obsidian.write(
    RECORD,
    JSON.stringify({
      ...{ format: 'reprise-backup', version: 1, deviceId: 'test', events: [], blobs: [] },
      exportedAt: new Date().toISOString(),
      docs: [
        doc('song', 'six', six),
        doc('song', 'fifteen', fifteen),
        doc('flow', 'a', madeUpFlow(160)),
      ],
    }),
  );
  const dir = join(obsidian.vault, 'Reprise/recordings');
  mkdirSync(dir, { recursive: true });
  const list = Array.from({ length: PARTS }, (_, part) => takesOf(part)).flat();
  for (const { file } of list) writeFileSync(join(dir, file), Buffer.alloc(90_000, file));
  writeFileSync(join(dir, 'index.json'), JSON.stringify(list));

  const { page } = obsidian;
  await installEar(page, 'now');
  await obsidian.openApp();
  await expect(page.getByTestId('home')).toBeVisible();
  // The recordings follow by themselves, all of them, and stay in the vault.
  const here = () =>
    page.evaluate(
      (name) =>
        new Promise<number>((resolve, reject) => {
          const open = indexedDB.open(name);
          open.onerror = () => reject(open.error);
          open.onsuccess = () => {
            const count = open.result.transaction('blobs').objectStore('blobs').count();
            count.onsuccess = () => {
              open.result.close();
              resolve(count.result);
            };
          };
        }),
      VAULT_DATABASE,
    );
  await expect.poll(here, { timeout: 30_000 }).toBe(2 * PARTS);
  const listed = JSON.parse(obsidian.read('Reprise/recordings/index.json')!) as RecordingEntry[];
  expect(listed.map(({ id }) => id).sort()).toEqual(list.map(({ id }) => id).sort());
  expect(obsidian.list('Reprise/recordings')).toHaveLength(2 * PARTS + 1);
  await obsidian.show('voice');
  await expect(page.getByTestId('takes')).toContainText('bars 233-240');

  for (const it of [six, fifteen]) {
    const { score, plan } = loadSong(it);
    await obsidian.show(`song/${it.id}`);
    await expect(page.locator('.song-tile')).toHaveCount(sectionsOf(score, plan).length);
    await page.getByTestId('play-song').click();
    const { tones } = await nextPiece(page);
    // Both hands, where there are two.
    const all = score.voices
      .flatMap((_, voice) => performAllNotes(score, voice))
      .sort((a, b) => a.startTick - b.startTick);
    expect(all.length).toBeGreaterThan(500);
    // Handed over a few at a time, or the sound would break up.
    expect(tones.length).toBeLessThan(200);
    // Everything that is printed is there, and beside it the chords that stand above it as letters.
    const until = all[40]!.startTick;
    const first = all.filter(({ startTick }) => startTick < until);
    expect(first.length).toBeGreaterThan(20);
    const from = Math.min(...tones.map(({ at }) => at));
    const silent = first.filter(({ note, startTick }) => {
      const due = from + ticksToSeconds(score, startTick - first[0]!.startTick);
      return !tones.some(
        ({ midi, at }) => Math.round(midi) === note.midi && Math.abs(at - due) < 0.03,
      );
    });
    expect(silent).toEqual([]);
    await page.getByTestId('play-song').click();
  }
  await obsidian.show('edit/fifteen');
  await expect(page.getByTestId('editor')).toBeVisible();
  // A verse of an earlier version is a song now, and its old address leads to it.
  await obsidian.show('flow/on/a');
  await expect(page.getByTestId('verse')).toBeVisible();
  await expect(page.getByTestId('words')).toContainText('glass');

  // And what is practised beside all this lies in the vault a moment later.
  const before = statSync(join(obsidian.vault, RECORD)).mtimeMs;
  await obsidian.practise('reading.treble.60');
  await expect.poll(() => obsidian.attempts()).toEqual(['reading.treble.60']);
  expect(statSync(join(obsidian.vault, RECORD)).mtimeMs).toBeGreaterThan(before);
});
