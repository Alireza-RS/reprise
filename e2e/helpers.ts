import { expect, type Page } from '@playwright/test';
import { builtInSongs } from '../src/engine/songs/library';

const LETTERS = ['C', 'C', 'D', 'D', 'E', 'F', 'F', 'G', 'G', 'A', 'A', 'B'];
const songs = builtInSongs();

/** The letter of a MIDI note, ignoring sharps. */
export function letterOf(midi: number): string {
  return LETTERS[((midi % 12) + 12) % 12]!;
}

/** The melody notes a chunk skill expects, read from the same song data the app uses. */
export function chunkNotes(skillId: string, extraAbc: Record<string, number[]> = {}): number[] {
  const m = /^song\.([a-z0-9-]+)\.(?:notes|time|sing|chords|hands)\.(\d+)-(\d+)$/.exec(skillId);
  if (!m) throw new Error(`Not a chunk skill: ${skillId}`);
  if (extraAbc[skillId]) return extraAbc[skillId]!;
  const song = songs.find((s) => s.id === m[1]);
  if (!song) throw new Error(`Unknown song in ${skillId}`);
  return song.score.melody
    .filter((n) => n.bar >= Number(m[2]) && n.bar <= Number(m[3]))
    .map((n) => Math.round(n.midi));
}

/** Moves the page's calendar forward without touching its timers. Takes effect on the next load. */
export async function installClock(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const offset = Number(localStorage.getItem('test.clockOffsetMs') ?? '0');
    if (!offset) return;
    const RealDate = Date;
    class ShiftedDate extends RealDate {
      constructor(...args: unknown[]) {
        if (args.length === 0) super(RealDate.now() + offset);
        else super(...(args as [number]));
      }
      static override now() {
        return RealDate.now() + offset;
      }
    }
    (window as unknown as { Date: typeof Date }).Date = ShiftedDate as unknown as typeof Date;
  });
}

export async function travelDays(page: Page, days: number): Promise<void> {
  await page.evaluate(
    (ms) => localStorage.setItem('test.clockOffsetMs', String(ms)),
    days * 86_400_000,
  );
  await page.reload();
  await page.waitForSelector(
    '[data-testid=home], [data-testid=settings], [data-testid=songs], [data-testid=song]',
  );
}

/** Replaces the browser's MIDI with a pretend keyboard that tests can press. */
export async function installMidi(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const input = {
      id: 'test-in',
      name: 'Test Keyboard',
      state: 'connected',
      type: 'input',
      onmidimessage: null as null | ((e: unknown) => void),
    };
    const access = {
      inputs: new Map([[input.id, input]]),
      outputs: new Map(),
      onstatechange: null,
      sysexEnabled: false,
    };
    (navigator as unknown as { requestMIDIAccess: unknown }).requestMIDIAccess = async () => access;
    (window as unknown as { __midiSend: unknown }).__midiSend = (bytes: number[]) =>
      input.onmidimessage?.({ data: new Uint8Array(bytes), timeStamp: performance.now() });
  });
}

export function midiSend(page: Page, bytes: number[]): Promise<void> {
  return page.evaluate(
    (b) => (window as unknown as { __midiSend: (b: number[]) => void }).__midiSend(b),
    bytes,
  );
}

/** Sends several messages a known number of milliseconds apart, timed inside the page. */
export function midiSendTimed(
  page: Page,
  messages: { bytes: number[]; at: number }[],
): Promise<void> {
  return page.evaluate(
    (list) =>
      new Promise<void>((resolve) => {
        const send = (window as unknown as { __midiSend: (b: number[]) => void }).__midiSend;
        const start = performance.now();
        let i = 0;
        const step = () => {
          while (i < list.length && performance.now() - start >= list[i]!.at)
            send(list[i++]!.bytes);
          if (i < list.length) setTimeout(step, 1);
          else resolve();
        };
        step();
      }),
    messages,
  );
}

/** Replaces the microphone with generated sound that tests can play into it. */
export async function installMic(page: Page): Promise<void> {
  await page.addInitScript(() => {
    let ctx: AudioContext | null = null;
    let dest: MediaStreamAudioDestinationNode | null = null;
    const ensure = () => {
      if (!ctx) {
        ctx = new AudioContext();
        dest = ctx.createMediaStreamDestination();
      }
      return ctx;
    };
    navigator.mediaDevices.getUserMedia = async () => {
      ensure();
      void ctx!.resume();
      return dest!.stream;
    };
    const w = window as unknown as Record<string, unknown>;
    /** tones: [{ hz, at, dur, decay?, gain?, type?, vibrato? }], times in seconds from now. */
    w.__micPlay = (
      tones: {
        hz: number;
        at: number;
        dur: number;
        decay?: boolean;
        gain?: number;
        type?: OscillatorType;
        vibrato?: number;
      }[],
    ) => {
      const c = ensure();
      const t0 = c.currentTime + 0.05;
      for (const tone of tones) {
        const osc = c.createOscillator();
        const g = c.createGain();
        osc.type = tone.type ?? 'triangle';
        osc.frequency.value = tone.hz;
        if (tone.vibrato) {
          const lfo = c.createOscillator();
          const depth = c.createGain();
          lfo.frequency.value = 5.5;
          depth.gain.value = tone.hz * (2 ** (tone.vibrato / 1200) - 1);
          lfo.connect(depth).connect(osc.frequency);
          lfo.start(t0 + tone.at);
          lfo.stop(t0 + tone.at + tone.dur + 0.1);
        }
        const peak = tone.gain ?? 0.5;
        const start = t0 + tone.at;
        g.gain.setValueAtTime(0.0001, start);
        g.gain.exponentialRampToValueAtTime(peak, start + 0.01);
        if (tone.decay) g.gain.exponentialRampToValueAtTime(0.002, start + tone.dur);
        else {
          g.gain.setValueAtTime(peak, start + Math.max(0.02, tone.dur - 0.03));
          g.gain.linearRampToValueAtTime(0.0001, start + tone.dur);
        }
        osc.connect(g).connect(dest!);
        osc.start(start);
        osc.stop(start + tone.dur + 0.05);
      }
    };
  });
}

export interface MicTone {
  hz: number;
  at: number;
  dur: number;
  decay?: boolean;
  gain?: number;
  type?: OscillatorType;
  vibrato?: number;
}

export function micPlay(page: Page, tones: MicTone[]): Promise<void> {
  return page.evaluate(
    (t) => (window as unknown as { __micPlay: (t: unknown) => void }).__micPlay(t),
    tones,
  );
}

export const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

export interface StoredEvent {
  id: string;
  deviceId: string;
  t: number;
  type: string;
  data: Record<string, unknown>;
}

/** Reads the practice log straight from the browser's storage. */
export function storedEvents(page: Page): Promise<StoredEvent[]> {
  return page.evaluate(
    () =>
      new Promise<StoredEvent[]>((resolve, reject) => {
        const open = indexedDB.open('reprise-practice-v1');
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const db = open.result;
          const request = db.transaction('events').objectStore('events').getAll();
          request.onerror = () => reject(request.error);
          request.onsuccess = () => {
            db.close();
            resolve((request.result as StoredEvent[]).sort((a, b) => a.t - b.t));
          };
        };
      }),
  );
}

export interface PlayOptions {
  /** Return true to answer this drill wrongly on purpose. Called once per drill shown. */
  miss?: (skill: string, drill: string, seen: number) => boolean;
  /** Called for each drill before it is answered. */
  onDrill?: (skill: string, drill: string, label: string) => void;
  /** Called for each note the session shows after a miss. */
  onDiagnosis?: (kind: string, text: string) => void;
  maxDrills?: number;
  /** With maxDrills: return after that many drills instead of failing. */
  stopAfter?: boolean;
}

/** Answers one drill of the kinds built so far. */
export async function answerDrill(
  page: Page,
  skill: string,
  drill: string,
  wrong: boolean,
): Promise<void> {
  const tryIt = page.getByTestId('try-it');
  if (await tryIt.isVisible().catch(() => false)) await tryIt.click();
  if (drill === 'name-note') {
    const right = letterOf(Number(skill.split('.')[2]));
    const letter = wrong ? (right === 'A' ? 'B' : 'A') : right;
    await page.getByTestId(`answer-${letter}`).click();
  } else if (drill === 'find-note') {
    const midi = Number(skill.split('.')[2]);
    const octave = Math.floor(midi / 12) * 12;
    const target = wrong ? (midi === octave ? octave + 2 : octave) : midi;
    await page.getByTestId(`key-${target}`).click();
  } else if (drill === 'wait-chunk') {
    const targets = chunkNotes(skill);
    if (wrong) {
      // Three wrong keys: past the tolerance for any short passage.
      const stranger = targets[0] === 71 ? 69 : 71;
      for (let i = 0; i < 3; i += 1) await page.getByTestId(`key-${stranger}`).click();
    }
    for (const midi of targets) await page.getByTestId(`key-${midi}`).click();
  } else if (drill === 'why') {
    await page
      .locator(`[data-testid^=option-][data-right=${wrong ? 'no' : 'yes'}]`)
      .first()
      .click();
  } else {
    throw new Error(`The test helper cannot answer the drill "${drill}" yet.`);
  }
  await expect(page.getByTestId('outcome')).toBeVisible();
}

/** Plays a session from the first drill to the summary. Returns what was shown, in order. */
export async function playSession(
  page: Page,
  options: PlayOptions = {},
): Promise<{ skill: string; drill: string; label: string; wrong: boolean }[]> {
  const shown: { skill: string; drill: string; label: string; wrong: boolean }[] = [];
  const max = options.maxDrills ?? 80;
  for (let i = 0; ; i += 1) {
    if (shown.length >= max) {
      if (options.stopAfter) return shown;
      break;
    }
    const first = await Promise.race([
      page
        .getByTestId('summary')
        .waitFor()
        .then(() => 'summary' as const),
      page
        .getByTestId('drill')
        .waitFor()
        .then(() => 'drill' as const),
      page
        .getByTestId('diagnosis')
        .waitFor()
        .then(() => 'diagnosis' as const),
    ]);
    if (first === 'summary') return shown;
    if (first === 'diagnosis') {
      const card = page.getByTestId('diagnosis');
      options.onDiagnosis?.((await card.getAttribute('data-kind')) ?? '', await card.innerText());
      await page.getByTestId('continue').click();
      await expect(card).toHaveCount(0);
      continue;
    }
    const host = page.getByTestId('drill');
    const skill = (await host.getAttribute('data-skill'))!;
    const drill = (await host.getAttribute('data-drill'))!;
    const label = (await host.locator('.small.muted').first().innerText()).split(':')[0]!.trim();
    options.onDrill?.(skill, drill, label);
    const wrong =
      options.miss?.(skill, drill, shown.filter((s) => s.skill === skill).length) ?? false;
    shown.push({ skill, drill, label, wrong });
    await answerDrill(page, skill, drill, wrong);
    await page.getByTestId('next').click();
    // Wait for this drill to leave the screen before looking for the next thing.
    await expect(page.getByTestId('outcome')).toHaveCount(0);
  }
  throw new Error('The session did not end.');
}

export async function openFresh(page: Page): Promise<void> {
  await page.goto('./');
  await expect(page.getByTestId('home')).toBeVisible();
}

/** Taps an element a number of times, a known number of milliseconds apart, timed inside the page. */
export function tapTimed(page: Page, testId: string, count: number, gapMs: number): Promise<void> {
  return page.evaluate(
    ({ id, n, gap }) =>
      new Promise<void>((resolve, reject) => {
        const el = document.querySelector(`[data-testid="${id}"]`);
        if (!el) return reject(new Error(`No element ${id}`));
        const start = performance.now();
        let i = 0;
        const step = () => {
          const due = start + i * gap;
          if (performance.now() >= due) {
            el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true }));
            i += 1;
          }
          if (i < n) setTimeout(step, Math.max(0, start + i * gap - performance.now() - 2));
          else resolve();
        };
        step();
      }),
    { id: testId, n: count, gap: gapMs },
  );
}

export interface StoredDocRow {
  key: string;
  kind: string;
  id: string;
  data: unknown;
  deleted?: boolean;
}

/** Reads stored documents of one kind straight from the browser's storage. */
export function storedDocs(page: Page, kind: string): Promise<StoredDocRow[]> {
  return page.evaluate(
    (wanted) =>
      new Promise<StoredDocRow[]>((resolve, reject) => {
        const open = indexedDB.open('reprise-practice-v1');
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const db = open.result;
          const request = db.transaction('docs').objectStore('docs').getAll();
          request.onerror = () => reject(request.error);
          request.onsuccess = () => {
            db.close();
            resolve(
              (request.result as StoredDocRow[]).filter((d) => d.kind === wanted && !d.deleted),
            );
          };
        };
      }),
    kind,
  );
}
