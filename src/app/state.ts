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
import { databaseName } from './host';
import { DEFAULT_LOOK } from './looks';

/** How late one input's events arrive on this device, as last measured. */
export interface TimingCal {
  /** Milliseconds taken off this input's times before judging. Negative when it runs early. */
  offset: number;
  /** How widely the measurements scattered, in milliseconds. */
  spread: number;
  /** How many taps or clicks it was measured from. */
  n: number;
  /** When it was measured (the app's clock, in ms). */
  at: number;
  /**
   * tap-along and drill come from a person tapping to the click, so they hold
   * the person's own habit as well as the device's delay. loopback is the
   * device alone: the click out of the speakers and back in through the microphone.
   */
  how: 'tap-along' | 'drill' | 'loopback';
}

export interface Prefs {
  /** Session length in minutes. */
  minutes: number;
  /** MIDI channel the played keys arrive on. */
  midiChannel: number;
  /** True once the microphone has worked on this device, so sessions may use it. */
  micOk: boolean;
  /** The song the one-tap session works on, or null to let the app choose. */
  songId: string | null;
  /**
   * Print the letter of the computer key on each on-screen key. Off unless
   * asked for: the computer's A sits on the note C, and two sets of letters
   * are the last thing needed by somebody learning one. (Records from before
   * hold "keyHints", which was on for everyone. It is left alone and not read.)
   */
  keyLetters: boolean;
  /** Tuning reference: the frequency of the A above middle C. */
  a4: number;
  /** Comfortable singing range as MIDI numbers, once measured. */
  voice: { low: number; high: number; measuredAt: number } | null;
  /** Usual lateness of each kind of input on this device (see engine/time/calibrate for the kinds). */
  timing: Record<string, TimingCal>;
  /** Loudness of the metronome's click, 0 to 1. */
  clickVolume: number;
  /** Let claps and taps heard by the microphone count in rhythm tapping. */
  micTaps: boolean;
  /** Keep the sound clip when measuring a record (off by default; measurements are always kept). */
  keepClips: boolean;
  /**
   * The look of the app: one of the ids in app/looks. (Records made before the
   * Folio look hold an older choice under "theme". It is left where it is and
   * not read: nothing could tell a look that was chosen from the one the app
   * merely started in, so everyone begins in the new starting look once.)
   */
  look: string;
}

export const DEFAULT_PREFS: Prefs = {
  minutes: 5,
  midiChannel: 1,
  micOk: false,
  songId: null,
  keyLetters: false,
  a4: 440,
  voice: null,
  timing: {},
  clickVolume: 0.5,
  micTaps: false,
  keepClips: false,
  look: DEFAULT_LOOK,
};

/**
 * Settings that describe this device and not the learner: which channel its
 * cable uses, whether its microphone works, how late its inputs run, how
 * loud its click is. They are kept in a document of their own, named after
 * the device, so that a backup opened on a second device brings the
 * learner's choices with it and leaves the first device's measurements behind.
 */
const DEVICE_KEYS = ['midiChannel', 'micOk', 'timing', 'clickVolume', 'micTaps'] as const;
type DeviceKey = (typeof DEVICE_KEYS)[number];
const isDeviceKey = (key: string): key is DeviceKey =>
  (DEVICE_KEYS as readonly string[]).includes(key);

function pickPrefs(all: Prefs, device: boolean): Partial<Prefs> {
  return Object.fromEntries(
    Object.entries(all).filter(([key]) => isDeviceKey(key) === device),
  ) as Partial<Prefs>;
}

async function loadPrefs(): Promise<Prefs> {
  const shared = (await store.getDoc<Partial<Prefs>>('settings', 'prefs')) ?? {};
  const device = (await store.getDoc<Partial<Prefs>>('device', store.deviceId)) ?? {};
  return {
    ...DEFAULT_PREFS,
    ...pickPrefs({ ...DEFAULT_PREFS, ...shared }, false),
    ...pickPrefs({ ...DEFAULT_PREFS, ...device }, true),
  };
}

export const store = new Store(new RepriseDb(databaseName()));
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

/**
 * Opens the record and draws the first conclusions from it. `first` runs once
 * the storage is open and before anything in it is read: the place to bring a
 * record in from elsewhere.
 */
export async function boot(first?: () => Promise<void>): Promise<void> {
  try {
    await store.init();
    await first?.();
    prefs.value = await loadPrefs();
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
  prefs.value = await loadPrefs();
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
  const keys = Object.keys(patch);
  const at = now().getTime();
  if (keys.some((key) => !isDeviceKey(key)))
    await store.putDoc('settings', 'prefs', pickPrefs(prefs.value, false), at);
  if (keys.some(isDeviceKey))
    await store.putDoc('device', store.deviceId, pickPrefs(prefs.value, true), at);
}

/** Keeps a new measurement of how late one kind of input runs on this device. */
export function saveTiming(kind: string, cal: Omit<TimingCal, 'at'>): Promise<void> {
  return savePrefs({
    timing: { ...prefs.value.timing, [kind]: { ...cal, at: now().getTime() } },
  });
}

/** Forgets the measurement for one kind of input. */
export function forgetTiming(kind: string): Promise<void> {
  const { [kind]: _gone, ...rest } = prefs.value.timing;
  return savePrefs({ timing: rest });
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

const DEVICE_OFFER_KEY = 'deviceSettingsAnswer';

export interface DeviceSettingsOffer {
  /** The installation they were stored under. */
  from: string;
  /** When they last changed (ms). */
  changedAt: number;
  /** How many kinds of input have a measured lateness. */
  measured: number;
}

/**
 * Settings that describe a device (how late its inputs run, which channel
 * its cable uses) are stored under the installation's id. When a browser's
 * storage is emptied the installation gets a new id, so once the record is
 * brought back those settings are in it but belong to "another device".
 * This finds them: the newest such set, when this installation has none of
 * its own and the learner has not answered the question before.
 */
export async function deviceSettingsOnOffer(): Promise<DeviceSettingsOffer | null> {
  if ((await store.getDoc('device', store.deviceId)) !== undefined) return null;
  if ((await store.db.meta.get(DEVICE_OFFER_KEY)) !== undefined) return null;
  let best: DeviceSettingsOffer | null = null;
  for (const doc of await store.listDocs<Partial<Prefs> | null>('device')) {
    if (doc.id === store.deviceId || !doc.data) continue;
    const measured = Object.keys(doc.data.timing ?? {}).length;
    const worthIt =
      measured > 0 ||
      doc.data.micOk === true ||
      (doc.data.midiChannel ?? DEFAULT_PREFS.midiChannel) !== DEFAULT_PREFS.midiChannel;
    if (worthIt && (!best || doc.updatedAt > best.changedAt))
      best = { from: doc.id, changedAt: doc.updatedAt, measured };
  }
  return best;
}

/** Takes over another installation's device settings: for the same computer and browser after its storage was emptied. */
export async function adoptDeviceSettings(from: string): Promise<void> {
  const theirs = await store.getDoc<Partial<Prefs>>('device', from);
  if (theirs)
    await store.putDoc(
      'device',
      store.deviceId,
      pickPrefs({ ...DEFAULT_PREFS, ...theirs }, true),
      now().getTime(),
    );
  await store.db.meta.put({ key: DEVICE_OFFER_KEY, value: 'used' });
  prefs.value = await loadPrefs();
  setMidiChannel(prefs.value.midiChannel);
  docsVersion.value += 1;
}

/** The learner said this is a different computer: the question is not asked again. */
export async function declineDeviceSettings(): Promise<void> {
  await store.db.meta.put({ key: DEVICE_OFFER_KEY, value: 'declined' });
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
