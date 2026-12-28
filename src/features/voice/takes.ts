// Recordings of the learner's singing. Of every passage two are kept: the
// first one ever, for good, and the latest. Between those two lies what
// practice has done, and nothing shows it better than hearing both.

import { docsVersion, store } from '../../app/state';
import { isHeld } from '../../audio/engine';
import { micStream } from '../../audio/mic';
import type { VoicePoint } from '../../engine/voice/line';
import type { Sung, SungOutcome, SungTarget } from '../../engine/voice/sung';

export const TAKE = 'take';

/** What is written down beside the sound of a take. */
export interface TakeNotes {
  song: string;
  /** Title of the song, and which part of it, as they were when it was sung. */
  title: string;
  part: string;
  bars: string;
  /** Semitones the tune was moved by, and the speed. */
  shift: number;
  bpm: number;
  right: number;
  total: number;
  /** How far from a note counted as on it, in cents. */
  within: number;
  /** From the beginning of the recording to the first beat of the passage, in ms. */
  lead: number;
  /** The notes as [ms, length, key, how it was sung, what it is called], and the voice as [ms, height]. */
  notes: [number, number, number, SungOutcome, string?][];
  line: [number, number][];
}

export interface Take {
  id: string;
  at: number;
  notes: TakeNotes;
}

/** Bits a second: plenty for one voice. Half a minute is about as large as a small photograph. */
const BITS = 64_000;

/** A recording under way. */
export interface Taking {
  /** When it began, on the page's clock. */
  from: number;
  stop(): Promise<Blob | null>;
}

/** Records what the microphone hears, from now until `stop`. Null where this device cannot. */
export function startTake(): Taking | null {
  const stream = micStream();
  if (!stream || typeof MediaRecorder === 'undefined') return null;
  try {
    const recorder = new MediaRecorder(stream, { audioBitsPerSecond: BITS });
    const parts: Blob[] = [];
    recorder.ondataavailable = ({ data }) => {
      if (data.size > 0) parts.push(data);
    };
    const over = new Promise<Blob | null>((done) => {
      recorder.onstop = () =>
        done(parts.length ? new Blob(parts, { type: recorder.mimeType }) : null);
      recorder.onerror = () => done(null);
    });
    // (What nobody sings to is not recorded either.)
    const letBe = isHeld.subscribe((is) => {
      if (recorder.state === (is ? 'recording' : 'paused')) recorder[is ? 'pause' : 'resume']();
    });
    const taking: Taking = {
      from: performance.now(),
      stop() {
        letBe();
        if (recorder.state !== 'inactive') recorder.stop();
        return over;
      },
    };
    recorder.onstart = () => (taking.from = performance.now());
    recorder.start();
    return taking;
  } catch {
    // This browser has the recorder and cannot use it for sound alone.
    return null;
  }
}

/** The line, thin enough to be kept: about twenty places a second. */
export function thinned(points: readonly VoicePoint[]): [number, number][] {
  const out: [number, number][] = [];
  let last = -Infinity;
  for (const { ms, midi } of points) {
    if (ms - last < 45) continue;
    out.push([Math.round(ms), Math.round(midi * 100) / 100]);
    last = ms;
  }
  return out;
}

export const lineOfTake = ({ line }: TakeNotes): VoicePoint[] =>
  line.map(([ms, midi]) => ({ ms, midi, level: 1 }));

export const noteDown = (targets: readonly SungTarget[], sung: Sung): TakeNotes['notes'] =>
  targets.map(({ ms, lengthMs, midi, name }, i) => {
    const { outcome } = sung.notes[i]!;
    const at = [Math.round(ms), Math.round(lengthMs), midi, outcome] as const;
    return name ? [...at, name] : [...at];
  });

/** Every take there is, the oldest first. */
export async function allTakes(): Promise<Take[]> {
  const found = await store.listBlobs(TAKE);
  return found.map((b) => ({ id: b.id, at: b.createdAt, notes: b.meta as TakeNotes }));
}

const isOf = (take: Take, song: string, part: string) =>
  take.notes.song === song && take.notes.part === part;

/** Keeps a take as the latest of its passage. The one it follows goes, unless it was the first. */
export async function keepTake(sound: Blob, notes: TakeNotes): Promise<Take> {
  const before = (await allTakes()).filter((t) => isOf(t, notes.song, notes.part));
  const kept = await store.putBlob(TAKE, sound, notes);
  for (const old of before.slice(1)) await store.deleteBlob(old.id);
  docsVersion.value += 1;
  return { id: kept.id, at: kept.createdAt, notes };
}

/** Deletes a take for good. */
export async function dropTake(id: string): Promise<void> {
  await store.deleteBlob(id);
  docsVersion.value += 1;
}

/** The first and the latest take of each passage, the passages sung last coming first. */
export function pairsOf(takes: readonly Take[]): { first: Take; latest: Take | null }[] {
  const by = new Map<string, Take[]>();
  for (const take of takes) {
    const key = `${take.notes.song}|${take.notes.part}`;
    by.set(key, [...(by.get(key) ?? []), take]);
  }
  return [...by.values()]
    .map((all) => ({ first: all[0]!, latest: all.length > 1 ? all.at(-1)! : null }))
    .sort((a, b) => (b.latest ?? b.first).at - (a.latest ?? a.first).at);
}

/** Whether a passage was sung well enough to be worth keeping: at least half of it has to be there. */
export const isWorthKeeping = (sung: Sung): boolean =>
  sung.notes.filter((n) => n.off !== null).length * 2 >= sung.total && sung.total > 0;
