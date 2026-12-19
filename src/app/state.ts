// The running app's state: the store, the song library, the learner model
// and the settings, kept in signals so screens redraw when they change.

import { computed, signal } from '@preact/signals';
import { micState } from '../audio/mic';
import { createScheduler, learnerDay, type Scheduler } from '../engine/schedule/scheduler';
import { runIsLong, runLength, touchRun, type RunState } from '../engine/session/run';
import { Catalog } from '../engine/skills/catalog';
import { Learner } from '../engine/skills/learner';
import type { AttemptData, SkillDef } from '../engine/skills/types';
import {
  builtInSongs,
  loadSong,
  songSlug,
  type Song,
  type SongRecord,
} from '../engine/songs/library';
import { midiInputs, setMidiChannel } from '../midi/midi';
import { RepriseDb } from '../store/db';
import { Store } from '../store/store';

export interface Prefs {
  /** Session length in minutes. */
  minutes: number;
  /** MIDI channel the played keys arrive on. */
  midiChannel: number;
  /** True once the microphone has worked on this device, so sessions may use it. */
  micOk: boolean;
  /** The song the one-tap session works on, or null to let the app choose. */
  songId: string | null;
  /** Show which computer key plays each on-screen key. */
  keyHints: boolean;
  /** Tuning reference: the frequency of the A above middle C. */
  a4: number;
  /** Comfortable singing range as MIDI numbers, once measured. */
  voice: { low: number; high: number; measuredAt: number } | null;
  /** Usual tap offset in milliseconds for each input, from calibration. */
  latency: Record<string, number>;
  /** Keep the sound clip when measuring a record (off by default; measurements are always kept). */
  keepClips: boolean;
}

export const DEFAULT_PREFS: Prefs = {
  minutes: 5,
  midiChannel: 1,
  micOk: false,
  songId: null,
  keyHints: true,
  a4: 440,
  voice: null,
  latency: {},
  keepClips: false,
};

export const store = new Store(new RepriseDb());
export const booted = signal<'loading' | 'ready' | 'error'>('loading');
export const bootError = signal('');
export const prefs = signal<Prefs>(DEFAULT_PREFS);
export const songs = signal<Song[]>([]);
/** Songs whose notation could not be read, with the reason. They stay stored and are listed, not hidden. */
export const brokenSongs = signal<{ record: SongRecord; reason: string }[]>([]);
export const catalog = computed(() => new Catalog(songs.value));
/** Rises whenever the learner model changes. Read it to redraw. */
export const learnerVersion = signal(0);
/** Rises whenever stored documents (verdicts, measurements, songs) change. */
export const docsVersion = signal(0);

let scheduler: Scheduler | null = null;
let learnerModel: Learner | null = null;

/** The app's clock. Everything that asks the time asks here. */
export function now(): Date {
  return new Date();
}

export function today(): string {
  return learnerDay(now());
}

/** The learner model. Reading it inside a component subscribes the component to changes. */
export function learner(): Learner {
  void learnerVersion.value;
  if (!learnerModel) throw new Error('The app has not finished starting.');
  return learnerModel;
}

async function loadLibrary(): Promise<void> {
  const mine = await store.listDocs<SongRecord>('song');
  const good: Song[] = [];
  const bad: { record: SongRecord; reason: string }[] = [];
  for (const doc of mine.sort((a, b) => (a.data.addedAt ?? 0) - (b.data.addedAt ?? 0))) {
    try {
      good.push(loadSong({ ...doc.data, origin: 'mine' }));
    } catch (error) {
      bad.push({
        record: doc.data,
        reason: error instanceof Error ? error.message : String(error),
      });
    }
  }
  const taken = new Set(good.map((s) => s.id));
  songs.value = [...good, ...builtInSongs().filter((s) => !taken.has(s.id))];
  brokenSongs.value = bad;
}

async function rebuildLearner(): Promise<void> {
  scheduler ??= await createScheduler();
  const model = new Learner(scheduler, (id) => catalog.peek().bkt(id));
  model.replay(await store.events());
  learnerModel = model;
  learnerVersion.value += 1;
}

export async function boot(): Promise<void> {
  try {
    await store.init();
    const saved = await store.getDoc<Partial<Prefs>>('settings', 'prefs');
    prefs.value = { ...DEFAULT_PREFS, ...(saved ?? {}) };
    setMidiChannel(prefs.value.midiChannel);
    await loadLibrary();
    await rebuildLearner();
    booted.value = 'ready';
  } catch (error) {
    bootError.value = error instanceof Error ? error.message : String(error);
    booted.value = 'error';
  }
}

/** Reloads everything from storage: after a backup is imported or the data is wiped. */
export async function reloadAll(): Promise<void> {
  const saved = await store.getDoc<Partial<Prefs>>('settings', 'prefs');
  prefs.value = { ...DEFAULT_PREFS, ...(saved ?? {}) };
  setMidiChannel(prefs.value.midiChannel);
  await loadLibrary();
  await rebuildLearner();
  docsVersion.value += 1;
}

const RUN_KEY = 'reprise.run';

function readRun(): RunState | null {
  try {
    const raw = JSON.parse(sessionStorage.getItem(RUN_KEY) ?? 'null') as RunState | null;
    return raw && typeof raw.start === 'number' && typeof raw.last === 'number' ? raw : null;
  } catch {
    return null;
  }
}

/** Minutes practised in this sitting (no pause longer than ten minutes). */
export function sittingMinutes(): number {
  return runLength(readRun(), now().getTime()) / 60_000;
}

/** True once this sitting has lasted about 25 minutes: time to suggest stopping on a success. */
export function sittingIsLong(): boolean {
  return runIsLong(readRun(), now().getTime());
}

/** Writes one event to the practice log and updates the learner model. */
export async function record(type: string, data: unknown): Promise<void> {
  const event = await store.append(type, data, now().getTime());
  learnerModel?.apply(event);
  learnerVersion.value += 1;
  if (type === 'attempt') {
    try {
      sessionStorage.setItem(RUN_KEY, JSON.stringify(touchRun(readRun(), event.t)));
    } catch {
      // No session storage: the stop suggestion is simply not offered.
    }
  }
}

/** Records one try at a skill. */
export function recordAttempt(data: Omit<AttemptData, 'day'>): Promise<void> {
  return record('attempt', { ...data, day: today() });
}

export async function savePrefs(patch: Partial<Prefs>): Promise<void> {
  prefs.value = { ...prefs.value, ...patch };
  if (patch.midiChannel !== undefined) setMidiChannel(prefs.value.midiChannel);
  await store.putDoc('settings', 'prefs', prefs.value, now().getTime());
}

/** Adds or replaces songs in the learner's own library. Returns how many were stored. */
export async function addSongs(
  records: {
    id?: string;
    title: string;
    abc: string;
    source: string;
    instrument?: SongRecord['instrument'];
  }[],
): Promise<number> {
  let count = 0;
  for (const r of records) {
    const id = songSlug(r.id ?? r.title);
    const existing = await store.getDoc<SongRecord>('song', id);
    await store.putDoc<SongRecord>(
      'song',
      id,
      {
        id,
        title: r.title,
        abc: r.abc,
        source: r.source,
        origin: 'mine',
        addedAt: existing?.addedAt ?? now().getTime(),
        ...(r.instrument ? { instrument: r.instrument } : {}),
      },
      now().getTime(),
    );
    count += 1;
  }
  await loadLibrary();
  docsVersion.value += 1;
  return count;
}

export async function removeSong(id: string): Promise<void> {
  await store.deleteDoc('song', id);
  if (prefs.value.songId === id) await savePrefs({ songId: null });
  await loadLibrary();
  docsVersion.value += 1;
}

/** Stores or replaces a document and tells the screens. */
export async function putDoc<T>(kind: string, id: string, data: T): Promise<void> {
  await store.putDoc(kind, id, data, now().getTime());
  docsVersion.value += 1;
}

/** Whether a drill can run with the inputs at hand. The on-screen keys always count as a way to play a note. */
export function canRun(def: SkillDef): boolean {
  switch (def.needs) {
    case 'mic':
      return micState.value === 'on' || prefs.value.micOk;
    case 'cable':
      return midiInputs.value.length > 0;
    default:
      return true;
  }
}

/** Asks the browser to keep the app's data even when the device runs short of space. */
export async function askForDurableStorage(): Promise<boolean> {
  try {
    if (await navigator.storage?.persisted?.()) return true;
    return (await navigator.storage?.persist?.()) ?? false;
  } catch {
    return false;
  }
}
