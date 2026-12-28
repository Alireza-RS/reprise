// Solos of the learner's own: how a recording is taken in, how its line is
// found again, and how any stretch of it is heard, as slow as one likes.

import { digits, type Both } from '../../app/farsi';
import { go } from '../../app/router';
import type { Door } from '../../content/places';
import { docsVersion, learner, now, putDoc, solos, store } from '../../app/state';
import { audio } from '../../audio/engine';
import { heldWhole, playTracks, stretchesOf, type Stretches } from '../../audio/tracks';
import { nameOfFile } from '../../engine/files/read';
import type { Piece } from '../../engine/player/piece';
import { SOLO_SKILL } from '../../engine/skills/catalog';
import { fineLine, FineEar } from '../../engine/solo/fine';
import type { Rung } from '../../engine/solo/heights';
import { isDated, packLine, unpackLine } from '../../engine/solo/packed';
import { phrasesOf, shortPhrasesOf, within, type Span } from '../../engine/solo/phrases';
import { slowed } from '../../engine/solo/slower';
import { heldOn, nameOfPhrase, type Known, type Placed, type Solo } from '../../engine/solo/solo';
import { toneOf } from '../../engine/solo/tone';
import { STRETCH, type Cut } from '../../engine/tracks/cut';
import type { VoicePoint } from '../../engine/voice/line';
import { aboutPage } from '../songs/beats';
import { rows } from '../songs/fresh';
import { NotTaken } from '../songs/soundfiles';
import { apart } from '../songs/tracks';
import { inMB } from './words';

/** What a solo is kept under in the record, and the line of one that has no recording. */
const SOLO = 'solo';
const LINE = 'solo-line';

/** The page of all recordings that this one belongs to. */
export const homeOf = ({ inEnglish }: Solo): Door => (inEnglish ? 'bring/sing' : 'avaz');

export function pageOf(id: string): string {
  const solo = solos.peek().find((one) => one.id === id)?.solo;
  return `${solo ? homeOf(solo) : 'avaz'}/${encodeURIComponent(id)}`;
}

/** Whether a phrase, counted from 0, has been given back well. */
export const doneOn = (id: string, solo: Solo, k: number): boolean =>
  learner()
    .get(SOLO_SKILL)
    ?.on?.has(nameOfPhrase(id, solo, solo.phrases[k]!)) ?? false;

/** The first phrase that has not been given back well yet, counted from 0. -1 where all of them have. */
export const openIn = (id: string, solo: Solo): number =>
  solo.phrases.findIndex((_, k) => !doneOn(id, solo, k));

/** Whether somebody has begun to sing from it. */
export const isBegun = ({ at }: Solo): boolean => at !== undefined;

export type Kept = (typeof solos.value)[number];
/** First the one that somebody sang from last, and after those that were sung from the one that was taken in last. */
const bySung = ({ solo: a }: Kept, { solo: b }: Kept): number =>
  Number(isBegun(b)) - Number(isBegun(a)) || (b.sung ?? 0) - (a.sung ?? 0) || b.added - a.added;

export const latest = () => [...solos.value].sort(bySung)[0];
/** Those of avaz, and those of any other voice, which have a page each. */
export const avazes = () => solos.value.filter(({ solo }) => !solo.inEnglish).sort(bySung);
export const voices = () => solos.value.filter(({ solo }) => solo.inEnglish).sort(bySung);

// ---- a phrase that sounds at once ----------------------------------------------------------

/** What the last press asked to hear, and when. The page of that phrase plays it as soon as it can. */
let asked: { phrase: string; at: number } | null = null;
/** After so many ms nobody waits for it any more. */
const WAITED = 30_000;

/** Goes to a phrase, counted from 0, and plays it there. Call it from a tap or a key press, or from what one began. */
export function goAndPlay(page: string, k: number): void {
  asked = { phrase: `${page}/${k + 1}`, at: performance.now() };
  go(asked.phrase);
}

/** Whether a phrase, counted from 0, is to sound now. It is told once. */
export function isAsked(page: string, k: number): boolean {
  const was = asked;
  asked = null;
  return was?.phrase === `${page}/${k + 1}` && performance.now() - was.at < WAITED;
}

// ---- taking one in ------------------------------------------------------------------------

/** How many samples a second the voice is listened to at: a voice's pitch lies far below. */
const HEARD_AT = 24_000;
/** The largest file that is taken, in bytes. */
const LARGEST = 150_000_000;
/** What cannot be taken apart is held unpacked: then no more than this, in bytes, and no longer than so many seconds. */
const LARGEST_WHOLE = 60_000_000;
const LONGEST_WHOLE = 12 * 60;
/** Longer than this no recording is taken, in seconds: it would have too many phrases to find one's way in. */
export const LONGEST = 40 * 60;
/** A voice has to sing for so long at least, in seconds, or there is nothing to learn from. */
const LEAST = 1;

const minutes = (seconds: number): number => Math.round(seconds / 60);
const sizeOf = (bytes: number): Both => inMB(Math.round(bytes / 1_000_000));

/** The stretches of a sound file, however it can be read, and how long it is. */
async function opened(file: Blob, hz: number, known?: Cut) {
  const found = known ? { cut: known, seconds: 0 } : await apart(file);
  if (found)
    return { stretch: stretchesOf(file, found.cut, hz), seconds: found.seconds, cut: found.cut };
  if (file.size > LARGEST_WHOLE)
    throw new NotTaken([
      `این فایل ${sizeOf(file.size)[0]} حجم داره. از این نوع فایل تا ${sizeOf(LARGEST_WHOLE)[0]} باز می‌شه. اگه MP3 یا WAV باشه، بزرگ‌ترش هم باز می‌شه.`,
      `This file has ${sizeOf(file.size)[1]}. Of its kind, files of up to ${sizeOf(LARGEST_WHOLE)[1]} are opened. As MP3 or WAV it can be larger.`,
    ]);
  return { ...(await heldWhole(file, hz)), cut: undefined };
}

/** Left and right together. */
function mixed(sound: AudioBuffer): Float32Array {
  const one = sound.getChannelData(0);
  if (sound.numberOfChannels === 1) return one;
  const other = sound.getChannelData(1);
  return one.map((x, i) => (x + other[i]!) / 2);
}

/** Listens to a recording from its beginning to its end, a few seconds at a time. */
async function listened(
  stretch: Stretches,
  seconds: number,
  onFar: (share: number) => void,
): Promise<VoicePoint[]> {
  const ear = new FineEar(HEARD_AT);
  const count = Math.ceil(seconds / STRETCH);
  const silence = new Float32Array(Math.round(STRETCH * HEARD_AT));
  for (let k = 0; k < count; k += 1) {
    const sound = await stretch(k);
    ear.push(sound ? mixed(sound) : silence);
    onFar((k + 1) / count);
    // (The page has to stay awake meanwhile.)
    await new Promise((resolve) => window.setTimeout(resolve));
  }
  return ear.line();
}

/** Writes a solo down, and shows it. */
export async function keepSolo(id: string, solo: Solo): Promise<void> {
  await putDoc<Solo>(SOLO, id, solo);
  const others = solos.peek().filter((one) => one.id !== id);
  solos.value = [...others, { id, solo }].sort((a, b) => a.solo.added - b.solo.added);
}

/** Removes one, recording and all, and with it every stretch of it that has a place in a dastgah. Of such a stretch only the place goes. */
export async function dropSolo(id: string, solo: Solo): Promise<void> {
  const all = [id, ...placedFrom(id).map((one) => one.id)];
  if (!solo.placed) {
    for (const blob of [solo.file, solo.line]) if (blob) await store.deleteBlob(blob);
    await rows()
      .delete(rowOf(id))
      .catch(() => undefined);
  }
  for (const one of all) await store.deleteDoc(SOLO, one);
  if (open && all.includes(open.id)) open = null;
  solos.value = solos.peek().filter((one) => !all.includes(one.id));
  docsVersion.value += 1;
}

// ---- a place in a dastgah ------------------------------------------------------------------

/** The stretches of a recording that have a place, as they follow one another in it. */
export const placedFrom = (id: string): (Placed & { id: string })[] =>
  solos.value
    .flatMap(({ id: its, solo: { placed } }) => (placed?.of === id ? [{ ...placed, id: its }] : []))
    .sort((a, b) => a.span[0] - b.span[0]);

/**
 * Puts a stretch of a recording in a dastgah, or gives another place to one that has one already.
 * `id` is that of the stretch, or that of the recording where it is a new one. Says what it is kept
 * under. The phrases are those that the recording has been cut into.
 */
export async function placeSolo(
  id: string,
  { id: of, solo }: { id: string; solo: Solo },
  to: Omit<Placed, 'of'>,
): Promise<string> {
  const { title, seconds, file, bytes, cut } = solo;
  const before = id === of ? undefined : solos.peek().find((one) => one.id === id)?.solo;
  const added = before?.added ?? now().getTime();
  const phrases = solo.phrases.filter(
    ([from, end]) => (from + end) / 2 > to.span[0] && (from + end) / 2 < to.span[1],
  );
  const { at, ...rest } = before ?? { home: solo.home, moved: solo.moved };
  const last = at === undefined ? undefined : before?.phrases[at]?.[0];
  const its = before ? id : `${of}-${added.toString(36)}`;
  const own: Solo = {
    ...rest,
    title,
    added,
    seconds,
    file,
    bytes,
    cut,
    phrases,
    at:
      at === undefined
        ? at
        : Math.max(
            0,
            phrases.findIndex(([from]) => from === last),
          ),
    placed: { of, ...to },
  };
  // (What is not known is left out: nothing is written down as undefined.)
  await keepSolo(its, JSON.parse(JSON.stringify(own)) as Solo);
  return its;
}

/** What a recording is called that brought no name with it. */
export const NAMELESS: Both = ['آواز بی‌نام', 'A voice without a name'];

/** Takes a recording in, and says which page it has then. `about` is what is known of one that the app has fetched itself. */
export async function takeSolo(
  [file]: readonly File[],
  onFar: (share: number) => void,
  about?: Partial<Pick<Solo, 'title' | 'from' | 'inEnglish'>>,
): Promise<string> {
  if (!file) throw new NotTaken(['هیچ فایلی انتخاب نکردی.', 'No file was chosen.']);
  if (file.size > LARGEST)
    throw new NotTaken([
      `این فایل ${sizeOf(file.size)[0]} حجم داره. بیشتر از ${sizeOf(LARGEST)[0]} باز نمی‌شه.`,
      `This file has ${sizeOf(file.size)[1]}, and files of up to ${sizeOf(LARGEST)[1]} are opened.`,
    ]);
  const unreadable = (error: unknown): never => {
    if (error instanceof NotTaken) throw error;
    throw new NotTaken([
      'این فایل صوتی نیست، یا اینجا باز نمی‌شه. فایل‌های MP3، M4A، WAV، OGG و FLAC تقریبا همه‌جا باز می‌شن.',
      'This is not a sound file, or it does not open here. MP3, M4A, WAV, OGG and FLAC files open nearly everywhere.',
    ]);
  };
  const { stretch, seconds, cut } = await opened(file, HEARD_AT).catch(unreadable);
  const most = cut ? LONGEST : LONGEST_WHOLE;
  if (seconds > most)
    throw new NotTaken([
      `این فایل ${digits(minutes(seconds))} دقیقه‌ست، و ${cut ? '' : 'از این نوع '}تا ${digits(minutes(most))} دقیقه باز می‌شه.${cut ? '' : ' اگه MP3 یا WAV باشه، بلندترش هم باز می‌شه.'} اون تیکه‌ای رو که می‌خوای یاد بگیری جدا کن و همون رو باز کن.`,
      `This recording is ${minutes(seconds)} minutes long, and up to ${minutes(most)} are opened${cut ? '' : ' of its kind. As MP3 or WAV it can be longer'}. Cut out the part that you want to learn, and open that.`,
    ]);
  const line = await listened(stretch, seconds, onFar).catch(unreadable);
  const phrases = shortPhrasesOf(line, seconds);
  if (line.length * 0.005 < LEAST || phrases.length === 0)
    throw new NotTaken([
      'توی این فایل صدای خواننده پیدا نشد. یه فایل انتخاب کن که یه نفر توش تنها می‌خونه، بدون ساز.',
      'No singer was found in this file. Choose one in which one person sings alone, without an instrument.',
    ]);
  const { id } = await store.putBlob(SOLO, file);
  await shelve(id, line);
  await keepSolo(id, {
    title: nameOfFile(file.name) || NAMELESS[about?.inEnglish ? 1 : 0],
    ...about,
    added: now().getTime(),
    seconds,
    file: id,
    bytes: file.size,
    ...(cut ? { cut } : {}),
    phrases,
  });
  return pageOf(id);
}

/** The same for music of the learner's own that is no avaz. */
export const takeVoice = (
  files: readonly File[],
  onFar: (share: number) => void,
): Promise<string> => takeSolo(files, onFar, { inEnglish: true });

/** Keeps the line of what was heard through the microphone. Null where nobody was heard. */
export async function takeLine(
  line: readonly VoicePoint[],
  about: Pick<Solo, 'title' | 'inEnglish'>,
): Promise<string | null> {
  const from = line[0]?.ms ?? 0;
  const own = line.map((point) => ({ ...point, ms: point.ms - from + 200 }));
  const seconds = ((own.at(-1)?.ms ?? 0) + 400) / 1000;
  const phrases = shortPhrasesOf(own, seconds);
  if (own.length * 0.005 < LEAST || phrases.length === 0) return null;
  const { id } = await store.putBlob(LINE, new Blob([packLine(own)]));
  await keepSolo(id, { ...about, added: now().getTime(), seconds, line: id, phrases });
  return pageOf(id);
}

// ---- its line -----------------------------------------------------------------------------

/** Where the line of a recording is kept so that it need not be listened to again. It is no part of the record: it can be found again. */
const rowOf = (id: string) => `solo:${id}`;

const shelve = async (id: string, line: readonly VoicePoint[]): Promise<void> => {
  try {
    await rows().put({ name: rowOf(id), value: packLine(line) });
  } catch {
    // (Where nothing can be put aside, it is listened to again next time.)
  }
};

/** The line of a solo. Null where neither it nor its recording is on this device. */
export async function lineOf(
  id: string,
  solo: Solo,
  onFar: (share: number) => void,
): Promise<VoicePoint[] | null> {
  const { placed, ...whole } = solo;
  if (placed) {
    const all = await lineOf(placed.of, whole, onFar);
    return all && within(all, placed.span);
  }
  if (solo.line) {
    const kept = await store.getBlob(solo.line);
    return kept ? unpackLine(new Uint8Array(await kept.blob.arrayBuffer())) : null;
  }
  const row = await rows()
    .get(rowOf(id))
    .catch(() => undefined);
  const kept = row?.value instanceof Uint8Array ? row.value : null;
  const line = kept && unpackLine(kept);
  if (line && !isDated(kept)) return line;
  const file = solo.file && (await store.getBlob(solo.file))?.blob;
  // (Without the recording an old line is all there is.)
  if (!file) return line;
  const { stretch } = await opened(file, HEARD_AT, solo.cut);
  const found = await listened(stretch, solo.seconds, onFar);
  await shelve(id, found);
  return found;
}

/**
 * Cuts the long phrases of a recording that was taken in before the app did so
 * by itself. One that somebody has sung from, or has cut in another way, stays
 * as it is.
 */
export async function cutShort(id: string, onFar: (share: number) => void): Promise<void> {
  const solo = solos.peek().find((one) => one.id === id)?.solo;
  if (!solo || isBegun(solo)) return;
  const line = await lineOf(id, solo, onFar);
  if (!line) return;
  const isAsItWas = phrasesOf(line, solo.seconds).join() === solo.phrases.join();
  const phrases = shortPhrasesOf(line, solo.seconds);
  if (isAsItWas && phrases.length > solo.phrases.length) await keepSolo(id, { ...solo, phrases });
}

// ---- how it sounds ------------------------------------------------------------------------

/** The recording that is open, ready to be cut into. */
let open: { id: string; stretch: Promise<Stretches> } | null = null;
/** Gives back the room that it takes. */
export const closeSolo = (): void => void (open = null);

/** The sound of a stretch of a recording, in one channel. Null where the recording is not on this device. */
async function soundIn(id: string, solo: Solo, [from, to]: Span): Promise<Float32Array | null> {
  const hz = audio().sampleRate;
  if (open?.id !== id) {
    const stretch = (async () => {
      const file = solo.file && (await store.getBlob(solo.file))?.blob;
      return file ? (await opened(file, hz, solo.cut)).stretch : () => Promise.resolve(null);
    })();
    // (What went wrong once may work the next time.)
    stretch.catch(() => (open = null));
    open = { id, stretch };
  }
  const stretch = await open.stretch;
  const out = new Float32Array(Math.round((to - from) * hz));
  const long = Math.round(STRETCH * hz);
  const first = Math.round(from * hz);
  let isThere = false;
  for (let k = Math.floor(first / long); k * long < first + out.length; k += 1) {
    const sound = await stretch(k);
    if (!sound) continue;
    isThere = true;
    const some = mixed(sound);
    const at = k * long - first;
    out.set(some.subarray(Math.max(0, -at), Math.min(long, out.length - at)), Math.max(0, at));
  }
  return isThere ? out : null;
}

/** A cut in the middle of a loud voice clicks: so it comes and goes within so many seconds. */
const EDGE = 0.012;

function softened(sound: Float32Array, hz: number): Float32Array {
  const edge = Math.min(sound.length >> 1, Math.round(EDGE * hz));
  for (let i = 0; i < edge; i += 1) {
    sound[i]! *= i / edge;
    sound[sound.length - 1 - i]! *= i / edge;
  }
  return sound;
}

/** What was made last: whoever learns a phrase hears it again and again. */
const made = new Map<string, AudioBuffer>();
const MADE = 6;

/**
 * A stretch of a solo as a sound, so fast and moved by so many cents. `line`
 * is that of the whole solo. Null where its recording is not on this device.
 */
export async function heardAt(
  id: string,
  solo: Solo,
  line: readonly VoicePoint[],
  span: Span,
  { speed, cents }: { speed: number; cents: number },
): Promise<AudioBuffer | null> {
  const name = [id, ...span, speed, cents].join('/');
  const have = made.get(name);
  if (have) return have;
  const hz = audio().sampleRate;
  const [from, to] = span;
  const own = within(line, span).map((point) => ({ ...point, ms: point.ms - from * 1000 }));
  let sound: Float32Array;
  if (solo.file) {
    const raw = await soundIn(id, solo, span);
    if (!raw) return null;
    sound = slowed(raw, hz, own, { speed, cents });
  } else
    sound = toneOf(
      own.map((point) => ({ ...point, ms: point.ms / speed, midi: point.midi + cents / 100 })),
      (to - from) / speed,
      hz,
    );
  const buffer = new AudioBuffer({ length: Math.max(1, sound.length), sampleRate: hz });
  buffer.copyToChannel(softened(sound, hz) as Float32Array<ArrayBuffer>, 0);
  made.set(name, buffer);
  for (const old of [...made.keys()].slice(0, -MADE)) made.delete(old);
  return buffer;
}

/** One note is heard for about so long, in seconds. A shorter one is sung slower, but no slower than this. */
const ONE_NOTE = 1.1;
const SLOWEST = 0.5;
/** The slides from the note before it and to the next are left out, in seconds. */
const SLIDE = 0.035;

/**
 * One rung in the singer's own voice: a note that was held on it, brought to exactly its height. Null
 * where the recording is not on this device, or was never kept.
 */
export async function sungOn(
  id: string,
  solo: Solo,
  known: Known,
  rung: Rung,
): Promise<AudioBuffer | null> {
  const note = solo.file ? heldOn(rung, known) : null;
  if (!note) return null;
  const span: Span = [note.from / 1000 + SLIDE, note.to / 1000 - SLIDE];
  const speed = Math.min(1, Math.max(SLOWEST, (span[1] - span[0]) / ONE_NOTE));
  const cents = (solo.moved ?? 0) + Math.round(100 * (rung.midi - note.midi));
  return heardAt(id, solo, known.line, span, { speed, cents });
}

/** The whole recording for the bar at the bottom of the page. */
export function pieceOfSolo(
  id: string,
  solo: Solo & { file: string },
  line: readonly VoicePoint[],
) {
  const { title, seconds, file, cut, phrases, placed } = solo;
  // (The bar knows nothing of what comes before a stretch, nor of what follows it.)
  const [start, end] = placed?.span ?? [0, seconds];
  const long = end - start;
  const own = line.map((point) => ({ ...point, ms: point.ms - start * 1000 }));
  return {
    ...aboutPage(pageOf(id), title),
    parts: [
      {
        id: file,
        name: 'The voice',
        role: 'tune' as const,
        isUnpitched: true,
        spots: phrases.map(([from, to]) => ({ at: from - start, dur: to - from, high: 60 })),
        shape: shapeOf(own, long),
      },
    ],
    bars: [],
    seconds: long,
    isRecorded: true,
    begin: (from, how) => {
      const running = playTracks(
        {
          key: id,
          seconds: end,
          level: 1,
          tracks: [{ id: file, cut, file: async () => (await store.getBlob(file))?.blob ?? null }],
        },
        { from: start + from, ...how },
      );
      return { ...running, at: () => running.at() - start };
    },
  } satisfies Piece;
}

/** How loud the voice is, every so many seconds. */
const EVERY = 0.25;
function shapeOf(line: readonly VoicePoint[], seconds: number) {
  const loud = new Array<number>(Math.ceil(seconds / EVERY)).fill(0);
  let most = 1e-6;
  for (const { ms, level } of line) {
    const i = Math.min(loud.length - 1, Math.floor(ms / 1000 / EVERY));
    loud[i] = Math.max(loud[i]!, level);
    most = Math.max(most, level);
  }
  return { every: EVERY, loud: loud.map((x) => x / most) };
}

/** What the learner sang, looked at as finely as the singer's own line. */
export const fineOf = (samples: Float32Array, hz: number): VoicePoint[] => fineLine(samples, hz);
