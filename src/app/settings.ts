// The settings, one by one: what each is called, what it does in a sentence or
// two, and how it is set. The page in screens/Settings draws whatever is listed
// here, so a new setting is an entry in this list, a starting value in prefs.ts
// and the line of code somewhere in the app that works by it.

import { nameOf } from '../content/places';
import { SERVICES } from '../engine/listen/services';
import { ENOUGH } from '../engine/schedule/pace';
import { AREAS, type Area } from '../engine/skills/types';
import { tempoLadder } from '../engine/time/tempo';
import { asOwnColours } from './colours';
import { plural } from './format';
import { HOST } from './host';
import { LOOKS } from './looks';
import { DEFAULT_PREFS, rulesFrom, type Prefs, type SettingKey } from './prefs';

export type GroupId =
  | 'sessions'
  | 'reviews'
  | 'time'
  | 'voice'
  | 'sound'
  | 'listening'
  | 'look'
  | 'colours'
  | 'keys'
  | 'record'
  | 'app';

/** A number on a slider, which can also be typed. */
export interface Slider {
  kind: 'slider';
  min: number;
  max: number;
  step: number;
  unit?: string;
  /** What is stored is the number shown divided by this. */
  per?: number;
  /** What the number comes to, in words. `all` holds every setting as it stands. */
  phrase?: (value: number, all: Prefs) => string;
}

/** A number that is a name rather than an amount: it is typed. */
export interface Typed {
  kind: 'typed';
  min: number;
  max: number;
}

export interface Switch {
  kind: 'switch';
}

export interface Choice {
  kind: 'choice';
  options: readonly { value: string; label: string }[];
}

/** One of the looks that suit a light, or a dark, surrounding. */
export interface LookPick {
  kind: 'look';
  scheme: 'light' | 'dark';
}

/** Kinds of practice, each switched on or off. */
export interface Areas {
  kind: 'areas';
}

/** The colours of the looks, one by one. */
export interface Colours {
  kind: 'colours';
}

export type Control = Slider | Typed | Switch | Choice | LookPick | Areas | Colours;

export interface Setting {
  key: SettingKey;
  name: string;
  text: string;
  control: Control;
  /** Leave the row out while this does not hold: it would change nothing. */
  when?: (all: Prefs) => boolean;
  /** The part of the example above that this setting bears on. */
  marks?: string;
  /** A screen that has more to do with this setting. */
  more?: { words: string; at: string };
}

/** Several settings at once: a button each for a few good combinations. */
export interface Preset {
  id: string;
  name: string;
  text: string;
  options: readonly { label: string; sets: Partial<Prefs> }[];
}

export interface Group {
  id: GroupId;
  name: string;
  rows: readonly (Setting | Preset)[];
}

export const isPreset = (row: Setting | Preset): row is Preset => 'options' in row;

const about = (n: number, one: string, many?: string) => `about ${plural(n, one, many)}`;

function waitPhrase(days: number): string {
  if (days % 365 === 0) return days === 365 ? 'a year' : plural(days / 365, 'year');
  if (days >= 60) return about(Math.round(days / 30.4), 'month');
  return days % 7 === 0 ? plural(days / 7, 'week') : '';
}

function tuningPhrase(hz: number): string {
  const cents = Math.round(1200 * Math.log2(hz / 440));
  if (cents === 0) return 'concert pitch';
  return `${Math.abs(cents)} hundredths of a key ${cents > 0 ? 'above' : 'below'} concert pitch`;
}

/** The speeds a tune marked at 100 beats a minute would be offered at. */
export const speedsAt100 = (all: Prefs): number[] => tempoLadder(100, rulesFrom(all));

export const SESSION_LENGTH: Setting = {
  key: 'minutes',
  name: 'Length of a session',
  text: 'Short is fine. Five minutes on most days do more than an hour once a week, because each thing is asked for just as it starts to fade.',
  control: { kind: 'slider', min: 2, max: 15, step: 1, unit: 'minutes' },
};

export const GROUPS: readonly Group[] = [
  {
    id: 'sessions',
    name: 'Sessions',
    rows: [
      {
        id: 'pace',
        name: 'How much is new',
        text: 'Sets the four rows below. Whatever is new today comes back for review tomorrow and after, so more of it now makes longer reviews next week.',
        options: [
          { label: 'Light', sets: { newNotes: 1, newPassages: 1, newOthers: 1, newRounds: 1 } },
          { label: 'Usual', sets: { newNotes: 3, newPassages: 1, newOthers: 2, newRounds: 2 } },
          { label: 'Full', sets: { newNotes: 5, newPassages: 2, newOthers: 3, newRounds: 3 } },
        ],
      },
      {
        key: 'newNotes',
        name: 'New notes',
        text: 'The most in one session. Each is read on the staff first, then found on the keys.',
        control: { kind: 'slider', min: 0, max: 8, step: 1 },
        marks: 'new',
      },
      {
        key: 'newPassages',
        name: 'New passages',
        text: 'The most in one session. A passage is a few bars of your song.',
        control: { kind: 'slider', min: 0, max: 4, step: 1 },
        marks: 'new',
      },
      {
        key: 'newOthers',
        name: 'New tasks of other kinds',
        text: 'The most in one session: rhythms, playing in time, and singing.',
        control: { kind: 'slider', min: 0, max: 6, step: 1 },
        marks: 'new',
      },
      {
        key: 'newRounds',
        name: 'Sessions a day with something new',
        text: 'After as many as this, further sessions on the same day only go over what you have met.',
        control: { kind: 'slider', min: 1, max: 6, step: 1 },
        when: (all) => all.newNotes + all.newPassages + all.newOthers > 0,
        marks: 'new',
      },
      {
        key: 'warmUps',
        name: 'Warming up',
        text: 'The things you are surest of come first, so that a session begins with something that goes well.',
        control: {
          kind: 'slider',
          min: 0,
          max: 4,
          step: 1,
          phrase: (n) => (n === 0 ? 'straight to the hardest' : ''),
        },
        marks: 'warmup',
      },
      {
        key: 'secondLooks',
        name: 'Another look at something new',
        text: 'How often it comes round again before the session ends, when there is time.',
        control: {
          kind: 'slider',
          min: 0,
          max: 3,
          step: 1,
          phrase: (n) => (n === 0 ? 'none' : ''),
        },
        marks: 'retry',
      },
      {
        key: 'lessonSeconds',
        name: 'Time for a lesson',
        text: 'A lesson is read in parts, and this is the longest a part may take. At nothing, sessions leave lessons out and you read them when you like.',
        control: {
          kind: 'slider',
          min: 0,
          max: 300,
          step: 10,
          unit: 'seconds',
          phrase: (n) => (n === 0 ? 'no lessons in sessions' : ''),
        },
        marks: 'why',
      },
      {
        key: 'endOnWin',
        name: 'End on something you know',
        text: 'When the last answer of a session was wrong, one easy thing is added after it.',
        control: { kind: 'switch' },
      },
      {
        key: 'stopAfter',
        name: 'Suggest stopping after',
        text: 'Said once in a sitting, after a right answer, so that practice ends well.',
        control: {
          kind: 'slider',
          min: 0,
          max: 60,
          step: 5,
          unit: 'minutes',
          phrase: (n) => (n === 0 ? 'never' : ''),
        },
      },
      {
        key: 'areasOff',
        name: 'What sessions use on this device',
        text: 'Switch off what cannot be done here, such as finding keys on a phone, or singing where others would hear it. It is not lost: it waits for a device where it can.',
        control: { kind: 'areas' },
      },
    ],
  },
  {
    id: 'reviews',
    name: 'Reviews',
    rows: [
      {
        key: 'recall',
        name: 'How much to remember',
        text: 'A review comes when your chance of still knowing the thing has sunk to this. Aim higher and reviews come sooner, so there are more of them.',
        control: {
          kind: 'slider',
          min: 80,
          max: 99,
          step: 1,
          unit: '%',
          phrase: (n) => `about ${100 - n} in 100 forgotten when they come back`,
        },
        marks: 'waits',
      },
      {
        key: 'longestWait',
        name: 'Longest wait',
        text: 'However well you know something, it comes back at least this often.',
        control: {
          kind: 'slider',
          min: 14,
          max: 730,
          step: 1,
          unit: 'days',
          phrase: waitPhrase,
        },
        marks: 'waits',
      },
      {
        key: 'fitWaits',
        name: 'Fit the waits to your memory',
        text: `They start out from how fast most people forget. Once you have answered ${ENOUGH} times on a later day, they begin to follow how fast you do.`,
        control: { kind: 'switch' },
        marks: 'waits',
      },
      {
        key: 'slips',
        name: 'Slips a passage may hold',
        text: 'With more wrong notes than this a passage counts as not yet there, and comes back soon.',
        control: {
          kind: 'slider',
          min: 0,
          max: 30,
          step: 1,
          unit: '%',
          phrase: (n) => (n === 0 ? 'every note right' : `up to 1 note in ${Math.ceil(100 / n)}`),
        },
      },
      {
        key: 'quickSeconds',
        name: 'Always quick enough',
        text: 'A right answer this fast is never marked as slow. A slower one is compared with your own usual time.',
        control: { kind: 'slider', min: 1, max: 8, step: 0.5, unit: 'seconds' },
      },
      {
        key: 'dayStarts',
        name: 'A new day begins at',
        text: 'Practice after midnight still belongs to the day before, until this hour.',
        control: {
          kind: 'slider',
          min: 0,
          max: 8,
          step: 1,
          unit: ':00',
          phrase: (n) => (n === 0 ? 'midnight' : 'in the morning'),
        },
      },
    ],
  },
  {
    id: 'time',
    name: 'Playing in time',
    rows: [
      {
        id: 'strictness',
        name: 'How strict',
        text: 'Sets the two rows below.',
        options: [
          { label: 'Kind', sets: { hitWindow: 150, evenWithin: 70 } },
          { label: 'Standard', sets: { hitWindow: 110, evenWithin: 50 } },
          { label: 'Strict', sets: { hitWindow: 70, evenWithin: 30 } },
        ],
      },
      {
        key: 'hitWindow',
        name: 'On the click',
        text: 'A note this far from its click, early or late, still counts. For quick notes the app makes it smaller by itself, or one tap could belong to two notes.',
        control: {
          kind: 'slider',
          min: 40,
          max: 200,
          step: 5,
          unit: 'ms',
          phrase: () => 'thousandths of a second',
        },
        marks: 'window',
      },
      {
        key: 'evenWithin',
        name: 'Even',
        text: 'How far your notes may scatter around their own middle. A run that scatters more passes as shaky and comes back sooner.',
        control: { kind: 'slider', min: 15, max: 100, step: 5, unit: 'ms' },
        marks: 'even',
      },
      {
        key: 'countInBars',
        name: 'Count-in',
        text: 'Clicks before the passage begins, so that you have the speed before the first note.',
        control: {
          kind: 'slider',
          min: 1,
          max: 4,
          step: 1,
          unit: 'bars',
          phrase: (n) => `${n * 4} clicks with four beats in a bar`,
        },
      },
      {
        key: 'firstTempo',
        name: 'First speed',
        text: 'A new passage is offered at this share of its marked speed.',
        control: {
          kind: 'slider',
          min: 40,
          max: 100,
          step: 5,
          unit: '%',
          phrase: (_, all) => `a tune marked 100 begins at ${speedsAt100(all)[0]}`,
        },
        marks: 'speeds',
      },
      {
        key: 'tempoSteps',
        name: 'Speeds on the way up',
        text: 'The first and the marked one both count. More of them make smaller steps.',
        control: { kind: 'slider', min: 2, max: 8, step: 1 },
        when: (all) => all.firstTempo < 100,
        marks: 'speeds',
      },
      {
        key: 'easeOff',
        name: 'Slow down after two misses',
        text: 'The speed offered next is then one step lower.',
        control: { kind: 'switch' },
        marks: 'speeds',
      },
      {
        key: 'clickThrough',
        name: 'Click all the way through',
        text: 'Off, the click counts you in and then leaves you to keep the beat yourself. The lights go on either way.',
        control: { kind: 'switch' },
      },
      {
        key: 'drumsKeepTime',
        name: "A song's own drums in place of the click",
        text: 'A song that has drums can be practised in time to them: the click counts you in, and then its drummer keeps the beat. A microphone that listens for your notes hears the drums as well, unless you wear headphones.',
        control: {
          kind: 'choice',
          options: [
            { value: 'never', label: 'Never' },
            { value: 'cable', label: 'Unless the microphone listens' },
            { value: 'always', label: 'Always (headphones)' },
          ],
        },
      },
      {
        key: 'clickAccent',
        name: 'A higher click on the first beat',
        text: 'It says where each bar begins.',
        control: { kind: 'switch' },
      },
    ],
  },
  {
    id: 'voice',
    name: 'Singing',
    rows: [
      {
        key: 'singWithin',
        name: 'On the note',
        text: 'Your voice may be this far above or below a note and still count as on it. From one key of a piano to the next it is 100 cents, so at 50 everything counts that is nearer to this key than to any other.',
        control: {
          kind: 'slider',
          min: 20,
          max: 100,
          step: 5,
          unit: 'cents',
          phrase: (n) =>
            n <= 25
              ? 'what a good choir aims at'
              : n > 75
                ? 'enough to know which note is meant'
                : '',
        },
        marks: 'within',
      },
      {
        key: 'holdSeconds',
        name: 'Hold a matched note for',
        text: 'When the app sounds a note and you hum it back, it counts once your voice has stayed on it this long.',
        control: { kind: 'slider', min: 1, max: 6, step: 0.5, unit: 'seconds' },
      },
      {
        key: 'singWith',
        name: 'While you sing a part of a song',
        text: 'You get the first note and a count-in either way. The tune along with you is the easiest, and it takes headphones: without them the microphone would hear it and take it for you.',
        control: {
          kind: 'choice',
          options: [
            { value: 'tune', label: 'The tune' },
            { value: 'click', label: 'The click' },
            { value: 'nothing', label: 'Nothing' },
          ],
        },
      },
      {
        key: 'keepTakes',
        name: 'Keep recordings of your singing',
        text: 'Of every part of a song the first one and the latest, so that you can hear what a month has done. They stay in your record and go nowhere else. Off, no new ones are kept.',
        control: { kind: 'switch' },
        more: {
          words: `Listen to them, or find your range, under “${nameOf('voice')}”`,
          at: 'voice',
        },
      },
    ],
  },
  {
    id: 'sound',
    name: 'Sound',
    rows: [
      {
        key: 'loudness',
        name: 'Loudness',
        text: 'Everything the app sounds.',
        control: {
          kind: 'slider',
          min: 0,
          max: 100,
          step: 5,
          unit: '%',
          per: 100,
          phrase: (n) => (n === 0 ? 'silent' : ''),
        },
      },
      {
        key: 'clickVolume',
        name: 'The click',
        text: 'The metronome, against everything else.',
        control: {
          kind: 'slider',
          min: 0,
          max: 100,
          step: 5,
          unit: '%',
          per: 100,
          phrase: (n) => (n === 0 ? 'only the lights keep the beat' : ''),
        },
      },
      {
        key: 'noteVoice',
        name: 'What the notes sound like',
        text: 'Where a lesson is about the sound itself, it uses its own.',
        control: {
          kind: 'choice',
          options: [
            { value: 'keys', label: 'Piano' },
            { value: 'pluck', label: 'String' },
            { value: 'hum', label: 'Hum' },
            { value: 'sine', label: 'Pure tone' },
          ],
        },
      },
      {
        key: 'ownSounds',
        name: 'Each part on its own instrument',
        text: 'A piece for several instruments is played by recordings of them: a violin, a flute, a plucked bass. What is sung is sung by people, one alone or a whole choir, on an “ah”. An instrument is fetched when a piece first needs it. Switched off, the piano plays every part.',
        control: { kind: 'switch' },
      },
      {
        key: 'loudAsWritten',
        name: 'Loud and soft as the page says',
        text: 'The letters and the long wedges under the notes are played: p is soft, f is loud, and under a wedge that opens it grows. A string, a horn or an organ grows while it holds a single note. Switched off, everything is played equally loud.',
        control: { kind: 'switch' },
        more: { words: 'What the signs mean', at: 'why/loudness' },
      },
      {
        key: 'hall',
        name: 'An orchestra plays in a hall',
        text: 'Its sound comes back from the walls and dies away within a second or so, as in a concert hall. Switched off, you hear the players and nothing else. It works at once, also while a piece plays, and only orchestras have a hall.',
        control: { kind: 'switch' },
      },
      {
        key: 'drumVolume',
        name: 'The drums',
        text: 'The drums of a song, against its other instruments.',
        control: {
          kind: 'slider',
          min: 0,
          max: 150,
          step: 5,
          unit: '%',
          per: 100,
          phrase: (n) => (n === 0 ? 'no drums are heard' : ''),
        },
      },
      {
        key: 'chime',
        name: 'A sound after each answer',
        text: 'Two soft high notes for right, one low note for wrong. Both are shown as well.',
        control: { kind: 'switch' },
      },
      {
        key: 'a4',
        name: 'Tuning',
        text: 'The A above middle C, in vibrations a second. Change it if your instrument is tuned to something else: the app sounds its notes by it and listens by it.',
        control: {
          kind: 'slider',
          min: 415,
          max: 466,
          step: 1,
          unit: 'Hz',
          phrase: tuningPhrase,
        },
      },
    ],
  },
  {
    id: 'listening',
    name: 'Listening to records',
    rows: [
      {
        key: 'listenAlong',
        name: 'Let the app listen along',
        text: 'While you judge a record, the microphone hears it too, and the app measures it: tempo, busyness, brightness, loudness and key. You see its numbers after your verdict and not before.',
        control: { kind: 'switch' },
        more: { words: nameOf('listen'), at: 'listen' },
      },
      {
        key: 'keepClips',
        name: 'Keep the openings',
        text: 'The first twenty seconds of every record the app listens to, for ear games with your own records. They stay on this device alone: no backup and no folder holds them. Off, only the numbers are kept.',
        control: { kind: 'switch' },
      },
      {
        key: 'service',
        name: 'Where you listen',
        text: 'A song to hear opens as a search there. The app itself plays nothing from it.',
        control: {
          kind: 'choice',
          options: Object.entries(SERVICES).map(([value, { name }]) => ({ value, label: name })),
        },
        more: { words: 'See what to hear next', at: 'recommend' },
      },
    ],
  },
  {
    id: 'look',
    name: 'Look',
    rows: [
      {
        key: 'scheme',
        name: 'Light or dark',
        text:
          HOST === 'obsidian'
            ? 'The app can be light when Obsidian is light and dark when it is dark, or always the same. The button in the corner of every page flips it. Kept for this device.'
            : 'The app can be light when this device is light and dark when it is dark, or always the same. The button in the corner of every page flips it. Kept for this device.',
        control: {
          kind: 'choice',
          options: [
            { value: 'follow', label: HOST === 'obsidian' ? 'As Obsidian is' : 'As the device is' },
            { value: 'light', label: 'Light' },
            { value: 'dark', label: 'Dark' },
          ],
        },
      },
      {
        key: 'lookLight',
        name: 'When it is light',
        text: 'Each is shown in its own colours and type.',
        control: { kind: 'look', scheme: 'light' },
        when: (all) => all.scheme !== 'dark',
        more: { words: 'Change its colours', at: 'settings/colours' },
      },
      {
        key: 'lookDark',
        name: 'When it is dark',
        text: 'Each is shown in its own colours and type.',
        control: { kind: 'look', scheme: 'dark' },
        when: (all) => all.scheme !== 'light',
        more: { words: 'Change its colours', at: 'settings/colours' },
      },
      {
        key: 'textSize',
        name: 'Size of the text',
        text: 'Everything grows with it, buttons and keys too.',
        control: { kind: 'slider', min: 80, max: 140, step: 5, unit: '%' },
      },
      {
        key: 'notationSize',
        name: 'Size of the notes',
        text: 'The staff and what is on it. Larger notes put fewer bars on a line.',
        control: { kind: 'slider', min: 70, max: 180, step: 5, unit: '%' },
        marks: 'staff',
      },
      {
        key: 'grain',
        name: 'Grain in the paper',
        text: 'Folio and Nocturne have a faint grain, like a printed page.',
        control: { kind: 'switch' },
        when: (all) =>
          LOOKS.some(
            (look) =>
              look.family === 'folio' &&
              ((all.scheme !== 'dark' && look.id === all.lookLight) ||
                (all.scheme !== 'light' && look.id === all.lookDark)),
          ),
      },
      {
        key: 'calm',
        name: 'Less movement',
        text: 'Nothing slides or fades. If your device asks for that already, the app does as it asks.',
        control: { kind: 'switch' },
      },
    ],
  },
  {
    id: 'colours',
    name: 'Colours',
    rows: [
      {
        key: 'colours',
        name: 'Colours of your own',
        text: 'Every look can be changed colour by colour. The rest of it stays as it is, and so do the other looks.',
        control: { kind: 'colours' },
      },
    ],
  },
  {
    id: 'keys',
    name: 'Keys and inputs',
    rows: [
      {
        key: 'keyNames',
        name: 'Names on the on-screen keys',
        text: 'They are left out wherever finding the key is the task.',
        control: {
          kind: 'choice',
          options: [
            { value: 'none', label: 'None' },
            { value: 'c', label: 'Only C' },
            { value: 'all', label: 'All' },
          ],
        },
        marks: 'names',
      },
      {
        key: 'keyLetters',
        name: 'The computer’s letters on them',
        text: 'A S D F G and on play the white keys, W E T Y U the black ones. These letters are not the names of the notes: they are hidden unless you want them, and always where finding the key is the task.',
        control: { kind: 'switch' },
        marks: 'letters',
      },
      {
        key: 'keySound',
        name: 'On-screen keys sound',
        text: 'Off, they are silent and still count.',
        control: { kind: 'switch' },
      },
      {
        key: 'midiChannel',
        name: 'Your keyboard’s channel',
        text: `A cable carries sixteen channels, and most keyboards use 1 for the keys you press. “${nameOf('setup')}” shows the channel of everything that arrives.`,
        control: { kind: 'typed', min: 1, max: 16 },
        more: { words: nameOf('setup'), at: 'setup' },
      },
      {
        key: 'micTaps',
        name: 'A clap counts as a tap',
        text: 'In rhythm drills the microphone listens for claps and knocks. A room is full of sudden sounds that are not you, so this is off unless you want it.',
        control: { kind: 'switch' },
        more: { words: 'Measure how late your taps and keys run', at: 'time' },
      },
      {
        key: 'micKeys',
        name: 'Both hands through the microphone',
        text: 'Without a cable, the microphone can follow several keys at once where the app knows what ought to come. It is a third of a second late and misses a key now and then. Sessions bring you such parts only with a cable, or when this is on.',
        control: { kind: 'switch' },
      },
    ],
  },
  {
    id: 'record',
    name: 'Your record',
    rows: [
      {
        key: 'historyDays',
        name: 'Daily copies',
        text: 'One copy of the record is kept for each of the last days you practised. An older one goes when a new one is made.',
        control: { kind: 'slider', min: 3, max: 90, step: 1, unit: 'days' },
      },
    ],
  },
  {
    id: 'app',
    name: 'This app',
    rows: [
      {
        key: 'newPieces',
        name: 'Look for new free pieces',
        text: `Once a day, when you open “${nameOf('add')}”, the app asks the place its code is kept at whether the free libraries have new pieces, and fetches their list if they have. Nothing of yours is sent. Switched off, it looks only when you press “Look for new ones” there.`,
        control: { kind: 'switch' },
      },
    ],
  },
];

const isSetting = (row: Setting | Preset): row is Setting => !isPreset(row);

/** Every single setting, in the order they are shown. */
export const SETTINGS: readonly Setting[] = [
  SESSION_LENGTH,
  ...GROUPS.flatMap((group) => group.rows.filter(isSetting)),
];

/** The number a slider shows for what is stored, and back. Rounded, so that 0.55 is 55 and not 55.00000000000001. */
export function shownNumber(control: Slider, stored: number): number {
  return Number((stored * (control.per ?? 1)).toFixed(4));
}
export function storedNumber(control: Slider | Typed, shown: number): number {
  const kept = Math.min(control.max, Math.max(control.min, shown));
  if (control.kind === 'typed') return Math.round(kept);
  // Onto the slider's own steps, counted from its lowest value.
  const step = control.min + Math.round((kept - control.min) / control.step) * control.step;
  return Number((step / (control.per ?? 1)).toFixed(6));
}

function usableValue(setting: Setting, value: unknown): unknown {
  const { control, key } = setting;
  const start = DEFAULT_PREFS[key];
  switch (control.kind) {
    case 'slider':
      return typeof value === 'number' && Number.isFinite(value)
        ? storedNumber(control, shownNumber(control, value))
        : start;
    case 'typed':
      return typeof value === 'number' && Number.isFinite(value)
        ? storedNumber(control, value)
        : start;
    case 'switch':
      return typeof value === 'boolean' ? value : start;
    case 'choice':
      return control.options.some((option) => option.value === value) ? value : start;
    case 'look':
      return LOOKS.some((look) => look.id === value && look.scheme === control.scheme)
        ? value
        : start;
    case 'areas':
      return Array.isArray(value)
        ? AREAS.filter((area) => (value as Area[]).includes(area))
        : start;
    case 'colours':
      return asOwnColours(value);
  }
}

/**
 * Settings the app can work by. They may come from a file that was changed by
 * hand, or from a version that allowed something else: a value that makes no
 * sense here is replaced by the nearest that does, or by the starting one.
 */
export function usable(all: Prefs): Prefs {
  const out: Record<string, unknown> = { ...all };
  for (const setting of SETTINGS) out[setting.key] = usableValue(setting, all[setting.key]);
  return out as unknown as Prefs;
}

export const sameValue = (a: unknown, b: unknown): boolean =>
  a === b || JSON.stringify(a) === JSON.stringify(b);

/** Only what is on the settings page, out of everything the app remembers. */
export function settingsOf(all: Prefs): Partial<Prefs> {
  return Object.fromEntries(SETTINGS.map(({ key }) => [key, all[key]])) as Partial<Prefs>;
}

/** The settings in which two sets differ. */
export function differing(a: Partial<Prefs>, b: Partial<Prefs>): Setting[] {
  return SETTINGS.filter(({ key }) => !sameValue(a[key], b[key]));
}
