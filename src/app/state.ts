// The running app's state: the store, the song library, the learner model
// and the settings, kept in signals so screens redraw when they change.

import { batch, computed, effect, signal } from '@preact/signals';
import { setSound } from '../audio/engine';
import { micState } from '../audio/mic';
import { openHall } from '../audio/stage';
import type { OwnBeat } from '../engine/beats/beats';
import { recordOfFlow, type Flow } from '../engine/beats/flows';
import type { Solo } from '../engine/solo/solo';
import type { Tracks } from '../engine/tracks/tracks';
import { setRules } from '../engine/rules';
import { createScheduler, learnerDay, type Scheduler } from '../engine/schedule/scheduler';
import { inHand } from '../engine/session/planner';
import { runIsLong, runLength, touchRun, type RunState } from '../engine/session/run';
import { Catalog } from '../engine/skills/catalog';
import { Learner } from '../engine/skills/learner';
import type { AttemptData, SkillDef } from '../engine/skills/types';
import { EXAMPLE, EXAMPLE_ID } from '../content/verses';
import { waysByHand } from '../content/ways';
import { changeOf } from '../engine/songs/changed';
import {
  builtInSongs,
  inSections,
  loadSong,
  READING,
  songSlug,
  uncut,
  type Song,
  type SongRecord,
} from '../engine/songs/library';
import { withItsTurns } from '../engine/songs/turns';
import { midiInputs, setMidiChannel } from '../midi/midi';
import { RepriseDb } from '../store/db';
import { Store } from '../store/store';
import { databaseName } from './host';
import {
  broughtUpToDate,
  DEFAULT_PREFS,
  isDeviceKey,
  partOf,
  rulesFrom,
  type Prefs,
  type TimingCal,
} from './prefs';
import { usable } from './settings';

export { DEFAULT_PREFS, type Prefs, type TimingCal } from './prefs';

async function loadPrefs(): Promise<Prefs> {
  const shared = (await store.getDoc<Partial<Prefs>>('settings', 'prefs')) ?? {};
  const device = (await store.getDoc<Partial<Prefs>>('device', store.deviceId)) ?? {};
  return usable({
    ...DEFAULT_PREFS,
    ...broughtUpToDate(partOf(shared, false)),
    ...partOf(device, true),
  });
}

export const store = new Store(new RepriseDb(databaseName()));
export const booted = signal<'loading' | 'ready' | 'error'>('loading');
export const bootError = signal('');
export const prefs = signal<Prefs>(DEFAULT_PREFS);
export const songs = signal<Song[]>([]);
/** Those whose words are spoken over a beat. They are songs among the others, and nothing of them is practised in sessions. */
export const verses = signal<Song[]>([]);
/** The learner's own beats, by what each is kept under. */
export const ownBeats = signal<{ id: string; beat: OwnBeat }[]>([]);
/** The learner's songs in separate sound files, by what each is kept under. */
export const inTracks = signal<{ id: string; song: Tracks }[]>([]);
/** Recordings of one voice that the learner studies, by what each is kept under. */
export const solos = signal<{ id: string; solo: Solo }[]>([]);
/** Songs whose notation could not be read, with the reason. They stay stored and are listed, not hidden. */
export const brokenSongs = signal<{ record: SongRecord; reason: string }[]>([]);
export const catalog = computed(() => new Catalog(songs.value));
/** A song by its id, whether it is played or spoken. */
export const songOf = (id: string): Song | null =>
  catalog.value.song(id) ?? verses.value.find((song) => song.id === id) ?? null;
/** Rises whenever the learner model changes. Read it to redraw. */
export const learnerVersion = signal(0);
/** Rises whenever stored documents (verdicts, measurements, songs) change. */
export const docsVersion = signal(0);

let scheduler: Scheduler | null = null;
/** The settings the scheduler was made with. */
let schedulerFor = '';
let learnerModel: Learner | null = null;
/** The learner's day up to which the waits were last fitted. */
let fittedTo = '';

// The parts of the app that work by the settings are told of them here, at once and in one place.
effect(() => {
  const p = prefs.value;
  setMidiChannel(p.midiChannel);
  setRules(rulesFrom(p));
  setSound({ loudness: p.loudness, voice: p.noteVoice, chime: p.chime });
  openHall(p.hall);
});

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

/** Whether a part of a song can be played, or sung, by itself or within a larger one. */
export const isLearned = (skill: string): boolean => inHand(skill, learner(), catalog.value);

/** A song from its record. One that is loaded already, with the same notes in the same pieces, is not read again. */
function songFrom(kept: SongRecord): Song {
  // (Where only its library knows the way through it, it waits to be read again.)
  const record = waysByHand(kept.terms?.url ?? '') ? kept : withItsTurns(kept);
  const have = [...songs.peek(), ...verses.peek()].find((song) => song.id === record.id);
  const pieces = (it: SongRecord) => `${it.cuts ?? ''}/${it.sections ?? ''}/${it.first ?? ''}`;
  const isSame = have?.abc === record.abc && pieces(have) === pieces(record);
  return isSame ? { ...record, score: have.score, plan: have.plan } : loadSong(record);
}

/** What earlier versions kept as flows, as songs: all but those that have been changed or removed since. */
async function flowsAsSongs(): Promise<SongRecord[]> {
  const flows = await store.listDocs<Flow>('flow');
  const all = flows.map(({ id, data }) => recordOfFlow(id, data, 'mine'));
  const gone = await Promise.all(all.map(({ id }) => store.getDoc(REMOVED, id)));
  const mine = all.filter((_, i) => gone[i] === undefined);
  // (Where the learner's own version of the example goes, the example itself is there again.)
  const example = recordOfFlow(EXAMPLE_ID, EXAMPLE, 'built-in');
  return mine.some(({ id }) => id === example.id) ? mine : [...mine, example];
}

/** Reads the songs and the beats out of the record. */
export async function loadLibrary(): Promise<void> {
  const kept = (await store.listDocs<SongRecord>('song')).map(({ data }): SongRecord => ({
    ...data,
    origin: 'mine',
  }));
  const isKept = new Set(kept.map(({ id }) => id));
  const flows = (await flowsAsSongs()).filter(({ id }) => !isKept.has(id));
  const good: Song[] = [];
  const bad: { record: SongRecord; reason: string }[] = [];
  for (const record of [...kept, ...flows].sort((a, b) => (a.addedAt ?? 0) - (b.addedAt ?? 0))) {
    try {
      good.push(songFrom(record));
    } catch (error) {
      bad.push({ record, reason: error instanceof Error ? error.message : String(error) });
    }
  }
  const taken = new Set(good.map((s) => s.id));
  const beats = await store.listDocs<OwnBeat>('beat');
  const tracks = await store.listDocs<Tracks>('tracks');
  const alone = await store.listDocs<Solo>('solo');
  batch(() => {
    songs.value = [
      ...good.filter(({ spoken }) => !spoken),
      ...builtInSongs().filter((s) => !taken.has(s.id)),
    ];
    verses.value = good.filter(({ spoken }) => spoken);
    ownBeats.value = beats
      .map(({ id, data }) => ({ id, beat: data }))
      .sort((a, b) => a.beat.added - b.beat.added);
    inTracks.value = tracks
      .map(({ id, data }) => ({ id, song: data }))
      .sort((a, b) => a.song.added - b.song.added);
    solos.value = alone
      .map(({ id, data }) => ({ id, solo: data }))
      .sort((a, b) => a.solo.added - b.solo.added);
    brokenSongs.value = bad;
  });
}

/** Fits the waits to what the learner remembered up to yesterday. Once a day is enough. */
function fitWaits(model: Learner): void {
  fittedTo = today();
  if (prefs.peek().fitWaits) model.fitTo(fittedTo);
}

let rebuild = 0;

/** Draws the conclusions from the whole record again, by the settings as they are now. */
async function rebuildLearner(): Promise<void> {
  const turn = (rebuild += 1);
  const { recall, longestWait } = prefs.peek();
  const wanted = `${recall}/${longestWait}`;
  if (!scheduler || schedulerFor !== wanted) {
    const made = await createScheduler({ retention: recall / 100, longestWait });
    if (turn !== rebuild) return; // the settings have changed again meanwhile
    scheduler = made;
    schedulerFor = wanted;
  }
  const model = new Learner(scheduler, (id) => catalog.peek().bkt(id));
  const events = await store.events();
  if (turn !== rebuild) return;
  model.replay(events);
  fitWaits(model);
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

/** True once this sitting has lasted about 25 minutes, or as long as the learner has set: time to suggest stopping on a success. */
export function sittingIsLong(): boolean {
  const { stopAfter } = prefs.value;
  return stopAfter > 0 && runIsLong(readRun(), now().getTime(), stopAfter * 60_000);
}

/** Writes one event to the practice log and updates the learner model. */
export async function record(type: string, data: unknown): Promise<void> {
  const event = await store.append(type, data, now().getTime());
  if (learnerModel && fittedTo !== today()) fitWaits(learnerModel);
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
  const before = prefs.value;
  prefs.value = usable({ ...before, ...patch });
  const keys = Object.keys(patch);
  const at = now().getTime();
  if (keys.some((key) => !isDeviceKey(key)))
    await store.putDoc('settings', 'prefs', partOf(prefs.value, false), at);
  if (keys.some(isDeviceKey))
    await store.putDoc('device', store.deviceId, partOf(prefs.value, true), at);
  // When a review falls due is worked out from the record by these, so it is worked out again.
  if ((['recall', 'longestWait', 'fitWaits'] as const).some((k) => prefs.value[k] !== before[k]))
    await rebuildLearner();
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

/** Docs of songs that were taken out of the library, so that they can be put back. */
const REMOVED = 'song-removed';

type Pieces = { [Key in 'cuts' | 'sections' | 'first']?: SongRecord[Key] | undefined };

type NewSong = Pick<SongRecord, 'title' | 'abc' | 'source'> &
  Partial<Pick<SongRecord, 'instrument' | 'terms' | 'waits' | 'others'>>;

/** How a song is cut into pieces, as far as that is written down with it. */
function piecesOf({ cuts, sections, first }: Pieces) {
  return { ...(cuts && { cuts }), ...(sections && { sections }), ...(first && { first }) };
}

/** What a song came to when it was given to the library: a new one, or one that was there already. */
export interface Kept {
  id: string;
  isNew: boolean;
  /** It was there from an earlier reading of the same page, and has the notes of this one now. */
  isRenewed?: boolean;
}

/** A record as the library would load it, or null when it cannot be read. */
function asSong(record: SongRecord | undefined): Song | null {
  try {
    return record ? loadSong(record) : null;
  } catch {
    return null;
  }
}

/** What another reading of a song's page brings. */
export type Reading = Pick<SongRecord, 'abc'> & Partial<Pick<SongRecord, 'others' | 'terms'>>;

/**
 * Brings a song up to another reading of its page. Its name, its day and the pieces that it is
 * learned in stay, and what was learned of it goes with its notes. Where the learner has changed
 * the page, that stays too, and only what the others play is new. Says whether anything is other
 * than before.
 */
export async function renewSong(song: Song, { abc, others, terms }: Reading): Promise<boolean> {
  const { others: _others, ...old } = plainOf(song);
  const record: SongRecord = {
    ...old,
    ...(old.original === undefined && { abc }),
    ...(others && { others }),
    ...(terms && { terms }),
    reading: READING,
  };
  const isOther = record.abc !== song.abc || JSON.stringify(others) !== JSON.stringify(song.others);
  if (!isOther && song.reading === READING) return false;
  const isAsLong = loadSong(record).score.bars.length === song.score.bars.length;
  await putChanged(song, isAsLong ? record : inSections(uncut(record)));
  return isOther;
}

/**
 * Takes a new song into the library. Another song of the same name does not
 * give way: the new one gets an id of its own. Exactly the same notes under
 * the same name are the same song, also when it had been removed.
 *
 * And so is an earlier reading of the same page, which is for `isEarlier` to
 * tell. Such a song is brought up to this reading.
 */
export async function keepSong(
  given: NewSong,
  isEarlier: (song: Song) => boolean = () => false,
): Promise<Kept> {
  const at = now().getTime();
  const name = songSlug(given.title);
  /** Whether it is the same as another one, when it is cut into the same pieces. */
  const isAs = (song: Song) => !changeOf(song, loadSong({ ...song, abc: given.abc }));

  // Whatever has that name already, in the library or taken out of it.
  const named: { song: Song; isThere: boolean }[] = [];
  let id = name;
  for (let n = 2; ; n += 1) {
    const there = catalog.peek().song(id);
    const song = there ?? asSong(await store.getDoc<SongRecord>(REMOVED, id));
    if (!song) break;
    named.push({ song, isThere: !!there });
    id = `${name}-${n}`;
  }
  const same = named.find(({ song }) => isAs(song));
  const known = same ?? named.find(({ song }) => !song.original && isEarlier(song));

  if (known?.isThere) {
    const { song } = known;
    const kept = { id: song.id, isNew: false };
    if (known !== same || isEarlier(song))
      return (await renewSong(song, given)) ? { ...kept, isRenewed: true } : kept;
    // One that was added before the others were kept with it has them from now on.
    if (given.others && !song.others) await changeSong(song.id, { others: given.others });
    return kept;
  }

  const back = known?.song;
  const record: SongRecord = {
    ...given,
    ...{ id: back?.id ?? id, origin: 'mine', addedAt: at, reading: READING },
  };
  // One that comes back has the pieces that it was learned in.
  const cut = back && known === same ? { ...record, ...piecesOf(back) } : inSections(record);
  await store.putDoc<SongRecord>('song', record.id, cut, at);
  if (back) await store.deleteDoc(REMOVED, record.id);
  await loadLibrary();
  if (back) await noteChange(back, songOf(record.id));
  docsVersion.value += 1;
  return { id: record.id, isNew: true };
}

/** A song as it is kept. */
function plainOf({ score: _score, plan: _plan, ...record }: Song): SongRecord {
  return record;
}

/** What an edit of a song may change. */
export type SongEdit = Partial<
  Pick<
    SongRecord,
    'title' | 'abc' | 'source' | 'instrument' | 'waits' | 'terms' | 'others' | 'spoken'
  >
> &
  Pieces;

/** Writes down what has become of a song, and what was learned of it goes with its notes. */
async function putChanged(before: Song, record: SongRecord): Promise<void> {
  await store.putDoc<SongRecord>('song', record.id, record, now().getTime());
  await loadLibrary();
  await noteChange(before, songOf(record.id));
  docsVersion.value += 1;
}

/**
 * Changes a song. What was learned of it goes with its notes: parts whose
 * notes are still there keep their history, the others start fresh. A tune
 * that comes with the app is not changed itself: the learner gets a copy.
 */
export async function changeSong(id: string, edit: SongEdit): Promise<void> {
  const before = songOf(id);
  if (!before) return;
  const at = now().getTime();
  const own = await store.getDoc<SongRecord>('song', id);
  const old: SongRecord = own ?? { ...plainOf(before), origin: 'mine', addedAt: at };
  const original = old.original ?? old.abc;
  const {
    original: _original,
    editedAt: _editedAt,
    cuts,
    sections,
    first,
    ...rest
  } = { ...old, ...edit };
  const record: SongRecord = {
    ...rest,
    ...piecesOf({ cuts, sections, first }),
    ...(rest.abc !== original && { original, editedAt: at }),
  };
  await putChanged(before, record);
}

/** Adds songs that say themselves which song they are, as those of a pack do. One that is there already is changed. */
export async function addSongs(records: (NewSong & { id?: string })[]): Promise<number> {
  for (const { id: name, ...given } of records) {
    const id = songSlug(name ?? given.title);
    if ((await store.getDoc('song', id)) !== undefined && catalog.peek().song(id)) {
      await changeSong(id, given);
      continue;
    }
    const at = now().getTime();
    const record: SongRecord = { ...given, id, origin: 'mine', addedAt: at };
    await store.putDoc<SongRecord>('song', id, inSections(record), at);
    await loadLibrary();
  }
  docsVersion.value += 1;
  return records.length;
}

/** The section of a long song, by its first bar, that is to be learned first, or null for the one it begins with. */
export async function learnFirst(id: string, bar: number | null): Promise<void> {
  const record = await store.getDoc<SongRecord>('song', id);
  if (!record) return;
  const { first: _first, ...rest } = record;
  await store.putDoc<SongRecord>(
    'song',
    id,
    bar === null ? rest : { ...rest, first: bar },
    now().getTime(),
  );
  await loadLibrary();
  docsVersion.value += 1;
}

/** Cuts a long song that was added before the app could find them into its sections. */
export async function findSections(id: string): Promise<void> {
  const song = catalog.peek().song(id);
  if (!song) return;
  const { cuts, sections } = inSections({ abc: song.abc });
  await changeSong(id, { cuts, sections, first: undefined });
}

/** The song that sessions work on from now on. A goal for later that is chosen waits no longer. */
export async function chooseSong(id: string): Promise<void> {
  await setWaiting(id, false);
  await savePrefs({ songId: id });
}

/** Keeps a song as a goal for later: sessions leave it alone until it is chosen. */
export async function keepForLater(id: string): Promise<void> {
  await setWaiting(id, true);
  if (prefs.value.songId === id) await savePrefs({ songId: null });
}

async function setWaiting(id: string, waits: boolean): Promise<void> {
  const own = await store.getDoc<SongRecord>('song', id);
  if (!own || (own.waits ?? false) === waits) return;
  const { waits: _waits, ...rest } = own;
  await store.putDoc<SongRecord>('song', id, waits ? { ...rest, waits } : rest, now().getTime());
  await loadLibrary();
  docsVersion.value += 1;
}

/** The song that was removed last, for as long as this page is open: what "put it back" is about. */
export const lastRemoved = signal<{ id: string; title: string } | null>(null);

/** Takes a song out of the library. Its record stays, and so does a copy of it that can be put back. */
export async function removeSong(id: string): Promise<void> {
  const before = songOf(id);
  // (A verse of an earlier version has no record of its own as a song until it is changed.)
  const flow = before?.origin === 'mine' && before.spoken ? plainOf(before) : undefined;
  const record = (await store.getDoc<SongRecord>('song', id)) ?? flow;
  if (record) await store.putDoc<SongRecord>(REMOVED, id, record, now().getTime());
  await store.deleteDoc('song', id);
  if (prefs.value.songId === id) await savePrefs({ songId: null });
  await loadLibrary();
  // Where the learner's copy of one of the app's own tunes goes, the tune itself is there again.
  await noteChange(before, catalog.peek().song(id));
  if (record) lastRemoved.value = { id, title: record.title };
  docsVersion.value += 1;
}

/** Puts a song back that was removed, as it was. */
export async function putSongBack(id: string): Promise<void> {
  const record = await store.getDoc<SongRecord>(REMOVED, id);
  const before = catalog.peek().song(id);
  if (record) {
    await store.putDoc<SongRecord>('song', id, record, now().getTime());
    await store.deleteDoc(REMOVED, id);
    await loadLibrary();
    await noteChange(before, catalog.peek().song(id));
  }
  lastRemoved.value = null;
  docsVersion.value += 1;
}

/** Writes into the record that a song now has other notes than before, if it has. */
async function noteChange(before: Song | null, after: Song | null): Promise<void> {
  // (Of what is only spoken nothing has been learned that could be lost.)
  const change = before && after && !after.spoken && changeOf(before, after);
  if (change) await record('song-changed', change);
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
      partOf({ ...DEFAULT_PREFS, ...theirs }, true),
      now().getTime(),
    );
  await store.db.meta.put({ key: DEVICE_OFFER_KEY, value: 'used' });
  prefs.value = await loadPrefs();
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
    case 'several':
      return (
        midiInputs.value.length > 0 ||
        (prefs.value.micKeys && (micState.value === 'on' || prefs.value.micOk))
      );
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
