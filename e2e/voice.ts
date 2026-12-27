// Somebody with a voice: their range is known to the app, and they sing in the
// pretend room at the moments the app asks for it.

import { expect, type Page } from '@playwright/test';
import { isDeviceKey, type Prefs } from '../src/app/prefs';
import { builtInSongs, type Song } from '../src/engine/songs/library';
import { passageTimeline } from '../src/engine/time/timeline';
import type { SungTarget } from '../src/engine/voice/sung';
import { fineLine } from '../src/engine/solo/fine';
import { packLine } from '../src/engine/solo/packed';
import { phrasesOf } from '../src/engine/solo/phrases';
import type { Solo } from '../src/engine/solo/solo';
import { DARAMAD, solo } from '../tests/helpers/avaz';
import { RATE, sungAs, type Manner, type Singer, type SungTone } from '../tests/helpers/voice';
import { withDocs } from './helpers';
import { audioNow, roomSing } from './room';

const songs = builtInSongs();

/**
 * Writes into the app's settings as if it had been done there, and starts the
 * app again. Each goes where the app keeps it: with the learner or with the device.
 */
export async function withPrefs(page: Page, change: Partial<Prefs>): Promise<void> {
  const half = (here: boolean) =>
    Object.fromEntries(Object.entries(change).filter(([key]) => isDeviceKey(key) === here));
  await page.evaluate(
    ({ mine, here }) =>
      new Promise<void>((resolve, reject) => {
        const open = indexedDB.open('reprise-practice-v1');
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const work = open.result.transaction(['docs', 'meta'], 'readwrite');
          const docs = work.objectStore('docs');
          const add = (kind: string, id: string, more: object) => {
            const before = docs.get(`${kind}:${id}`);
            before.onsuccess = () => {
              const row = (before.result ?? {}) as { data?: object };
              docs.put({
                key: `${kind}:${id}`,
                kind,
                id,
                updatedAt: Date.now(),
                deviceId: 'test',
                data: { ...row.data, ...more },
              });
            };
          };
          add('settings', 'prefs', mine);
          const device = work.objectStore('meta').get('deviceId');
          device.onsuccess = () => add('device', (device.result as { value: string }).value, here);
          work.onerror = () => reject(work.error);
          work.oncomplete = () => {
            open.result.close();
            resolve();
          };
        };
      }),
    { mine: half(false), here: half(true) },
  );
  await page.reload();
  await expect(page.locator('main[data-testid]:not([data-testid="loading"])')).toBeVisible();
}

/** Gives the app a range as if it had been measured. */
export const withRange = (page: Page, low = 43, high = 62): Promise<void> =>
  withPrefs(page, { voice: { low, high, measuredAt: Date.now() } });

/** Sings right away. The tones count from a moment from now. */
export async function singNow(
  page: Page,
  tones: readonly SungTone[],
  singer?: Singer,
): Promise<void> {
  await roomSing(page, (await audioNow(page)) + 0.15, tones, singer);
}

/** Puts a made-up solo into the record, as one that was heard through the microphone: "avaz/blue-lamp". */
export async function withSolo(page: Page): Promise<void> {
  const id = 'blue-lamp';
  const { sound, seconds } = solo(DARAMAD, { home: 51.3 });
  const line = fineLine(sound, RATE);
  await page.evaluate(
    ({ id, bytes }) =>
      new Promise<void>((resolve, reject) => {
        const open = indexedDB.open('reprise-practice-v1');
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const work = open.result.transaction('blobs', 'readwrite');
          const blob = new Blob([Uint8Array.from(bytes)]);
          work
            .objectStore('blobs')
            .put({ id, kind: 'solo-line', createdAt: Date.now(), mime: blob.type, blob });
          work.onerror = () => reject(work.error);
          work.oncomplete = () => {
            open.result.close();
            resolve();
          };
        };
      }),
    { id, bytes: [...packLine(line)] },
  );
  const data: Solo = {
    title: 'Blue Lamp',
    added: 0,
    seconds,
    line: id,
    phrases: phrasesOf(line, seconds),
  };
  await withDocs(page, [{ kind: 'solo', id, data }]);
}

/** Opens one of the singing exercises or a part of a song, and switches the microphone on where the page asks for it. */
export async function openSinging(page: Page, skill: string): Promise<void> {
  await page.goto(`./#/practise/${skill}`);
  const [gate, drill] = [page.getByTestId('gate-start'), page.locator('[data-phase]')];
  await expect(gate.or(drill)).toBeVisible();
  // Where the microphone has worked before, the page switches it on by itself, perhaps just now.
  if (await gate.isVisible()) await gate.click({ timeout: 1500 }).catch(() => {});
  await expect(drill).toBeVisible();
}

/** The notes that an exercise draws, in the order it asks for them. */
export const bandsOf = (page: Page): Promise<number[]> =>
  page
    .locator('.vg-band')
    .evaluateAll((all) => all.map((el) => Number(el.getAttribute('data-midi'))));

/** Waits until an exercise has sounded its notes and it is the learner's turn. Gives the notes that are drawn. */
export async function yourTurn(page: Page): Promise<number[]> {
  const exercise = page.getByTestId('exercise');
  const sound = page.getByTestId('exercise-sound');
  await expect(exercise).toBeVisible();
  // The first time it waits for a tap. After that it begins by itself.
  if (await page.getByTestId('exercise-how').isVisible()) await sound.click();
  await expect(exercise).toHaveAttribute('data-phase', 'sing', { timeout: 9000 });
  return bandsOf(page);
}

/** The notes of the part of a song on the page, where it is to be sung and at the speed that is set. The song may be one that did not come with the app. */
export async function partOnPage(page: Page, own?: Song): Promise<SungTarget[]> {
  const skill = (await page.getByTestId('drill').getAttribute('data-skill'))!;
  const [, id, from, to] = /^song\.([a-z0-9-]+)\.sing\.(\d+)-(\d+)$/.exec(skill)!;
  const { score } = own ?? songs.find((s) => s.id === id)!;
  const drill = page.getByTestId('drill-sing-chunk');
  const [bpm, shift] = await Promise.all(
    ['data-bpm', 'data-shift'].map(async (name) => Number(await drill.getAttribute(name))),
  );
  const { onsets, beatMs } = passageTimeline(score, Number(from), Number(to), bpm!);
  return onsets.map((o) => ({
    ms: o.ms,
    lengthMs: o.beats * beatMs,
    midi: Math.round(o.midi!) + shift!,
  }));
}

/** Presses a button that starts a run, and gives the moment of its first beat on the audio clock, in seconds. */
export async function startOf(page: Page, press = 'start-run'): Promise<number> {
  const drill = page.locator('[data-origin-audio]');
  const before = await drill.getAttribute('data-origin-audio');
  await page.getByTestId(press).click();
  await expect(drill).not.toHaveAttribute('data-origin-audio', before ?? '', { timeout: 9000 });
  return Number(await drill.getAttribute('data-origin-audio'));
}

/** Sings the part of a song on the page from its first note to its last, in some manner, and waits until it is marked. */
export async function singPart(
  page: Page,
  manner: Manner | null = {},
  { press, own, ...singer }: Singer & { press?: string; own?: Song } = {},
): Promise<SungTarget[]> {
  const targets = await partOnPage(page, own);
  const origin = await startOf(page, press);
  if (manner) await roomSing(page, origin, sungAs(targets, manner, 0), singer);
  const last = targets.at(-1)!;
  const timeout = last.ms + last.lengthMs + 15_000;
  await expect(page.getByTestId('outcome')).toBeVisible({ timeout });
  return targets;
}

/** How each note of a sung part was marked. */
export const marksOf = (page: Page): Promise<string[]> =>
  page
    .locator('.vg-bar')
    .evaluateAll((all) => all.map((el) => el.getAttribute('data-outcome') ?? ''));

/**
 * The voice as it is drawn against the notes: for each bar how far the line
 * is above its middle, in cents as the picture shows them. Null where no
 * line is drawn over it.
 */
export function lineOverBars(page: Page, within = 50): Promise<(number | null)[]> {
  return page.getByTestId('voice-graph').evaluate((graph, half) => {
    const path = graph.querySelector('.vg-voice')!.getAttribute('d') ?? '';
    const points = [...path.matchAll(/[ML](-?[\d.]+) (-?[\d.]+)/g)].map((m) => ({
      x: Number(m[1]),
      y: Number(m[2]),
    }));
    return [...graph.querySelectorAll('.vg-bar rect')].map((rect) => {
      const [x, y, width, height] = ['x', 'y', 'width', 'height'].map((name) =>
        Number(rect.getAttribute(name)),
      ) as [number, number, number, number];
      // Its middle, where the voice has arrived and has not left yet.
      const over = points
        .filter((p) => p.x > x + width * 0.35 && p.x < x + width * 0.85)
        .map((p) => p.y)
        .sort((a, b) => a - b);
      if (over.length < 3) return null;
      return ((y + height / 2 - over[Math.floor(over.length / 2)]!) / (height / 2)) * half;
    });
  }, within);
}

/**
 * Presses a button that plays a recording, and measures how long the mark for
 * now waits at the beginning of the picture before it sets out, in ms.
 */
export function markWaits(page: Page, press: string): Promise<number> {
  return page.evaluate(
    (id) =>
      new Promise<number>((resolve) => {
        document.querySelector<HTMLElement>(`[data-testid="${id}"]`)!.click();
        let first: { x: string; t: number } | null = null;
        const look = () => {
          const mark = document.querySelector('.vg-now[visibility="visible"]');
          const x = mark?.getAttribute('x1');
          const t = performance.now();
          if (x) first ??= { x, t };
          if (x && first && x !== first.x) resolve(t - first.t);
          else requestAnimationFrame(look);
        };
        look();
      }),
    press,
  );
}

/** What is written down beside each recording of singing that is kept, straight from the browser's storage. */
export function storedTakes(page: Page): Promise<unknown[]> {
  return page.evaluate(
    () =>
      new Promise<unknown[]>((resolve, reject) => {
        const open = indexedDB.open('reprise-practice-v1');
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const all = open.result.transaction('blobs').objectStore('blobs').getAll();
          all.onerror = () => reject(all.error);
          all.onsuccess = () => {
            open.result.close();
            const rows = all.result as { kind: string; meta: unknown }[];
            resolve(rows.filter((row) => row.kind === 'take').map((row) => row.meta));
          };
        };
      }),
  );
}
