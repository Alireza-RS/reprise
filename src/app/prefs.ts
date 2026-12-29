// What the learner can choose, and what the app starts with.
//
// This file knows the names, the starting values and which of them belong to
// this device. How each one is shown on the settings page is in settings.ts;
// what each one does is in the part of the app that works by it.

import type { Voice } from '../audio/engine';
import type { ServiceId } from '../engine/listen/services';
import type { KeptSeats } from '../engine/player/stage';
import type { SessionShape } from '../engine/session/planner';
import type { Rules } from '../engine/rules';
import type { Area } from '../engine/skills/types';
import type { OwnColours } from './colours';
import { LOOK_FOR, lookOf } from './looks';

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
  // Sessions
  /** Session length in minutes. */
  minutes: number;
  /** New notes in one session. */
  newNotes: number;
  /** New passages in one session. */
  newPassages: number;
  /** New tasks of other kinds in one session. */
  newOthers: number;
  /** How many sessions a day may bring something new. */
  newRounds: number;
  /** How many of the surest reviews come first. */
  warmUps: number;
  /** How many times something new comes round again in its first session. */
  secondLooks: number;
  /** Longest part of a lesson in a session, in seconds. 0: none. */
  lessonSeconds: number;
  /** Minutes of practice in one sitting after which stopping is suggested. 0: never. */
  stopAfter: number;
  /** Add one easy thing when the last answer of a session was wrong. */
  endOnWin: boolean;
  /** Kinds of practice that sessions on this device leave out. */
  areasOff: readonly Area[];

  // Reviews
  /** The share of reviews that should be remembered, in per cent. */
  recall: number;
  /** The most days between two reviews of the same thing. */
  longestWait: number;
  /** Fit the waits to how fast this learner forgets, once there is enough of a record. */
  fitWaits: boolean;
  /** The hour at which a new practice day starts. */
  dayStarts: number;
  /** An answer at least this quick is never called slow, in seconds. */
  quickSeconds: number;
  /** Share of wrong notes a passage may hold and still pass, in per cent. */
  slips: number;

  // Playing in time
  /** Widest distance from the click that counts as on it, in milliseconds. */
  hitWindow: number;
  /** Widest scatter that counts as even, in milliseconds. */
  evenWithin: number;
  /** Bars of clicks before a passage. */
  countInBars: number;
  /** The first speed of a passage, in per cent of the marked one. */
  firstTempo: number;
  /** How many speeds there are from the first to the marked one, both included. */
  tempoSteps: number;
  /** Offer a slower speed after two misses in a row. */
  easeOff: boolean;
  /** Go on clicking after the count-in. */
  clickThrough: boolean;
  /**
   * A song that has drums is practised in time to them, and not to the click:
   * never, unless the microphone listens for the notes (it would hear the drums
   * as well), or always, for whoever wears headphones.
   */
  drumsKeepTime: 'never' | 'cable' | 'always';
  /** Click higher on the first beat of a bar. */
  clickAccent: boolean;

  // Singing
  /** How far from a note the voice may be and still count as on it, in cents. */
  singWithin: number;
  /** How long a matched note is held, in seconds. */
  holdSeconds: number;
  /** What the app sounds while a passage is sung. */
  singWith: 'nothing' | 'click' | 'tune';
  /** Keep the first and the latest recording of every passage sung. */
  keepTakes: boolean;

  // Sound
  /** Loudness of everything the app sounds, 0 to 1. */
  loudness: number;
  /** Loudness of the metronome's click, 0 to 1. */
  clickVolume: number;
  /** A sound after each answer. */
  chime: boolean;
  /** What the notes sound like, where a lesson does not ask for something of its own. */
  noteVoice: Voice;
  /** A piece for several instruments is played by recordings of them, and not all of it by the piano. */
  ownSounds: boolean;
  /** A piece is played as loud and as soft as the signs on its page say. */
  loudAsWritten: boolean;
  /** An orchestra is heard as if it played in a hall. */
  hall: boolean;
  /** How loud the drums of a piece are beside its other instruments: 1 as they come. */
  drumVolume: number;
  /** Tuning reference: the frequency of the A above middle C. */
  a4: number;

  // Listening to records
  /** The microphone listens along while a record is being judged, and measures it. */
  listenAlong: boolean;
  /** Keep the opening of each record it has listened to, on this device alone. What was measured is always kept. */
  keepClips: boolean;
  /** Where a song that is to be heard is looked for: a name in engine/listen/services. */
  service: ServiceId;

  // Look
  /** Light or dark: as the host is, or always the one. The button in the corner of every page changes it too. */
  scheme: 'follow' | 'light' | 'dark';
  /** The look worn when it is light, and the one when it is dark: ids in app/looks. */
  lookLight: string;
  lookDark: string;
  /** Colours of the learner's own on top of a look: see app/colours. */
  colours: OwnColours;
  /** Size of everything written, in per cent. */
  textSize: number;
  /** Size of the notes on the staff, in per cent. */
  notationSize: number;
  /** The faint grain of the paper. */
  grain: boolean;
  /** Leave out what slides and fades. */
  calm: boolean;

  // Keys and inputs
  /** Which on-screen keys carry the names of their notes. */
  keyNames: 'none' | 'c' | 'all';
  /**
   * Print the letter of the computer key on each on-screen key. Off unless
   * asked for: the computer's A sits on the note C, and two sets of letters
   * are the last thing needed by somebody learning one. (Records from before
   * hold "keyHints", which was on for everyone. It is left alone and not read.)
   */
  keyLetters: boolean;
  /** On-screen keys sound when they are pressed. */
  keySound: boolean;
  /** MIDI channel the played keys arrive on. */
  midiChannel: number;
  /** Let claps and taps heard by the microphone count in rhythm tapping. */
  micTaps: boolean;
  /** Without a cable the microphone follows drills in which several keys go down at once. */
  micKeys: boolean;

  // This app
  /** Look once a day, when a song is to be added, whether the free libraries have anything new. */
  newPieces: boolean;

  // The record
  /** How many daily copies of the record are kept. */
  historyDays: number;

  // Not on the settings page: found out or chosen elsewhere
  /** True once the microphone has worked on this device, so sessions may use it. */
  micOk: boolean;
  /** The song the one-tap session works on, or null to let the app choose. */
  songId: string | null;
  /** Who is silent when a piece plays, piece by piece: the voices of a song by their numbers, and any other part by its name. */
  resting: Readonly<Record<string, readonly (number | string)[]>>;
  /** Who has been given another seat on the stage of a song, song by song (see engine/player/stage). */
  seats: Readonly<Record<string, KeptSeats>>;
  /** Whether the bar shows who plays, with a switch for each. */
  partsOpen: boolean;
  /**
   * How the learner plays into songs: on which instrument, whether the keys that fit are shown, whether the black
   * ones are the five safe notes, whether their own keyboard is heard instead of the app, and in which key a song
   * is, by its page, where they know that better than the app.
   */
  freestyle: {
    as: string;
    fits: boolean;
    black: boolean;
    mute: boolean;
    keys: Readonly<Record<string, string>>;
  };
  /** Comfortable singing range as MIDI numbers, once measured. */
  voice: { low: number; high: number; measuredAt: number } | null;
  /** Usual lateness of each kind of input on this device (see engine/time/calibrate for the kinds). */
  timing: Record<string, TimingCal>;
  /** Until when sessions on this device ask for no singing, because somebody could not sing where they were (the app's clock, in ms). */
  quietUntil: number;
  /** The same for what can only be done with sound, because somebody could not hear the app where they were. */
  soundlessUntil: number;
  /** The same for what needs the guitar in the hands, because it was not there. */
  guitarlessUntil: number;
  /** Show the taste lab's findings although songs are still waiting for a verdict. */
  seeTaste: boolean;
  /** The chords the learner says they can play, as the hits write them: "0" is C, "9m" is A minor. */
  knownChords: readonly string[];
  /** "What to hear next" may put forward songs that few people know, too. */
  lessKnown: boolean;
  /** The chapters that are folded away in the list of lessons. */
  chaptersFolded: readonly string[];
}

export const DEFAULT_PREFS: Readonly<Prefs> = {
  minutes: 5,
  newNotes: 3,
  newPassages: 1,
  newOthers: 2,
  newRounds: 2,
  warmUps: 2,
  secondLooks: 2,
  lessonSeconds: 110,
  stopAfter: 25,
  endOnWin: true,
  areasOff: [],

  recall: 97,
  longestWait: 365,
  fitWaits: true,
  dayStarts: 4,
  quickSeconds: 2.5,
  slips: 15,

  hitWindow: 110,
  evenWithin: 50,
  countInBars: 1,
  firstTempo: 70,
  tempoSteps: 4,
  easeOff: true,
  clickThrough: true,
  drumsKeepTime: 'cable',
  clickAccent: true,

  singWithin: 50,
  holdSeconds: 2,
  singWith: 'click',
  keepTakes: true,

  loudness: 1,
  clickVolume: 0.5,
  chime: true,
  noteVoice: 'keys',
  ownSounds: true,
  loudAsWritten: true,
  hall: true,
  drumVolume: 1,
  a4: 440,

  listenAlong: false,
  keepClips: false,
  service: 'tidal',

  scheme: 'follow',
  lookLight: LOOK_FOR.light,
  lookDark: LOOK_FOR.dark,
  colours: {},
  textSize: 100,
  notationSize: 100,
  grain: true,
  calm: false,

  keyNames: 'none',
  keyLetters: false,
  keySound: true,
  midiChannel: 1,
  micTaps: false,
  micKeys: false,

  newPieces: true,

  historyDays: 14,

  micOk: false,
  songId: null,
  resting: {},
  seats: {},
  partsOpen: true,
  freestyle: { as: 'piano', fits: true, black: false, mute: false, keys: {} },
  voice: null,
  timing: {},
  quietUntil: 0,
  soundlessUntil: 0,
  guitarlessUntil: 0,
  seeTaste: false,
  // C, F and G, as after the first lessons.
  knownChords: ['0', '5', '7'],
  lessKnown: false,
  chaptersFolded: [],
};

/** What is remembered beside the settings: found out by the app, or chosen on another screen. */
type Beside =
  | 'micOk'
  | 'songId'
  | 'resting'
  | 'seats'
  | 'partsOpen'
  | 'freestyle'
  | 'voice'
  | 'timing'
  | 'quietUntil'
  | 'soundlessUntil'
  | 'guitarlessUntil'
  | 'seeTaste'
  | 'knownChords'
  | 'lessKnown'
  | 'chaptersFolded';

/** Everything that is on the settings page. */
export type SettingKey = Exclude<keyof Prefs, Beside>;

/**
 * Settings that describe this device and not the learner: which channel its
 * cable uses, whether its microphone works, how late its inputs run, how loud
 * it is, how large its screen shows things, what can be practised on it. They
 * are kept in a document of their own, named after the device, so that a
 * record opened on a second device brings the learner's choices with it and
 * leaves the first device's behind.
 */
const DEVICE_KEYS = [
  'midiChannel',
  'micOk',
  'timing',
  'quietUntil',
  'soundlessUntil',
  'guitarlessUntil',
  'clickVolume',
  'micTaps',
  'micKeys',
  'areasOff',
  'loudness',
  'chime',
  'scheme',
  'textSize',
  'notationSize',
  'calm',
  'keySound',
  'singWith',
  'listenAlong',
  'keepClips',
] as const satisfies readonly (keyof Prefs)[];

export const isDeviceKey = (key: string): boolean =>
  (DEVICE_KEYS as readonly string[]).includes(key);

/**
 * The part of the settings that belongs to this device, or the part that
 * belongs to the learner. Names this version does not know are kept with the
 * learner's: a newer version on another device may have put them there.
 */
export function partOf(all: Partial<Prefs>, device: boolean): Partial<Prefs> {
  return Object.fromEntries(
    Object.entries(all).filter(([key]) => isDeviceKey(key) === device),
  ) as Partial<Prefs>;
}

/** Names under which earlier versions kept the look. They stay in the record as they were. */
interface EarlierLook {
  /** One look for always, from before light and dark could be told apart. */
  look?: unknown;
  /** Light or dark, when that was one choice for all devices. */
  lookMode?: unknown;
}

/**
 * The learner's settings as an earlier version stored them, in today's form.
 * Light or dark is each device's own choice now, and one that has not made it
 * starts from the choice that used to count for all. Whoever had picked one
 * look for always, other than the starting one, keeps exactly that; nobody can
 * say of the starting one whether it was picked, so it follows light and dark.
 */
export function broughtUpToDate(stored: Partial<Prefs> & EarlierLook): Partial<Prefs> {
  const { look: id, lookMode } = stored;
  if (lookMode === 'follow' || lookMode === 'light' || lookMode === 'dark')
    return { ...stored, scheme: lookMode };
  const look = lookOf(id);
  if (look.id !== id || look.id === LOOK_FOR.light) return stored;
  return {
    ...stored,
    scheme: look.scheme,
    ...(look.scheme === 'dark' ? { lookDark: look.id } : { lookLight: look.id }),
  };
}

/** The numbers by which tries are marked and passages taken, as the settings have them. */
export function rulesFrom(p: Prefs): Rules {
  return {
    quickMs: p.quickSeconds * 1000,
    slips: p.slips / 100,
    hitWindowMs: p.hitWindow,
    evenWithinMs: p.evenWithin,
    countInBars: p.countInBars,
    firstTempo: p.firstTempo / 100,
    tempoSteps: p.tempoSteps,
    easeOff: p.easeOff,
    dayStartsAt: p.dayStarts,
    a4: p.a4,
    onNoteWithin: p.singWithin,
  };
}

/** What a session is made of, as the settings have it. */
export function shapeFrom(p: Prefs): SessionShape {
  return {
    newNotes: p.newNotes,
    newPassages: p.newPassages,
    newOthers: p.newOthers,
    newRounds: p.newRounds,
    warmUps: p.warmUps,
    secondLooks: p.secondLooks,
    lessonSeconds: p.lessonSeconds,
  };
}
