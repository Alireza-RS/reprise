// From a MIDI file to a page of music. The file says when each key went down
// and came up. What a reader needs is missing and has to be found: where the
// beats fall that the player meant, which notes make up one line, how each
// length is written, and what the notes are called.

import { FIRM, keptDrums } from '../drums/kit';
import { noteWeights, rankKeys } from '../listen/keyfind';
import { spelledToMidi, type SpelledNote } from '../music/notes';
import type { Mode } from '../music/scales';
import type { AtHand } from '../score/athand';
import { eachOnce } from '../score/asks';
import { speedsOf } from '../score/pace';
import { sungAs } from '../score/names';
import { kindOf, soundNamed } from '../score/players';
import { HAIR, TICKS_PER_QUARTER, beatTicksFor } from '../score/score';
import type { SetTurn } from '../score/ways';
import {
  eventTicks,
  fifthsOf,
  keyWith,
  meterTicks,
  nameAtFifth,
  sameKey,
  sameMeter,
  type Meter,
  type Sheet,
  type SheetBar,
  type SheetClef,
  type SheetEvent,
  type SheetKey,
  type SheetVoice,
} from '../score/sheet';
import {
  beatIsThree,
  countedFrom,
  isPickup,
  layOut,
  namesFor,
  placed,
  spellLine,
  strengthAt,
  type Nameless,
  type Stretch,
} from '../score/spell';
import { NOISES, drumsOf } from './beaten';
import { castBy, isAsPrinted } from './cast';
import {
  FileTrouble,
  likelyTune,
  withBraces,
  type FileSong,
  type Mark,
  type Part,
} from './filesong';
import { DRUM_CHANNEL, parseMidi, type MidiFile, type Remark } from './midifile';
import { seatOrchestra } from './orchestra';
import { syllable, titleOf } from './reading';
import { SUNG, withSingers } from './singers';
import { signsBehind, unlessSaid, type Said } from './strengths';
import {
  aboveOf,
  besideOf,
  chordsIn,
  isShaken,
  moodIn,
  restsIn,
  sendingIn,
  shakenEvery,
  signsSending,
  signText,
  trillsOn,
  turnsIn,
  typedNames,
  unlessBeside,
  withBeside,
  type Turn,
} from './typed';

/** Sixteen families of sounds, eight numbers each. */
const FAMILIES = [
  'Piano',
  'Bells',
  'Organ',
  'Guitar',
  'Bass',
  'Strings',
  'Voices and strings',
  'Brass',
  'Saxophone or clarinet',
  'Flute',
  'Synthesizer, tune',
  'Synthesizer, chords',
  'Synthesizer, effects',
  'Plucked instrument',
  'Steel drums',
];
const GUITAR = 3;
const DRUMS = DRUM_CHANNEL;

/** One note, in the ticks of the score. */
export interface Note {
  midi: number;
  start: number;
  end: number;
  /** How hard it is struck, from 1 to 127. */
  force?: number;
  /** Little notes squeezed in before it. */
  grace?: number[];
  /** It is known to belong to the tune. */
  isTune?: boolean;
  /** How it is played on a guitar, where the file says so. */
  atHand?: AtHand;
  /** The signs that its typist put at it, and those that come while it sounds. */
  signs?: readonly string[];
  later?: readonly LaterSign[];
}

interface LaterSign {
  at: number;
  sign: string;
}

/** What begins together in one voice. */
interface Group {
  start: number;
  end: number;
  midis: number[];
  grace?: number[];
  signs?: readonly string[];
  later?: readonly LaterSign[];
  /** Written longer than it is held, with a dot above it. */
  isShort?: boolean;
  /** Its run goes on with a stroke of another voice of the staff. */
  isHandedOn?: boolean;
}

interface Bar {
  start: number;
  length: number;
  meter: Meter;
  /** Where in a full bar it begins: not at its beginning where only notes before a full bar are in it. */
  place: number;
  /** The signs of a repeat at its beginning and at its end. */
  turns?: Pick<SheetBar, 'opens' | 'closes' | 'ending' | 'double'>;
}

/** One instrument of the file, or one hand of a keyboard whose hands have a track each. */
export interface Player {
  name: string;
  family: number;
  /** The sound that the file sets for it, where it sets one. */
  program?: number;
  notes: Note[];
  words: { at: number; text: string }[];
  /** The left hand belongs to the right one, which stands just before it. */
  hand?: 'right' | 'left';
  /** What its typist wrote beside the notes. Where this is there, all of it is, and nothing is guessed. */
  said?: Remark[];
}

/** What the typist of a part calls a key at a moment, where that is known. */
type Calls = ReturnType<typeof typedNames>;

/** A line of notes on its way to paper. */
interface Line {
  groups: Group[];
  staff: number;
  clef: SheetClef;
  /** A second voice on its staff: where it is silent, the page says nothing. */
  isSecond: boolean;
  others: Others;
}

export interface MidiHints {
  /** How many quarter notes come before the first full bar, where somebody knows it. */
  pickup?: number;
  /** The key, where it is known better than from what a MIDI file says of it. */
  key?: SheetKey;
  /** Who plays, in the words of the library that the file is from: "2 Guitars". */
  forWhat?: string;
  /** Where words such as "D.C." send whoever plays, page by page, where that was set by hand. */
  ways?: Readonly<Record<number, readonly SetTurn[]>>;
  /** What the file has not, in words for the learner. */
  lacks?: string;
}

const QUARTER = TICKS_PER_QUARTER;
/** No rest shorter than this is written between two notes of a line. */
const BREATH = QUARTER / 8;

export const readMidi = (data: Uint8Array, hints: MidiHints = {}): FileSong =>
  onThePage(parseMidi(data), hints);

/** Notes that are only known by their times become a page. */
export function onThePage(file: MidiFile, hints: MidiHints = {}): FileSong {
  const remarks: string[] = hints.lacks ? [hints.lacks] : [];
  const scale = QUARTER / file.perQuarter;
  const { forWhat = '' } = hints;
  const { players, drums, kit } = playersOf(file, scale, forWhat);
  if (players.length === 0)
    throw new FileTrouble(
      drums ? 'There are only drums in this file.' : 'There are no notes in this file.',
    );
  if (forWhat) remarks.push(...seatOrchestra(players, forWhat));
  asOneGuitar(players, forWhat);
  // Whatever is done to the times of the notes is done to the drums' as well: they go together.
  const everybody = kit ? [...players, kit] : players;
  if (drums && !kit) remarks.push('The noises in this file are left out.');
  if (forWhat && lowerGuitars(players, forWhat))
    remarks.push(
      'Guitar music is printed an octave higher than it sounds, and this file has the printed notes. Here they sound where a guitar has them.',
    );

  // Notation programs write every note exactly on its beat, hands do not.
  const near = Math.max(0.6 * scale, Math.min(1.1 * scale, QUARTER / 200));
  const lead = leadOf(file, scale, players, near);
  if (lead) later(file, everybody, -lead, scale);
  // (A last note may be no more than a dab, and is to have its bar like any other.)
  const last = Math.max(
    ...everybody.flatMap((p) => p.notes.map((n) => Math.max(n.end, n.start + 2 * BREATH))),
  );
  const isSaid = saysFirstBar(file, scale);
  const pickup = isSaid ? 0 : (hints.pickup ?? likelyPickup(file, scale, players));
  const isUnknown = !isSaid && hints.pickup === undefined;
  if (isUnknown && pickup > 0)
    remarks.push(
      'The file does not say where its first full bar begins. Reprise worked it out from the long notes and the bass.',
    );
  const slack = file.isExact || keepsTime(startsOf(players), near) ? near : 0;
  if (slack) straighten(file, everybody, slack, scale);
  const turns = turnsIn(file.said).map((turn) => ({ ...turn, at: turn.at * scale }));
  const early = inPlace(turned(barsOf(file, scale, last, pickup), turns), startsOf(players));
  if (!slack && isFree(players))
    remarks.push(
      'This was played freely, without a beat to go by, so the lengths of the notes are a guess.',
    );
  if (swings(players, early)) {
    unswing(everybody, early);
    remarks.push(
      'It is played with a swing: long, short, long, short. As usual in print, the notes are written even.',
    );
  }
  const grids = players.map((player) => {
    if (slack) player.notes = withLittle(player.notes, slack);
    return snap(player.notes, early, slack);
  });
  const bars = trimmed(early, everybody, isUnknown && pickup === 0);
  const { key } = hints;
  const keys = key ? bars.map(() => key) : keysOf(file, scale, players, bars, remarks);

  const isMany = players.filter(isBowed).length > 2;
  const alone = players.map((player, i) => linesOf(player, grids[i]!, isMany && isBowed(player)));
  const known = players.findIndex((p) => p.notes.some((n) => n.isTune));
  const guessed = () => {
    const first = pageOf(file, players, alone, bars, keys, forWhat);
    return alone.flat()[likelyTune(first.sheet, first.parts)]!;
  };
  const tune = known >= 0 ? alone[known]![0]! : guessed();
  // The tune stays a line of its own. Elsewhere two voices that move together are chords.
  const lines = alone.map((some) => asChords(some, bars, tune));
  // (A last note that was held a little too long had opened a bar in which nothing happens.)
  const end = Math.max(
    ...lines.flat().flatMap(({ groups }) => groups.map((group) => group.end)),
    ...(kit?.notes.map((n) => n.end) ?? []),
  );
  const used = bars.filter(({ start }, i) => i === 0 || start < end - HAIR);
  // (Where the typist's own signs are known, nothing is worked out.)
  const untold = players.flatMap(({ said }, i) => (said ? [] : [i]));
  const { said: found, isGuess } = signsBehind(
    untold.map((i) => {
      const player = players[i]!;
      const [first] = lines[i]!;
      const tune = new Set(
        first?.groups.flatMap(({ start, midis }) => midis.map((m) => m + start)),
      );
      return { ...player, tune: player.notes.filter(({ start, midi }) => tune.has(midi + start)) };
    }),
    used,
  );
  const said = players.map((_, i): Said => found[untold.indexOf(i)] ?? new Map());
  if (isGuess)
    remarks.push(
      'The file has no signs for loud and soft, only how hard each key was struck. The signs on the page are worked out from that.',
    );
  const heard = said.map((own, i) =>
    players[i]!.hand === 'left' && said[i - 1] ? unlessSaid(own, said[i - 1]!) : own,
  );
  const page = pageOf(file, players, lines, used, keys, forWhat, heard);
  const { parts } = page;
  // The drums, each stroke in its bar.
  const beaten = used.map(({ start, length }) =>
    (kit?.notes ?? [])
      .filter((n) => n.start >= start - HAIR && n.start < start + length - HAIR)
      .map((n) => ({
        at: Math.max(0, Math.round(n.start - start)),
        key: n.midi,
        loud: n.force ?? FIRM,
      })),
  );
  const drumsKept = keptDrums(
    beaten,
    used.map(({ length }) => length),
  );
  if (drumsKept.left)
    remarks.push(
      `${drumsKept.left} ${drumsKept.left === 1 ? 'stroke is' : 'strokes are'} of noises that the drum kit has not, and left out.`,
    );
  const sheet = {
    ...page.sheet,
    bars: page.sheet.bars.map((bar, b) =>
      drumsKept.bars[b] ? { ...bar, drums: drumsKept.bars[b] } : bar,
    ),
  };
  const [opening] = bars;
  const full = meterTicks(opening!.meter);
  const barLines = {
    before: (opening!.length < full - HAIR ? opening!.length : 0) / QUARTER,
    step: beatTicksFor(opening!.meter) / QUARTER,
    full: full / QUARTER,
  };
  return {
    sheet,
    parts,
    marks: marksOf(file, players, used),
    tune: lines.flat().indexOf(tune),
    remarks,
    lines: barLines,
  };
}

/** What stands above everybody's notes: chords, and what sends whoever plays elsewhere. */
function marksOf(file: MidiFile, players: readonly Player[], bars: readonly Bar[]): Mark[] {
  const scale = QUARTER / file.perQuarter;
  const place = (moment: number, isBehind: boolean): Pick<Mark, 'bar' | 'at'> | null => {
    const at = Math.round(moment);
    const bar = bars.findLastIndex(({ start }) => start <= at + (isBehind ? -HAIR : HAIR));
    if (bar < 0) return null;
    const { start, length } = bars[bar]!;
    const isIn = isBehind || at < start + length - HAIR;
    return isIn ? { bar, at: Math.min(length, Math.max(0, at - start)) } : null;
  };
  const chords = chordsIn(file.said).flatMap(({ at, name }) => {
    const its = place(at * scale, false);
    return its ? [{ ...its, chord: name }] : [];
  });
  const sent = [
    ...sendingIn(file.said).map((one) => ({ ...one, at: one.at * scale })),
    ...players.flatMap(({ said = [] }) => sendingIn(said)),
    ...players.flatMap(({ notes }) =>
      notes.flatMap(({ start, signs }) => {
        const its = signsSending(signs);
        return its ? [{ at: start, signs: its, isBehind: false }] : [];
      }),
    ),
  ];
  return [
    ...chords,
    ...sent.flatMap(({ at, isBehind, ...its }): Mark[] => {
      // (Behind the last note there is no bar that begins then.)
      const there = place(at, isBehind) ?? place(at, true);
      return there ? [{ ...there, ...its }] : [];
    }),
  ];
}

/** The whole page: every line of every player, bar by bar. */
function pageOf(
  file: MidiFile,
  players: readonly Player[],
  lines: readonly (readonly Line[])[],
  bars: readonly Bar[],
  keys: readonly SheetKey[],
  forWhat: string,
  said: readonly Said[] = [],
): Pick<FileSong, 'sheet' | 'parts'> {
  const voices: SheetVoice[] = [];
  const pages: SheetEvent[][][] = [];
  const parts: Part[] = [];
  const calls = players.map(({ said }) => (said ? typedNames(said) : () => null));
  const named = namesOf(lines, bars, keys, calls);
  let staves = 0;
  players.forEach(({ name, words, hand, program, notes, said: typed }, i) => {
    const own = lines[i]!;
    const rests = restsIn(typed ?? []).flatMap(({ at, ticks }) => [at, at + ticks]);
    const alone = rests.sort((a, b) => a - b);
    if (hand !== 'left') parts.push({ name, voices: [] });
    // Each sign stands once: under the first voice that begins a note there.
    const signs = new Map(said[i]);
    const hands = new Map(
      notes.flatMap(({ start, midi, atHand }) => (atHand ? [[`${start} ${midi}`, atHand]] : [])),
    );
    parts.at(-1)!.voices.push(...own.map((_, l) => voices.length + l));
    own.forEach((line, l) => {
      voices.push({
        staff: staves + line.staff,
        clef: line.clef,
        name,
        ...(program === undefined ? {} : { program }),
      });
      const its = l === 0 ? words : [];
      pages.push(onPaper(line, bars, keys, named, its, signs, hands, calls[i]!, alone));
    });
    staves += Math.max(...own.map((l) => l.staff)) + 1;
  });
  const { quarters, paces } = speedsIn(file, bars);
  const beat = beatTicksFor(bars[0]!.meter) / QUARTER;
  const mood = moodIn(file.said);
  const sheet = {
    title: titleIn(file),
    composer: '',
    meter: bars[0]!.meter,
    key: keys[0]!,
    ...(quarters ? { tempo: Math.round((quarters * 10) / beat) / 10 } : {}),
    ...(mood ? { mood } : {}),
    voices,
    bars: bars.map((bar, b): SheetBar => ({
      id: b,
      voices: pages.map((voice) => voice[b]!),
      ...(paces[b] ? { paces: paces[b] } : {}),
      ...(b > 0 && !sameMeter(bar.meter, bars[b - 1]!.meter) ? { meter: bar.meter } : {}),
      ...(b > 0 && keys[b] !== keys[b - 1] ? { key: keys[b]! } : {}),
      ...(keys[b + 1] && keys[b] !== keys[b + 1] ? { double: true } : {}),
      ...bar.turns,
    })),
  };
  const page = { sheet: withWhatIsBeside(sheet, file, players, lines, bars), parts };
  const cast = withSingers(page, forWhat, chordsIn(file.said).length > 0);
  return {
    sheet: { ...cast.sheet, voices: withBraces(cast.sheet.voices, cast.parts) },
    parts: cast.parts,
  };
}

/** The page with what the typists wrote beside the notes: each thing once for the two hands of a keyboard. */
function withWhatIsBeside(
  sheet: Sheet,
  file: MidiFile,
  players: readonly Player[],
  lines: readonly (readonly Line[])[],
  bars: readonly Bar[],
): Sheet {
  const starts = bars.map(({ start }) => start);
  const spotOf = (at: number) => {
    const bar = Math.max(
      0,
      bars.findLastIndex(({ start }) => start <= at + HAIR),
    );
    return [bar, Math.max(0, at - starts[bar]!)] as const;
  };
  const scale = QUARTER / file.perQuarter;
  const above = aboveOf(
    file.said.map((one) => ({ ...one, at: one.at * scale })),
    spotOf,
  );
  let out = sheet;
  let first = 0;
  let last: ReturnType<typeof besideOf> | null = null;
  players.forEach(({ said, hand }, i) => {
    const voices = lines[i]!.map((_, l) => first + l);
    first += voices.length;
    const own = said ? besideOf(said, spotOf) : null;
    if (own && i === 0) {
      out = withBeside(out, voices, unlessBeside(above, own), starts);
      // (What stands beside the number for the speed already is not said again.)
      own.words = own.words.filter(
        ({ spot, text }) => text !== sheet.mood || spot.some((n) => n > HAIR),
      );
    }
    const isLeft = hand === 'left' && last;
    if (own) out = withBeside(out, voices, isLeft ? unlessBeside(own, last!) : own, starts);
    last = own;
  });
  return out;
}

// ---- who plays ------------------------------------------------------------------

/** Names that programs give to tracks by themselves, and names that say nothing. */
const NO_NAME =
  /^(track|staff|midi|channel|untitled|uniquecontext|\\new|\d+$|.$|(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty)$)/i;
/** What people call the two staves of a keyboard. */
const UPPER = /right|upper|\bup\b|\brh\b|\btop\b|treble|derecha|droite|rechts|staffu$/i;
const LOWER = /left|lower|\bdown\b|\blh\b|bottom|\bbass\b|izquierda|gauche|links|staffl$/i;
const PIANO = 0;
const ORGAN = 2;

function playersOf(
  file: MidiFile,
  scale: number,
  forWhat: string,
): { players: Player[]; drums: boolean; kit: Player | null } {
  const players: Player[] = [];
  let drums = false;
  /** The strokes on drums: as notes that are over in a moment, whose height is the drum's number. */
  const struck: Note[] = [];
  const struckOn = new Set<string>();
  // A sound may be set in one track and used in another.
  const programs = new Map(file.tracks.flatMap((t) => [...t.programs]));
  /** Words in tracks that hold nothing else, and the tracks that they say sing them. */
  const alone: { words: Player['words']; by?: readonly number[] | undefined }[] = [];
  /** What the file itself calls the track of each player, and which of its tracks that is. */
  const labels: string[] = [];
  const places: number[] = [];
  const title = titleIn(file);
  for (const [place, track] of file.tracks.entries()) {
    const programOf = (c: number) => track.programs.get(c) ?? programs.get(c) ?? 0;
    const channels = [...new Set(track.notes.map((n) => n.channel))];
    // LilyPond names the staff and, behind a colon, the voice.
    const [staff = '', voice = ''] = track.name.replace(/\s+/g, ' ').split(/:(?=\w*$)/);
    const isNamed = staff.trim() && !(voice && NO_NAME.test(staff.trim()));
    const name = isNamed ? staff.trim() : voice;
    /** For what is beaten: which drum a note stands for. */
    const beaten = new Map<number, (midi: number) => number>([[DRUMS, (midi) => midi]]);
    for (const c of channels) {
      const set = programOf(c) < NOISES ? track.programs.get(c) : programOf(c);
      const keys = track.notes.filter((n) => n.channel === c).map(({ midi }) => midi);
      const drum = c === DRUMS ? null : drumsOf({ name, program: set, keys }, forWhat);
      if (drum) beaten.set(c, drum);
    }
    const own = channels.filter((c) => !beaten.has(c) && programOf(c) < NOISES);
    drums ||= own.length < channels.length;
    for (const { channel, midi, start, end, force, signs } of track.notes) {
      const drum = beaten.get(channel)?.(midi);
      if (drum === undefined) continue;
      // (Two staves of a score may have the same drum.)
      const stroke = `${channel === DRUMS} ${start} ${drum}`;
      if (channel !== DRUMS && struckOn.has(stroke)) continue;
      struckOn.add(stroke);
      // A roll is one long note on the page, with strokes through its stem.
      const every = shakenEvery(signs) ?? Infinity;
      for (
        let at = start * scale;
        at < Math.max(end * scale - HAIR, start * scale + 1);
        at += every
      )
        struck.push({
          midi: drum,
          start: at,
          // (Long enough for a last stroke, on the first beat of a bar after everything else, to have its bar.)
          end: at + 2 * BREATH,
          ...(force === undefined ? {} : { force }),
        });
    }
    const words = track.words.map((w) => ({ ...w, at: w.at * scale }));
    if (own.length !== 1 && words.length) alone.push({ words, by: track.sungBy });
    for (const channel of own) {
      const family = programOf(channel) >> 3;
      const given = track.programs.get(channel) ?? programs.get(channel);
      labels.push(name);
      places.push(place);
      // The one track of a file is called after the piece, and that is no name for who plays it.
      const isOwn =
        own.length === 1 && name && !NO_NAME.test(name) && !(track === file.tracks[0] && title);
      players.push({
        name: isOwn ? name : calledBy(given, family),
        family,
        ...(given === undefined ? {} : { program: given }),
        notes: track.notes
          .filter((n) => n.channel === channel)
          .map(({ midi, start, end, force, isTune, atHand, signs, later }) => ({
            midi,
            start: start * scale,
            end: end * scale,
            ...(force === undefined ? {} : { force }),
            ...(isTune ? { isTune } : {}),
            ...(atHand ? { atHand } : {}),
            ...(signs ? { signs } : {}),
            ...(later ? { later: later.map((one) => ({ ...one, at: one.at * scale })) } : {}),
          })),
        words: own.length === 1 ? words : [],
        ...(track.typed ? { said: track.typed.map((s) => ({ ...s, at: s.at * scale })) } : {}),
      });
      const { notes, said } = players.at(-1)!;
      if (said) trillsOn(notes, said);
    }
  }
  // They belong to the line that has a note for each of them: to one of those that they name, where
  // they do. Where a choir sings together that is any of its voices, and then each has the words
  // that come in its turn. (A second verse has its line, too, and that has the first one already.
  // But that can only be told where the file says whose words they are.)
  const isSaid = alone.some(({ by }) => by);
  for (const { words, by } of alone.sort((a, b) => Number(!a.by) - Number(!b.by))) {
    const text = JSON.stringify(words);
    const fits = players.map(({ notes }) => {
      const starts = notes.map((n) => n.start).sort((a, b) => a - b);
      const met = words.filter((w) => distance(starts, w.at) < QUARTER / 4).length;
      // (A quick accompaniment has a note for everything.)
      return met > words.length / 2 ? met - (starts.length - met) / 10 : -Infinity;
    });
    const bestOf = (isMine: (p: number) => boolean) =>
      players.reduce(
        (best, _, p) => (isMine(p) && fits[p]! > (fits[best] ?? -Infinity) ? p : best),
        -1,
      );
    const isOpen = (p: number) => players[p]!.words.length === 0;
    const first = players[bestOf((p) => (by ? by.includes(places[p]!) : isSaid || isOpen(p)))];
    if (first?.words.length === 0) first.words = words;
    else if (JSON.stringify(first?.words) === text) {
      const other = players[bestOf(isOpen)];
      if (other) other.words = words;
    }
  }
  onlyChords(
    players,
    labels,
    chordsIn(file.said).map(({ at }) => at * scale),
  );
  nameSingers(players, labels, forWhat);
  const said = file.said.map((s) => ({ ...s, at: s.at * scale }));
  partRoles(players, labels, said);
  if (forWhat) recast(players, labels, forWhat);
  onceEach(players, labels);
  joinHands(players, labels);
  const kit: Player | null = struck.length
    ? { name: 'Drums', family: -1, notes: struck, words: [] }
    : null;
  return { players, drums, kit };
}

/** The name that is printed in front of a staff. */
const printedAt = ({ said = [] }: Player): string =>
  said.flatMap(({ text }) => /^name (.*?)\s*\|/.exec(text)?.[1]?.trim() || [])[0] ?? '';

/** Gives singers whose track has no name the one that is printed: "Singstimme", "I Soprano", or that of a role. */
function nameSingers(players: readonly Player[], labels: string[], forWhat: string): void {
  if (!SUNG.test(forWhat) && players.every(({ words }) => words.length === 0)) return;
  players.forEach((player, p) => {
    const hasWords = player.words.length > 0;
    const isOpen =
      labels[p] === '' || NO_NAME.test(labels[p]!) || (hasWords && !sungAs(labels[p]!));
    const { program = 0 } = player;
    const isOthers = program > 5 && kindOf({ program }) !== 'voice' && !hasWords;
    const name = printedAt(player);
    if (!isOpen || isOthers || !sungAs(name)) return;
    labels[p] = name;
    player.name = name;
  });
}

/** "Sem:" above a staff in an opera: from here on it is Semiramide who sings. */
const ROLE = /^all ad-hoc (\p{L}{3,}):$/u;

/** A line for each person, where several sing from one staff by turns and it says above it whose turn it is. */
function partRoles(players: Player[], labels: string[], said: readonly Remark[]): void {
  const sung = players.filter(({ words }) => words.length > 0);
  const p = players.indexOf(sung[0]!);
  const own = labels[p] ?? '';
  const turns = said.flatMap(({ at, text }) => {
    const name = ROLE.exec(text)?.[1];
    return name ? [{ at, name: own.startsWith(name) ? own : name }] : [];
  });
  if (sung.length !== 1 || turns.length === 0) return;
  const { notes, words } = sung[0]!;
  const first = Math.min(...notes.map(({ start }) => start));
  // (Once in the middle of a song it only says whom the singer turns to.)
  if (turns[0]!.at > first + HAIR) {
    if (turns.length === 1) return;
    turns.unshift({ at: first, name: own });
  }
  const nameAt = (at: number) => (turns.findLast((t) => t.at <= at + HAIR) ?? turns[0]!).name;
  const names = [...new Set(turns.map(({ name }) => name))];
  const each = names.map((name) => ({
    ...{ ...sung[0]!, name },
    notes: notes.filter(({ start }) => nameAt(start) === name),
    words: words.filter(({ at }) => nameAt(at) === name),
  }));
  players.splice(p, 1, ...each);
  labels.splice(p, 1, ...names);
}

/** Takes out whoever only plays the chords that stand above a staff by their names. `at`: where they stand. */
function onlyChords(players: Player[], labels: string[], at: readonly number[]): void {
  if (at.length === 0 || !players.some(({ said }) => said)) return;
  for (let i = players.length - 1; i >= 0; i -= 1) {
    const { notes, said } = players[i]!;
    const met = notes.filter(({ start }) => at.some((one) => Math.abs(one - start) <= HAIR));
    if (said || met.length < 0.8 * notes.length) continue;
    players.splice(i, 1);
    labels.splice(i, 1);
  }
}

/** Puts right who plays, where the library that a file is from knows better than the file. */
function recast(players: readonly Player[], labels: readonly string[], forWhat: string): void {
  const roles = castBy(
    forWhat,
    players.map(({ program, notes }, i) => ({
      name: NO_NAME.test(labels[i]!) ? '' : labels[i]!,
      ...(program === undefined ? {} : { program }),
      isLine: isOneLine(notes),
    })),
  );
  players.forEach((player, i) => {
    const role = roles[i];
    if (!role) return;
    const wasCalled = calledBy(player.program, player.family);
    player.program = role.program;
    player.family = role.program >> 3;
    if (role.name) player.name = role.name;
    else if (player.name === wasCalled || NO_NAME.test(labels[i]!))
      player.name = calledBy(role.program, player.family);
  });
}

/**
 * An organ has several rows of pipes for every key, and some files say so with
 * a line for each row that sounds. The same notes once more are nothing to play.
 */
function onceEach(players: Player[], labels: string[]): void {
  const known = new Set<string>();
  for (let i = 0; i < players.length; i += 1) {
    const { family, notes } = players[i]!;
    if (family !== ORGAN) continue;
    const line = notes
      .map(({ midi, start }) => `${start} ${midi}`)
      .sort()
      .join();
    if (known.has(line)) {
      players.splice(i, 1);
      labels.splice(i, 1);
      i -= 1;
    }
    known.add(line);
  }
}

/** Whether a part is a guitar's: by its sound, or, where its file gives it none, by its name. */
const isGuitars = ({ family, name }: Pick<Player, 'family' | 'name'>): boolean =>
  family === GUITAR || /guit|\blute\b|vihuela/i.test(name);

/** What a library calls the player of a piece for one guitar, or for one of its kin. */
const ONE_GUITAR = /^\W*(classical |spanish |baroque )?(guitar|lute|vihuela)\W*$/i;
/** So many strings can sound at once. */
const STRINGS = 6;

/**
 * Some files give each voice of a guitar a track of its own. Where the library
 * says that the piece is for one guitar they are one player's, unless they have
 * names of their own, or there are too many of them for its strings.
 */
function asOneGuitar(players: Player[], words: string): void {
  if (players.length < 2 || !ONE_GUITAR.test(words)) return;
  if (players.some((p) => !isGuitars(p) || p.name !== players[0]!.name)) return;
  const notes = players.flatMap((p) => p.notes).sort((a, b) => a.start - b.start);
  const ends: number[] = [];
  for (const { start, end } of notes) {
    ends.splice(0, ends.length, ...ends.filter((one) => one > start + HAIR), end);
    if (ends.length > STRINGS) return;
  }
  const said = players.flatMap((p) => p.said ?? []);
  players[0]!.notes = notes;
  if (players.every((p) => p.said))
    players[0]!.said = said.filter(
      ({ at, text }, i) => said.findIndex((one) => one.at === at && one.text === text) === i,
    );
  players.length = 1;
}

/** Lets the guitars of a piece sound where they do, if the file has the printed notes. Says whether it had to. */
function lowerGuitars(players: readonly Player[], forWhat: string): boolean {
  const guitars = players.filter(isGuitars);
  const keys = guitars.flatMap(({ notes }) => notes.map(({ midi }) => midi));
  if (!isAsPrinted(forWhat, keys)) return false;
  for (const { notes } of guitars)
    for (const note of notes) {
      note.midi -= 12;
      if (note.grace) note.grace = note.grace.map((midi) => midi - 12);
    }
  return true;
}

/** Finds the two hands of one keyboard among players that follow each other. */
function joinHands(players: readonly Player[], labels: readonly string[]): void {
  const keys = players.filter((p) => p.family === PIANO || p.family === ORGAN);
  const height = (p: Player) => p.notes.reduce((sum, n) => sum + n.midi, 0) / p.notes.length;
  players.forEach((right, i) => {
    const left = players[i + 1];
    if (!left || right.hand || left.family !== right.family) return;
    // Whoever sings has no hands.
    if (right.words.length || left.words.length || isGuitars(right)) return;
    const [upper, lower] = [labels[i]!, labels[i + 1]!];
    const isSaid = UPPER.test(upper) && LOWER.test(lower);
    // Nobody says it, but there is one keyboard, and it has two staves.
    const isOne =
      right.name === left.name ||
      [upper, lower].every((label) => /piano/i.test(label) && !/\d/.test(label));
    const isLikely = keys.length === 2 && keys.includes(right) && isOne;
    if (!isSaid && !(isLikely && height(right) > height(left))) return;
    right.hand = 'right';
    left.hand = 'left';
    right.name = left.name = calledBy(
      right.program === left.program ? right.program : undefined,
      right.family,
    );
  });
}

/** What a part is called whose file gives it a sound and no name: the instrument, where the number is one instrument's, and else its family. */
const calledBy = (program: number | undefined, family: number): string =>
  (program === undefined ? null : soundNamed(program)) ?? FAMILIES[family]!;

/** The first of an ordered list that is not before a place. */
function firstFrom(places: readonly number[], at: number): number {
  let low = 0;
  let high = places.length;
  while (low < high) {
    const middle = (low + high) >> 1;
    if (places[middle]! < at) low = middle + 1;
    else high = middle;
  }
  return low;
}

/** How far a place is from the nearest one of an ordered list. */
function distance(places: readonly number[], at: number): number {
  const i = firstFrom(places, at);
  return Math.min(
    Math.abs((places[i] ?? Infinity) - at),
    Math.abs((places[i - 1] ?? -Infinity) - at),
  );
}

const HEADS = /^(tempo|conductor|control|master|global|sequence|song|seq)\b/i;

function titleIn(file: MidiFile): string {
  const [first] = file.tracks;
  // The first track of most files has no notes, and its name is that of the song.
  if (!first || (first.notes.length > 0 && file.tracks.length > 1)) return '';
  return HEADS.test(first.name) || NO_NAME.test(first.name) ? '' : titleOf(first.name);
}

/** How fast it goes, and in which bars that changes. */
function speedsIn(file: MidiFile, bars: readonly Bar[]) {
  const scale = QUARTER / file.perQuarter;
  const said = file.tempos.map(({ at, perMinute }) => {
    // (What is said before the first bar, where the file begins with a silence, holds in it.)
    const place = Math.max(bars[0]!.start, Math.round(at * scale));
    const bar = bars.findLastIndex(({ start }) => start <= place + HAIR);
    return { bar, at: Math.max(0, place - bars[bar]!.start), quarters: perMinute };
  });
  // (And what is said behind the last one, nowhere.)
  return speedsOf(
    said.filter(({ bar, at }) => at < bars[bar]!.length),
    bars.length,
  );
}

// ---- bars -------------------------------------------------------------------------

/** All bars from the beginning of the file to its last note. */
function barsOf(file: MidiFile, scale: number, last: number, pickup = 0): Bar[] {
  const changes = file.meters.map((m) => ({
    at: Math.round(m.at * scale),
    meter: { num: m.num, den: m.den },
  }));
  const bars: Bar[] = [];
  let meter: Meter = { num: 4, den: 4 };
  let start = 0;
  if (pickup > 0) {
    start = Math.round(pickup * QUARTER);
    bars.push({ start: 0, length: start, meter: changes[0]?.meter ?? meter, place: 0 });
  }
  do {
    // (One that comes a little late still belongs here. But a first bar may be as short as that.)
    const late = () => Math.min(BREATH, bars.length > 0 ? BREATH : meterTicks(meter) / 2);
    while (changes.length && changes[0]!.at <= start + late()) meter = changes.shift()!.meter;
    const full = meterTicks(meter);
    // A new time signature in the middle of a bar ends it there. Where it comes less than a beat
    // behind a full bar, that bit is no bar of its own: the one before is longer than usual.
    const cut = changes.length ? changes[0]!.at - start : Infinity;
    const isOver = cut > full + BREATH && cut < full + full / meter.num - BREATH;
    bars.push({ start, length: isOver || cut < full - BREATH ? cut : full, meter, place: 0 });
    start += bars.at(-1)!.length;
  } while (start < last - BREATH);
  // Some programs give the notes before the first full bar a time signature of their own. One that
  // comes again is what it says: five quarters and six in turn.
  const [first, second, ...rest] = bars;
  if (
    second &&
    first!.length < second.length &&
    !sameMeter(first!.meter, second.meter) &&
    !rest.some((bar) => sameMeter(bar.meter, first!.meter))
  )
    first!.meter = second.meter;
  return bars;
}

/**
 * The same bars with the signs of the repeats. A passage that is played again may begin and end in
 * the middle of a bar, behind an upbeat. Then each side of the sign is a bar of its own.
 */
function turned(bars: readonly Bar[], turns: readonly Turn[]): Bar[] {
  const out = bars.map((bar) => ({ ...bar }));
  for (const { at, opens, closes, ending, endsBracket, double } of turns) {
    let b = out.findLastIndex(({ start }) => start <= at + BREATH);
    const bar = out[b];
    if (!bar || at > bar.start + bar.length + BREATH) continue;
    const isEnd = at > bar.start + bar.length - BREATH;
    if (isEnd) b += 1;
    else if (at > bar.start + BREATH) {
      const length = Math.round(at) - bar.start;
      const { turns: its, ...rest } = bar;
      const { closes: over, double: line, ...begins } = its ?? {};
      const ends = { ...(over ? { closes: over } : {}), ...(line ? { double: line } : {}) };
      out.splice(
        b,
        1,
        { ...rest, length, turns: begins },
        { ...rest, start: bar.start + length, length: bar.length - length, turns: ends },
      );
      b += 1;
    }
    const [before, after] = [out[b - 1], out[b]];
    if (before) {
      const line = double || endsBracket ? { double: true } : {};
      before.turns = { ...before.turns, ...(closes ? { closes: true } : line) };
    }
    if (after && (ending || (opens && b > 0)))
      after.turns = { ...after.turns, ...(opens ? { opens } : {}), ...(ending ? { ending } : {}) };
  }
  return out;
}

/** The same bars, and from where each one is counted. */
function inPlace(bars: readonly Bar[], starts: readonly number[]): Bar[] {
  return bars.map((bar, b) => {
    const { start, length, meter } = bar;
    const inside = starts.filter((at) => at > start - HAIR && at < start + length - HAIR);
    const isEarly = isPickup(length, meter, bars[b - 1]?.length);
    return {
      ...bar,
      place: countedFrom(
        length,
        meter,
        isEarly,
        inside.map((at) => at - start),
      ),
    };
  });
}

/** How much a note counts by where it stands: at the beginning of a bar, at its half, on a beat, between beats. */
const WEIGHTS = [1, 0.6, 0.35, 0.1, 0.1];

/** Whether a file says where its second bar begins: with a time signature that stands just there. */
function saysFirstBar({ meters }: MidiFile, scale: number): boolean {
  const [first, second] = meters;
  if (!first || !second || first.at * scale > BREATH) return false;
  return Math.abs(second.at * scale - meterTicks({ num: first.num, den: first.den })) < BREATH;
}

/**
 * How many quarter notes come before the first full bar, in a file that
 * begins with its first note and does not say. Long notes, and notes of the
 * bass, mostly fall where a bar begins. The bar lines are moved only where
 * that makes a clear difference: of 473 songs with a short beginning this finds
 * 270 and gets 24 wrong, and of 1,000 without one it moves 27.
 */
function likelyPickup(file: MidiFile, scale: number, players: readonly Player[]): number {
  const notes = players.flatMap((p) => p.notes);
  const [first, second] = file.meters;
  const meter = first ? { num: first.num, den: first.den } : { num: 4, den: 4 };
  const full = meterTicks(meter);
  if (second) {
    // A time signature that comes in the middle of a bar: the lines before it stand wrong.
    const over = Math.round(second.at * scale) % full;
    const isShort = second.at * scale < full;
    const isEven = Math.abs(offBy(over / QUARTER, 2)) * QUARTER < HAIR;
    return isShort || !isEven || over < BREATH || full - over < BREATH ? 0 : over / QUARTER;
  }
  // A handful of notes or bars says nothing about where they begin.
  if (notes.length < 20 || Math.max(...notes.map((n) => n.end)) < 4 * full) return 0;
  // A file that begins with a rest says where its bars are.
  if (Math.min(...notes.map((n) => n.start)) > BREATH) return 0;
  const beat = beatTicksFor(meter);
  const byStart = new Map<number, Note[]>();
  for (const note of notes) {
    const start = Math.round(note.start / BREATH) * BREATH;
    byStart.set(start, [...(byStart.get(start) ?? []), note]);
  }
  const length = (n: Note) => Math.min(n.end - n.start, 2 * beat) / QUARTER;
  const heavy = [...byStart].map(([start, some]) => {
    const lowest = some.reduce((low, n) => (n.midi < low.midi ? n : low));
    const all = some.reduce((sum, n) => sum + Math.sqrt(length(n)), 0) / Math.sqrt(some.length);
    return { start, weight: all + (lowest.midi < 55 ? 2 * length(lowest) : 0) };
  });
  /** How well the notes sit when the first bar line stands here. */
  const fit = (at: number) => {
    const sum = heavy.reduce((total, { start, weight }) => {
      const place = (((start - at) % full) + full) % full;
      return total + weight * (WEIGHTS[strengthAt(place, meter)] ?? 0);
    }, 0);
    return sum;
  };
  const step = QUARTER / 2;
  const asItIs = fit(0);
  let best = 0;
  let most = asItIs * 1.15;
  for (let at = step; at < full; at += step) {
    const now = fit(at);
    if (now > most) [best, most] = [at, now];
  }
  // Half a bar on, the notes sit nearly as well in most times, and a short beginning is the more usual one.
  const less = best - full / 2;
  const isNear = meter.num % 2 === 0 && less > HAIR && fit(less) * 1.15 > most;
  return (isNear ? less : best) / QUARTER;
}

/**
 * Leaves out empty bars at the beginning. A first bar that is silent for half
 * its time or longer begins with its first note: the notes before the first
 * full bar.
 */
function trimmed(bars: readonly Bar[], players: readonly Player[], mayCut: boolean): Bar[] {
  const first = Math.min(...players.flatMap((p) => p.notes.map((n) => n.start)));
  const from = Math.max(
    0,
    bars.findIndex((bar) => bar.start + bar.length > first + HAIR),
  );
  const [opening, ...rest] = bars.slice(from);
  const silent = first - opening!.start;
  return mayCut && rest.length && silent >= opening!.length / 2 - HAIR
    ? [
        {
          ...opening!,
          start: first,
          length: opening!.length - silent,
          place: opening!.place + silent,
        },
        ...rest,
      ]
    : [opening!, ...rest];
}

function barAt(bars: readonly Bar[], at: number): Bar {
  let low = 0;
  let high = bars.length - 1;
  while (low < high) {
    const middle = (low + high + 1) >> 1;
    if (bars[middle]!.start <= at + HAIR) low = middle;
    else high = middle - 1;
  }
  return bars[low]!;
}

interface Beat {
  from: number;
  ticks: number;
  /** It falls into three, as in 6/8. */
  isThree: boolean;
}

/** The beat in which a place lies. The last beat before a full bar ends with it. */
function beatAt(bars: readonly Bar[], at: number): Beat {
  const bar = barAt(bars, at);
  const ticks = beatTicksFor(bar.meter);
  const from = bar.start - (bar.place % ticks);
  const n = Math.floor((at - from + HAIR) / ticks);
  return { from: from + n * ticks, ticks, isThree: beatIsThree(bar.meter) };
}

// ---- beats --------------------------------------------------------------------------

/** Into how many equal parts a beat falls, the simplest first, and how unlikely each is. */
const HALVES: readonly (readonly [number, number])[] = [
  [1, 0],
  [2, 0.7],
  [4, 1.6],
  [3, 2.2],
  [6, 3.6],
  [8, 4.4],
];
const FINEST = [16, 5.2] as const;
const THIRDS: readonly (readonly [number, number])[] = [
  [1, 0],
  [3, 0.7],
  [6, 1.6],
  [2, 2.4],
  [4, 3.6],
  [12, 4.4],
];
/** Into what a quarter note may fall where every note is exactly in time. */
const EXACT = [16, 24, 5, 7, 10, 32, 9, 14, 48];
/** The ones among them that a note is likely to stand on by more than chance. */
const PLAIN = [16, 24, 5, 7, 10];
/** Into what a beat may fall there, the simplest first. */
const SIMPLEST = [1, 2, 4, 3, 6, 8, 5, 7, 12, 16, 10, 9, 18, 24];
/** How far a hand strays from the beat, as a part of a beat. */
const STRAY = 0.04;

/** How far a place is from the nearest of so many equal parts. */
const offBy = (at: number, parts: number) => at - Math.round(at * parts) / parts;

/** The place a note stands on where it is exactly in time, or null. */
function exactPlace(at: number, slack: number): number | null {
  const parts = EXACT.find((n) => Math.abs(offBy(at / QUARTER, n)) * QUARTER <= slack);
  return parts ? Math.round((Math.round((at / QUARTER) * parts) / parts) * QUARTER) : null;
}

const isOn = (at: number, slack: number) => exactPlace(at, slack) !== null;

/** Where notes begin, without the very short ones, which may be little notes, as long as there are others. */
function startsOf(players: readonly Player[]): number[] {
  const notes = players.flatMap((p) => p.notes);
  const longer = notes.filter((n) => n.end - n.start >= QUARTER * 0.12);
  return (longer.length > notes.length / 2 ? longer : notes).map((n) => n.start);
}

/** Whether nearly all notes begin exactly on some division of the beat. */
function keepsTime(starts: readonly number[], slack: number, divisions = EXACT): boolean {
  // In a file that counts coarsely nearly every place is one of those: then only the commoner ones.
  const some = slack > QUARTER / 300 ? divisions.slice(0, 4) : divisions;
  const exact = starts.filter((at) =>
    some.some((parts) => Math.abs(offBy(at / QUARTER, parts)) * QUARTER <= slack),
  );
  return exact.length >= starts.length * 0.9;
}

/**
 * How much too late everything is. A piece that begins with little notes is
 * counted from the first of them by some programs, and all its beats come
 * later by that much.
 */
function leadOf(file: MidiFile, scale: number, players: readonly Player[], slack: number): number {
  const starts = startsOf(players);
  const fits = (lead: number) =>
    keepsTime(
      starts.map((at) => at - lead),
      slack,
      PLAIN,
    );
  const all = players.flatMap((p) => p.notes.map((n) => n.start));
  const few = [...new Set(all)].sort((x, y) => x - y).slice(0, 6);
  // (A file that says only after them what time it is in says where the first bar begins.)
  const said = (file.meters[0]?.at ?? 0) * scale;
  const isSaid = all.some((at) => Math.abs(at - said) <= slack) && few[0]! < said - slack;
  if (isSaid && said < QUARTER / 2) return said;
  if (few[0]! > BREATH || fits(0)) return 0;
  return few.slice(1).find((at) => at < QUARTER / 2 && fits(at)) ?? 0;
}

/** Moves everything in a file by the same time, or everything from a place on. */
function later(
  file: MidiFile,
  players: readonly Player[],
  by: number,
  scale: number,
  from = -Infinity,
  isLate: (at: number) => boolean = () => true,
): void {
  const moved = (at: number) => (at >= from ? at + by : at);
  const all = <T extends { at: number }>(some: readonly T[]): T[] =>
    some.map((one) => ({ ...one, at: moved(one.at) }));
  for (const player of players) {
    player.notes = player.notes.map((n) => ({
      ...n,
      start: moved(n.start),
      end: moved(n.end),
      ...(n.later ? { later: all(n.later) } : {}),
    }));
    player.words = all(player.words);
    if (player.said) player.said = all(player.said);
  }
  for (const list of [file.meters, file.keys, file.tempos, file.said])
    for (const change of list)
      if (isLate(change.at * scale)) change.at = Math.max(0, moved(change.at * scale) / scale);
}

/** So many notes in a row that are late by the same little time are no accident. */
const IN_A_ROW = 8;

/**
 * Little notes in the middle of a piece push all that follows a little further
 * on in some files, and there it stays to the end. It is moved back.
 */
function straighten(
  file: MidiFile,
  players: readonly Player[],
  slack: number,
  scale: number,
): void {
  const starts = [...new Set(startsOf(players))].sort((a, b) => a - b);
  let by = 0;
  let off: number[] = [];
  for (const at of starts) {
    if (isPlain(at + by, slack)) {
      off = [];
      continue;
    }
    off.push(at + by);
    if (off.length < IN_A_ROW) continue;
    const [first] = off;
    const late = [16, 24]
      .map((parts) => offBy(first! / QUARTER, parts) * QUARTER)
      .find((one) => off.every((place) => isPlain(place - one, slack)));
    if (late !== undefined) {
      // (Bar lines that stand where they should have not been pushed along.)
      later(file, players, -late, scale, first! - slack, (place) => !isPlain(place, slack));
      by -= late;
    }
    off = [];
  }
}

/** Whether notes fall anywhere, as if there were no beat: then they are as far from any sixteenth or triplet as chance has it. */
function isFree(players: readonly Player[]): boolean {
  const places = players.flatMap((p) => p.notes.map((n) => n.start / QUARTER));
  const far = places.map((at) => Math.min(Math.abs(offBy(at, 4)), Math.abs(offBy(at, 3))));
  return places.length >= 16 && far.reduce((a, b) => a + b, 0) / far.length > 0.041;
}

/** Where in its quarter note a place lies, from 0 to 1. Swing is a matter of quarters, whatever the beat is. */
function inQuarter(bars: readonly Bar[], at: number): { from: number; part: number } | null {
  const beat = beatAt(bars, at);
  if (beat.isThree) return null;
  const n = Math.floor((at - beat.from + HAIR) / QUARTER);
  const from = beat.from + n * QUARTER;
  return { from, part: (at - from) / QUARTER };
}

/** Whether the notes between the beats come late, at two thirds, and hardly ever anywhere else. */
function swings(players: readonly Player[], bars: readonly Bar[]): boolean {
  let late = 0;
  let other = 0;
  for (const { notes } of players)
    for (const { start } of notes) {
      const part = inQuarter(bars, start)?.part ?? 0;
      if (part < 0.15 || part > 0.88) continue;
      if (Math.abs(part - 2 / 3) < 0.07) late += 1;
      else other += 1;
    }
  return late >= 8 && late > 6 * other;
}

/** Turns long and short into two halves again. */
function unswing(players: readonly Player[], bars: readonly Bar[]): void {
  const even = (at: number) => {
    const place = inQuarter(bars, at);
    if (!place) return at;
    const { from, part } = place;
    return from + QUARTER * (part < 2 / 3 ? part * 0.75 : 0.5 + (part - 2 / 3) * 1.5);
  };
  for (const player of players)
    player.notes = player.notes.map((n) => ({ ...n, start: even(n.start), end: even(n.end) }));
}

const isPlain = (at: number, slack: number) =>
  PLAIN.some((parts) => Math.abs(offBy(at / QUARTER, parts)) * QUARTER <= slack);

/** Little notes last for this part of what their shapes say in the files that LilyPond writes. */
const LILYPOND = 9 / 40;
/** No row of little notes is longer: a whole scale may be one. */
const MANY = 32;

/**
 * Finds little notes in a file that is otherwise exactly in time. They are
 * short, stand off the beat, and run into a note on it. Some programs put them
 * on the beat and the note itself after them. The ones that close a trill come
 * a little early, with a silence before the next note.
 */
function withLittle(notes: readonly Note[], slack: number): Note[] {
  const sorted = [...notes].sort((a, b) => a.start - b.start || a.midi - b.midi);
  const starts = sorted.map((n) => n.start);
  const taken = new Set<Note>();
  const out = new Map<Note, { grace: number[]; start: number }>();
  const lasts = (n: Note) => n.end - n.start;
  const isShort = (n: Note) => lasts(n) < QUARTER * 0.27;
  /** Nobody writes a note as short as this but as a little one. */
  const isTiny = (n: Note) => lasts(n) < QUARTER * 0.03;
  /**
   * They stand where no other note would. The first of three may do so by
   * chance: then they are as long as LilyPond makes them, whose files these mostly are.
   */
  const areOff = ([first, ...more]: readonly Note[]) => {
    // (Or before the piece begins.)
    if (first!.start < -HAIR || !isPlain(first!.start, slack)) return true;
    const step = ((more.at(-1)?.end ?? first!.end) - first!.start) / (more.length + 1);
    return (
      more.some((n) => !isPlain(n.start, slack)) &&
      [2, 4, 8, 16].some((part) => Math.abs(step - (LILYPOND * QUARTER) / part) <= slack)
    );
  };
  const same = (a: number, b: number) => Math.abs(a - b) <= 2 * slack;
  const around = (from: number, to: number) =>
    sorted.slice(firstFrom(starts, from), firstFrom(starts, to));
  for (const first of sorted) {
    if (taken.has(first) || !isShort(first)) continue;
    const before = around(first.start - 4 * QUARTER, first.start - slack).filter(
      (n) => same(n.end, first.start) && !taken.has(n),
    );
    // One of many fast notes of the same length: these are nine to a beat, or the like.
    if (before.some((n) => same(lasts(n), lasts(first)))) continue;
    // One little note after the other, as long as each begins where the last one ends.
    const run = [first];
    let main: Note | undefined;
    while (!main && run.length < MANY) {
      const end = run.at(-1)!.end;
      const near = around(end - 2 * slack, end + QUARTER / 16)
        .filter((n) => !run.includes(n) && !taken.has(n))
        .sort(
          (a, b) =>
            (same(a.start, b.start) ? 0 : a.start - b.start) ||
            Math.abs(a.midi - first.midi) - Math.abs(b.midi - first.midi),
        );
      const twin = near.find((n) => same(lasts(n), lasts(first)));
      const target = near.find(
        (n) => !isTiny(n) && (!isShort(n) || (areOff(run) && isPlain(n.start, slack))),
      );
      const next =
        twin ??
        near.find((n) => isTiny(n) && same(n.start, end)) ??
        (target ? undefined : near.find((n) => !isPlain(n.start, slack)));
      if (next) run.push(next);
      else if (target) main = target;
      else break;
    }
    const isOff = areOff(run);
    const end = run.at(-1)!.end;
    const isClosing = !main && isOff && isPlain(end, 2 * slack) && before.length > 0;
    if (isClosing) main = around(end, end + QUARTER + slack).find((n) => isPlain(n.start, slack));
    if (!main || end - first.start > QUARTER * 0.4) continue;
    const leads = isOff && isPlain(main.start, slack);
    const instead = !isOff && !isPlain(main.start, slack) && isPlain(main.end, slack);
    if (!leads && !instead) continue;
    for (const little of run) taken.add(little);
    // They take their time from the note before, which is written as long as it is without them.
    if (leads) for (const n of before) n.end = main.start;
    out.set(main, {
      grace: [...(out.get(main)?.grace ?? []), ...run.map((n) => n.midi)],
      start: instead ? first.start : main.start,
    });
  }
  // Notes before the very beginning that lead nowhere have no place on the page.
  return sorted
    .filter((n) => !taken.has(n) && n.start > -HAIR)
    .map((n) => ({ ...n, ...out.get(n) }));
}

/** Where the notes of one player are meant to end. */
interface Grid {
  /** The place for the end of a note that was held until a certain time. */
  endAt(at: number, length: number): number;
  /** The file has every end where it belongs. Otherwise keys were let go a little early or late. */
  isExact: boolean;
  /** How far behind the beginning of its bar a place is. */
  inBar: (at: number) => number;
  /** Where the beat ends in which a place lies. */
  beatEnd: (at: number) => number;
}

/**
 * Moves every note to where its player meant it to begin: beat by beat to the
 * simplest division that explains its notes. Ends are moved along; their own
 * places are found later, when it is known which note comes next.
 */
function snap(notes: Note[], bars: readonly Bar[], slack: number): Grid {
  const was = new Map(notes.map((note) => [note, { start: note.start, end: note.end }]));
  const move = (note: Note, start: number) => {
    note.end += start - note.start;
    note.start = start;
  };
  // Fingers do not come down at the same moment: what begins nearly together is taken together.
  const together = slack > 0 ? 2 * slack : QUARTER * 0.06;
  const chords: Note[][] = [];
  const exact = new Map<number, { beat: Beat; at: number[] }>();
  for (const note of notes.sort((a, b) => a.start - b.start)) {
    const place = slack > 0 ? exactPlace(note.start, slack) : null;
    if (place !== null) {
      move(note, place);
      const beat = beatAt(bars, place);
      const known = exact.get(beat.from) ?? { beat, at: [] };
      known.at.push((place - beat.from) / beat.ticks);
      exact.set(beat.from, known);
      continue;
    }
    const chord = chords.at(-1);
    if (chord && note.start - chord.at(-1)!.start <= together) chord.push(note);
    else chords.push([note]);
  }
  const beats = new Map<number, { beat: Beat; chords: { at: number; notes: Note[] }[] }>();
  for (const chord of chords) {
    const at = chord.reduce((sum, n) => sum + n.start, 0) / chord.length;
    const beat = beatAt(bars, at);
    const known = beats.get(beat.from) ?? { beat, chords: [] };
    known.chords.push({ at: (at - beat.from) / beat.ticks, notes: chord });
    beats.set(beat.from, known);
  }
  const divisions = new Map<number, number>();
  for (const [from, { beat, at }] of exact) {
    const fits = (parts: number) => at.every((x) => Math.abs(offBy(x, parts)) * beat.ticks <= HAIR);
    divisions.set(from, SIMPLEST.find(fits) ?? 24);
  }
  for (const { beat, chords: inside } of beats.values()) {
    const parts = divisionFor(
      inside.map(({ at }) => at),
      beat.isThree,
    );
    divisions.set(beat.from, parts);
    for (const { at, notes: chord } of inside)
      for (const note of chord)
        move(note, Math.round(beat.from + (Math.round(at * parts) / parts) * beat.ticks));
  }
  // Notation programs let go of a key a tick before the next one.
  const late = 2 * slack;
  if (slack > 0) asLittle(notes, was, late);
  const isExact = slack > 0 && notes.filter((n) => isOn(n.end, late)).length >= notes.length * 0.9;
  const endAt = (end: number, length: number) => {
    const place = isExact ? exactPlace(end, late) : null;
    if (place !== null) return place;
    const beat = beatAt(bars, end - 2 * HAIR);
    const at = (end - beat.from) / beat.ticks;
    const parts = divisions.get(beat.from) ?? 1;
    // Rather on a beat than beside it, never in between where the beat falls into triplets, and
    // a long note does not end on a sixteenth.
    const isLong = length > QUARTER * 0.9;
    const [half, near] = beat.isThree ? [3, 0.09] : [2, 0.12];
    const usual = isLong ? half : 2 * half;
    const fine = parts % 3 === 0 && !beat.isThree ? parts : isLong ? half : Math.max(parts, usual);
    const best = Math.abs(offBy(at, 1)) < 0.2 ? 1 : Math.abs(offBy(at, half)) < near ? half : fine;
    return Math.round(beat.from + (Math.round(at * best) / best) * beat.ticks);
  };
  const beatEnd = (at: number) => {
    const { from, ticks } = beatAt(bars, at);
    return from + ticks;
  };
  return { endAt, isExact, inBar: (at) => at - barAt(bars, at).start, beatEnd };
}

/**
 * What is played one after the other is no chord, even where the page has only one place for all of
 * it, as in a shake that somebody typed out: the ones that are over by then are printed small.
 */
function asLittle(
  notes: Note[],
  was: ReadonlyMap<Note, { start: number; end: number }>,
  late: number,
): void {
  const byPlace = new Map<number, Note[]>();
  for (const note of notes) byPlace.set(note.start, [...(byPlace.get(note.start) ?? []), note]);
  const gone = new Set<Note>();
  for (const some of byPlace.values()) {
    if (some.length === 1) continue;
    const last = Math.max(...some.map((note) => was.get(note)!.start));
    const early = some.filter((note) => {
      const { start, end } = was.get(note)!;
      return start < last - late && end <= last + late;
    });
    if (early.length === 0) continue;
    for (const note of early) gone.add(note);
    const main = some.filter((note) => !gone.has(note)).reduce((a, b) => (b.midi > a.midi ? b : a));
    main.grace = [
      ...early
        .sort((a, b) => was.get(a)!.start - was.get(b)!.start)
        .flatMap(({ grace = [], midi }) => [...grace, midi]),
      ...(main.grace ?? []),
    ];
  }
  if (gone.size > 0) notes.splice(0, notes.length, ...notes.filter((note) => !gone.has(note)));
}

/** The division of a beat that explains best where the notes in it begin, down to sixty-fourths where `isFine`. */
function divisionFor(places: readonly number[], isThree: boolean, isFine = false): number {
  let best = 1;
  let least = Infinity;
  for (const [parts, price] of isThree ? THIRDS : isFine ? [...HALVES, FINEST] : HALVES) {
    const cost = places.reduce((sum, at) => sum + (offBy(at, parts) / STRAY) ** 2 / 2, price);
    if (cost < least) [best, least] = [parts, cost];
  }
  return best;
}

// ---- lines ----------------------------------------------------------------------------

/** Whether a part is played with bows, by its sound: one of the strings, or all of them together. */
const isBowed = ({ program = -1 }: Player): boolean =>
  (program >= 40 && program <= 45) || (program >= 48 && program <= 51);

/**
 * The voices of one instrument: a single line, or the top line and what goes with it, or two hands. Strings that play
 * among others have a line for each part, however wide it is, and though some of them play higher than the rest.
 */
function linesOf(player: Player, grid: Grid, isAmongStrings = false): Line[] {
  const { notes } = player;
  const isGuitar = isGuitars(player);
  const clefFor = (some: readonly Note[]): SheetClef => {
    const sorted = some.map((n) => n.midi).sort((a, b) => a - b);
    const middle = sorted[sorted.length >> 1]!;
    return isGuitar ? 'treble-8' : middle < 57 ? 'bass' : 'treble';
  };
  /** Up to two voices on one staff. The one that counts is the highest, in the left hand the lowest. */
  const onStaff = (some: readonly Note[], staff: number, isLeft = false): Line[] => {
    const clef = clefFor(some);
    const { first, rest } = isOneLine(some)
      ? { first: some, rest: [] }
      : outerLine(some, isLeft, grid.isExact);
    const lines = (isGuitar ? stringsOf(some, grid.isExact) : [first, rest]).filter(
      (line) => line.length > 0,
    );
    return lines.map((line, i) => {
      const others = othersOf(lines.filter((other) => other !== line).flat());
      const groups = closed(together(line), grid, others, isGuitar, player.said !== undefined);
      return { groups, staff, clef, isSecond: i > 0, others };
    });
  };
  const share = (some: (n: Note) => boolean) => notes.filter(some).length / notes.length;
  if (notes.some((n) => n.isTune)) {
    const { tune, right, left } = aroundTune(notes);
    const upper = { staff: 0, clef: clefFor([...tune, ...right]) };
    const line = (some: readonly Note[], rest: readonly Note[]) => {
      const others = othersOf(rest);
      return { ...upper, groups: closed(together(some), grid, others), others };
    };
    return [
      { ...line(tune, right), isSecond: false },
      ...(right.length > 0 ? [{ ...line(right, tune), isSecond: true }] : []),
      ...(left.length > 0 ? onStaff(left, 1, true) : []),
    ];
  }
  if (player.hand) return onStaff(notes, 0, player.hand === 'left');
  const isWide = share((n) => n.midi < 55) > 0.15 && share((n) => n.midi > 64) > 0.15;
  if (isWide && !isGuitar && !isAmongStrings) {
    const { left, right } = isOneLine(notes) ? { left: [], right: [] } : twoHands(notes);
    if (left.length && right.length) return [...onStaff(right, 0), ...onStaff(left, 1, true)];
  }
  return onStaff(notes, 0);
}

/** Whether notes follow each other, one at a time or as whole chords. A little overlap is only a way of playing. */
function isOneLine(notes: readonly Note[]): boolean {
  const groups = together(notes);
  const many = groups.filter((g) => g.midis.length > 1).length;
  const over = groups.filter((group, i) => {
    const next = groups[i + 1];
    const slack = Math.max(QUARTER / 4, (group.end - group.start) * 0.35);
    return next && next.start < group.end - slack;
  }).length;
  return many + over <= groups.length * 0.05;
}

/** The notes that begin at the same place, as one. */
function together(notes: readonly Note[]): Group[] {
  const out: Group[] = [];
  for (const note of [...notes].sort((a, b) => a.start - b.start || a.midi - b.midi)) {
    let group = out.at(-1);
    if (!group || note.start - group.start > HAIR) {
      group = { start: note.start, end: note.end, midis: [] };
      out.push(group);
    }
    if (!group.midis.includes(note.midi)) group.midis.push(note.midi);
    group.end = Math.max(group.end, note.end);
    // (Where several notes of a chord have some, those of the highest are printed: a page has room for one row.)
    if (note.grace) group.grace = note.grace;
    if (note.signs) group.signs = eachOnce([...(group.signs ?? []), ...note.signs]);
    if (note.later) group.later = [...(group.later ?? []), ...note.later];
  }
  return out;
}

/** What the other voices of a staff do while one of them is written down. */
interface Others {
  /** Whether one of them strikes at a moment. */
  strikes(at: number): boolean;
  /** Whether one of them has a note that begins and ends together with this one. */
  goesAlong(group: Group): boolean;
}

function othersOf(notes: readonly Note[]): Others {
  const inOrder = [...notes].sort((a, b) => a.start - b.start);
  /** Those that begin at a moment. */
  const from = (at: number): Note[] => {
    let [low, high] = [0, inOrder.length];
    while (low < high) {
      const middle = (low + high) >> 1;
      if (inOrder[middle]!.start < at - HAIR) low = middle + 1;
      else high = middle;
    }
    const first = low;
    while (low < inOrder.length && inOrder[low]!.start <= at + HAIR) low += 1;
    return inOrder.slice(first, low);
  };
  return {
    strikes: (at) => from(at).length > 0,
    goesAlong: ({ start, end }) => from(start).some((note) => Math.abs(note.end - end) <= HAIR),
  };
}

/**
 * One after the other without overlap, each as long as it is meant to be. The others are the
 * other voices of the same staff.
 */
function closed(
  groups: readonly Group[],
  grid: Grid,
  others: Others,
  isPlucked = false,
  isTyped = false,
): Group[] {
  const steps = groups.map((g, i) => (groups[i + 1]?.start ?? Infinity) - g.start);
  // Players let go of a key a little early. How early is a habit, and it is taken off again.
  const held = groups
    .map((g, i) => (steps[i]! <= 2 * QUARTER ? Math.min(1, (g.end - g.start) / steps[i]!) : 1))
    .sort((a, b) => a - b);
  const usual = held[held.length >> 1] ?? 1;
  // Every note three quarters as long as it might be: that is a habit too, though it is exact.
  const isExact = isTyped || (grid.isExact && (usual < 0.55 || usual > 0.985));
  const habit = isExact ? 1 : Math.max(0.5, usual);
  const lasts = (g: Group | undefined) => (g ? g.end - g.start : 0);
  const isAlike = (a: number, b: number) => Math.abs(a - b) <= HAIR;
  /** Whether a note is one of a run of equal ones, with no gap before it or behind the next one. */
  const isInRun = (i: number) => {
    const [before, group, next] = [groups[i - 1], groups[i]!, groups[i + 1]];
    return (
      (isAlike(lasts(before), lasts(group)) && isAlike(before!.end, group.start)) ||
      (isAlike(lasts(next), lasts(group)) && isAlike(steps[i + 1] ?? 0, lasts(next)))
    );
  };
  return groups.map((group, i) => {
    const step = steps[i]!;
    const length = (group.end - group.start) / habit;
    const early = step - length;
    const isBreath = isExact
      ? early < BREATH - HAIR
      : early <= Math.max(BREATH, step * (step > QUARTER + HAIR ? 0.2 : 0.3)) ||
        step <= QUARTER / 2 + HAIR;
    if (step < Infinity && isBreath) return { ...group, end: group.start + step };
    // Where a run has a gap for one note, and another voice strikes there, that note is one of the
    // run: the thumb's in an arpeggio, which print has in both voices and a file has once. The note
    // before the gap is no short one then. Nor is one that begins and ends with a note of another
    // voice that goes on at once: the two are a chord, as in a shake with three notes.
    const over = group.start + length;
    const isGap = isAlike(step, 2 * length) || (isPlucked && step > 2 * length);
    const end = Math.min(
      Math.max(grid.endAt(over, length), group.start + QUARTER / (isExact ? 16 : 4)),
      group.start + step,
    );
    const isOneOfThem = isPlucked || isInRun(i) || others.goesAlong(group);
    if (isExact && isGap && others.strikes(over) && isOneOfThem)
      return { ...group, end, isHandedOn: true };
    // Held for exactly half its time: a short note, which has a dot above it in print. So has a
    // sixteenth on an eighth's place with silence after it. (Nobody writes a dot and a tie to the
    // next beat at once: such a note ends with its beat at the latest.)
    const half = QUARTER / 2;
    const room = grid.beatEnd(group.start) - group.start;
    const most = Math.min(half, room);
    const wanted = step <= most + HAIR ? step : most;
    // (The last of three quick strokes before the thumb's next one is no such note, for a sixteenth
    // never stands there. It has a rest behind it.)
    const isAmiss =
      step <= QUARTER / 4 + HAIR &&
      Math.abs(offBy(grid.inBar(group.start) / step, 1)) * step > HAIR;
    const isPlace =
      (wanted === step && !isAmiss) ||
      wanted === room ||
      Math.abs(offBy(group.start / half, 1)) * half <= HAIR;
    // (Shorter than a thirty-second and nothing behind it: no more than a dab.)
    const isDab = length < QUARTER / 8 - HAIR && step > QUARTER / 4;
    // (Whoever typed the piece has said himself where the dots are.)
    if (isExact && !isTyped && isPlace && (Math.abs(length - wanted / 2) <= HAIR || isDab))
      return { ...group, end: group.start + wanted, isShort: true };
    return { ...group, end };
  });
}

/** The highest notes, or the lowest, as long as no other sounds beyond them, and everything else. */
function outerLine(
  notes: readonly Note[],
  isLow: boolean,
  isExact: boolean,
): { first: Note[]; rest: Note[] } {
  const height = (n: Note) => (isLow ? -n.midi : n.midi);
  /** By so much two notes of one line may overlap: a player's hand is not exact. */
  const slack = isExact ? BREATH / 2 : QUARTER / 4;
  const first: Note[] = [];
  const rest: Note[] = [];
  for (const note of [...notes].sort((a, b) => a.start - b.start || height(b) - height(a))) {
    const outer = first.at(-1);
    const isInside =
      outer &&
      height(outer) >= height(note) &&
      (outer.start >= note.start - HAIR || outer.end > note.start + slack);
    (isInside ? rest : first).push(note);
  }
  return { first, rest };
}

/**
 * The voices of somebody who plucks: the highest line, the lowest one, and what lies between. A
 * string that goes on sounding while another is struck above it, or below it, is not in the line of
 * that one, or it would be cut off there. The thumb's notes under a tremolo are such.
 */
function stringsOf(notes: readonly Note[], isExact: boolean): Note[][] {
  /** By so much two notes of one line may overlap: a player's hand is not exact. */
  const slack = (n: Note) =>
    isExact ? BREATH / 2 : Math.max(QUARTER / 4, (n.end - n.start) * 0.35);
  /** Whether one voice can have them all, as chords one after the other, without cutting any off. */
  const isOneVoice = (some: readonly Note[]) => {
    const sorted = [...some].sort((a, b) => a.start - b.start);
    return sorted.every((note, i) => {
      const other = sorted.slice(i + 1).find((n) => n.start > note.start + HAIR);
      const isCut = other && other.start < note.end - slack(note);
      const next = sorted[i + 1];
      const isUneven =
        next &&
        next.start <= note.start + HAIR &&
        Math.abs(next.end - note.end) > Math.max(slack(next), slack(note));
      return !isCut && !isUneven;
    });
  };
  if (isOneVoice(notes)) return [[...notes]];
  /** The notes at one edge, and all that lie inside of it. */
  const edge = (some: readonly Note[], isLow: boolean) => {
    const height = (n: Note) => (isLow ? -n.midi : n.midi);
    const sorted = [...some].sort((a, b) => a.start - b.start || height(b) - height(a));
    const outer: Note[] = [];
    const inner: Note[] = [];
    sorted.forEach((note, i) => {
      const last = outer.at(-1);
      const isInside =
        last &&
        height(last) >= height(note) &&
        (last.start >= note.start - HAIR || last.end > note.start + slack(last));
      let isCovered = false;
      for (let k = i + 1; k < sorted.length && !isCovered; k += 1) {
        const later = sorted[k]!;
        if (later.start >= note.end - slack(note)) break;
        isCovered = later.start > note.start + HAIR && height(later) > height(note);
      }
      (isInside || isCovered ? inner : outer).push(note);
    });
    return { outer, inner };
  };
  const top = edge(notes, false);
  if (isOneVoice(top.inner)) return [top.outer, top.inner];
  const low = edge(top.inner, true);
  return [top.outer, low.outer, low.inner];
}

/**
 * Where a second voice of a staff does the same as another one for a whole
 * bar, its notes go into the chords of that one. Not on the tune's own staff.
 */
function asChords(lines: readonly Line[], bars: readonly Bar[], tune: Line): Line[] {
  return [...new Set(lines.map(({ staff }) => staff))].flatMap((staff) => {
    const [first, ...others] = lines.filter((line) => line.staff === staff);
    const [low, between] = others;
    const isAmong = others.includes(tune);
    const seconds = low && between && !isAmong ? joined(low, between, bars) : others;
    if (first === tune || isAmong) return [first!, ...seconds];
    return seconds.reduce(
      ([line, ...rest], second) => {
        const [whole, left] = joined(line!, second, bars);
        return [whole!, ...rest, ...(left ? [left] : [])];
      },
      [first!],
    );
  });
}

/**
 * One voice with what another one does along with it, and what is left of the other. Little notes
 * stand in one row and never in a chord, so where both voices have some each keeps its own, and
 * where something is too short to be written, for it will be printed small.
 */
function joined(line: Line, second: Line, bars: readonly Bar[]): Line[] {
  const first = new Map(line.groups.map((g) => [g.start, g]));
  const more = new Map<number, Group>();
  const left: Group[] = [];
  let g = 0;
  for (const { start, length } of bars) {
    const end = start + length;
    const here: Group[] = [];
    for (; g < second.groups.length && second.groups[g]!.start < end - HAIR; g += 1)
      here.push(second.groups[g]!);
    const before = left.at(-1);
    const goes =
      !(before && before.end > start + HAIR) &&
      here.every((group) => {
        const partner = first.get(group.start);
        return (
          partner &&
          Math.abs(partner.end - group.end) <= HAIR &&
          group.end <= end + HAIR &&
          group.end - group.start >= QUARTER / 16 - HAIR &&
          !(partner.grace && group.grace) &&
          // (A trill below another note is not the upper one's.)
          !(isShaken(group.signs) && !isShaken(partner.signs))
        );
      });
    for (const group of here)
      if (goes) more.set(group.start, group);
      else left.push(group);
  }
  const groups = line.groups.map((group) => {
    const its = more.get(group.start);
    if (!its) return group;
    const grace = group.grace ?? its.grace;
    const signs = [...new Set([...(group.signs ?? []), ...(its.signs ?? [])])];
    const later = [...(group.later ?? []), ...(its.later ?? [])];
    return {
      ...group,
      midis: [...new Set([...group.midis, ...its.midis])],
      ...(grace ? { grace } : {}),
      ...(signs.length > 0 ? { signs } : {}),
      ...(later.length > 0 ? { later } : {}),
    };
  });
  return [{ ...line, groups }, ...(left.length ? [{ ...second, groups: left }] : [])];
}

/** The widest a hand reaches without effort: an octave. */
const REACH = 12;

/**
 * Which hand plays what, where the file has both in one. For every moment a
 * border between them is chosen so that neither hand has to reach too far,
 * and so that the border moves as little as possible.
 */
function twoHands(notes: readonly Note[]): { left: Note[]; right: Note[] } {
  const groups = together(notes);
  const borders = Array.from({ length: 25 }, (_, i) => 48 + i);
  const strain = ({ midis }: Group, border: number) => {
    const split = midis.filter((m) => m < border).length;
    const left = split ? midis[split - 1]! - midis[0]! : 0;
    const right = split < midis.length ? midis.at(-1)! - midis[split]! : 0;
    return Math.max(0, left - REACH) + Math.max(0, right - REACH) + Math.abs(border - 60) * 0.03;
  };
  const price = (from: number, to: number) => Math.abs(borders[from]! - borders[to]!) * 0.12;
  let costs = borders.map(() => 0);
  const came = groups.map((group) => {
    const from = borders.map((_, to) => {
      let best = 0;
      for (let k = 1; k < borders.length; k += 1)
        if (costs[k]! + price(k, to) < costs[best]! + price(best, to)) best = k;
      return best;
    });
    costs = from.map((k, to) => costs[k]! + price(k, to) + strain(group, borders[to]!));
    return from;
  });
  let here = costs.indexOf(Math.min(...costs));
  const chosen = new Map<number, number>();
  for (let i = groups.length - 1; i >= 0; i -= 1) {
    chosen.set(groups[i]!.start, borders[here]!);
    here = came[i]![here]!;
  }
  const isLeft = (n: Note) => n.midi < (chosen.get(n.start) ?? 60);
  return { left: notes.filter(isLeft), right: notes.filter((n) => !isLeft(n)) };
}

/**
 * The same, where it is known which notes are the tune: the right hand has it,
 * with whatever lies above it, and the left hand all the rest, as far as it reaches.
 */
function aroundTune(notes: readonly Note[]): Record<'tune' | 'right' | 'left', Note[]> {
  const [tune, rest] = [notes.filter((n) => n.isTune), notes.filter((n) => !n.isTune)];
  const lowest = new Map(together(rest).map(({ start, midis }) => [start, midis[0]!]));
  let t = 0;
  const isRight = (note: Note) => {
    while (t < tune.length - 1 && tune[t + 1]!.start <= note.start + HAIR) t += 1;
    return note.midi > tune[t]!.midi || note.midi - (lowest.get(note.start) ?? note.midi) > REACH;
  };
  const right = new Set(rest.filter(isRight));
  return { tune, right: [...right], left: rest.filter((n) => !right.has(n)) };
}

// ---- names, and paper ------------------------------------------------------------------

/**
 * The key of every bar. It is the one in which the fewest notes need a sign of
 * their own, whose typical use of the twelve notes the piece comes closest to,
 * and which the last bass note is the home of. In 784 songs with known keys
 * this finds nine signatures out of ten. What the file says counts for more,
 * except that many files say C major only because nobody has set the key.
 */
function keysOf(
  file: MidiFile,
  scale: number,
  players: readonly Player[],
  bars: readonly Bar[],
  remarks: string[],
): SheetKey[] {
  const notes = players.flatMap((p) => p.notes);
  const weightsOf = (some: readonly Note[]) =>
    noteWeights(some.map((n) => ({ midi: n.midi, length: n.end - n.start })));
  const weights = weightsOf(notes);
  const all = weights.reduce((a, b) => a + b, 0);
  const fits = rankKeys(weights);
  /** How much of the piece is written without a sign in front of a note. */
  const plain = (signature: number, some = weights) =>
    some.reduce((sum, w, pc) => {
      const place = (((pc * 7 + 1 - signature) % 12) + 12) % 12;
      return sum + (place < 7 ? w : 0);
    }, 0) / all;
  const lowest = (some: readonly Note[]) => Math.min(...some.map((n) => n.midi)) % 12;
  const opening = Math.min(...notes.map((n) => n.start));
  const ending = Math.max(...notes.map((n) => n.end));
  const first = lowest(notes.filter((n) => n.start <= opening + HAIR));
  const last = lowest(notes.filter((n) => n.end >= ending - BREATH));
  const score = (signature: number, mode: Mode) => {
    const home = (((fifthsOf(keyWith(signature, mode).tonic) * 7) % 12) + 12) % 12;
    const { fit } = fits.find((k) => k.pc === home && k.mode === mode)!;
    return fit + 8 * plain(signature) + (home === last ? 0.6 : 0) + (home === first ? 0.1 : 0);
  };
  const modeFor = (signature: number): Mode =>
    score(signature, 'minor') > score(signature, 'major') ? 'minor' : 'major';
  const best = (signature: number) => score(signature, modeFor(signature));
  const found = Array.from({ length: 12 }, (_, i) => i - 5).reduce((a, b) =>
    best(b) > best(a) ? b : a,
  );
  const [said] = file.keys;
  const isUnset = file.keys.every(({ fifths, isMinor }) => fifths === 0 && !isMinor);
  /** The same for the keys that the file has, each of them where it stands. */
  const asSaid = file.keys.reduce((sum, { fifths }, k) => {
    const from = k === 0 ? -Infinity : file.keys[k]!.at * scale - HAIR;
    const to = (file.keys[k + 1]?.at ?? Infinity) * scale - HAIR;
    const here = notes.filter((n) => n.start >= from && n.start < to);
    return sum + plain(fifths, weightsOf(here));
  }, 0);
  if (!said || plain(found) - asSaid > (isUnset ? 0.02 : 0.15)) {
    remarks.push(
      said
        ? 'The key in the file does not fit its notes, so Reprise chose another.'
        : 'The file does not say its key. Reprise found one from the notes.',
    );
    const key = keyWith(found, modeFor(found));
    return bars.map(() => key);
  }
  const changes = file.keys.map((k) => ({
    at: k.at * scale,
    key: keyWith(k.fifths, k.isMinor ? 'minor' : modeFor(k.fifths)),
  }));
  let { key } = changes[0]!;
  return bars.map((bar) => {
    while (changes.length && changes[0]!.at < bar.start + bar.length / 2) {
      const next = changes.shift()!.key;
      if (!sameKey(next, key)) key = next;
    }
    return key;
  });
}

/** What every note is called on the page: as its typist calls it, where that is known. */
function namesOf(
  lines: readonly (readonly Line[])[],
  bars: readonly Bar[],
  keys: readonly SheetKey[],
  calls: readonly Calls[],
): Map<Group, SpelledNote[]> {
  const all: { group: Group; notes: Nameless[]; up: number; call: Calls }[] = [];
  const each = lines.flatMap((some, i) => some.map((line) => ({ ...line, call: calls[i]! })));
  for (const { groups, clef, call } of each) {
    let after: Nameless[] = [];
    for (const group of [...groups].reverse()) {
      const key = keys[bars.indexOf(barAt(bars, group.start))]!;
      const notes = [...group.midis]
        .sort((a, b) => a - b)
        .map((midi): Nameless => {
          const [next] = [...after].sort(
            (a, b) => Math.abs(a.midi - midi) - Math.abs(b.midi - midi),
          );
          return { midi, start: group.start, end: group.end, key, ...(next ? { next } : {}) };
        });
      all.push({ group, notes, up: clef === 'treble-8' ? 12 : 0, call });
      after = notes;
    }
  }
  const names = namesFor(all.flatMap(({ notes }) => notes));
  // A part for a clarinet that somebody has typed as one in A sharp, and not in B flat, has all its
  // names wrong by the same: twelve fifths. They are moved back to where the others are.
  const off = new Map<Calls, number>();
  for (const call of new Set(calls)) {
    const far = all
      .filter((one) => one.call === call)
      .flatMap(({ notes }) =>
        notes.flatMap((n) => {
          const own = call(Math.round(n.midi), n.start);
          return own ? [fifthsOf(own) - fifthsOf(names.get(n)!)] : [];
        }),
      )
      .sort((a, b) => a - b);
    off.set(call, Math.round((far[far.length >> 1] ?? 0) / 12) * 12);
  }
  return new Map(
    all.map(({ group, notes, up, call }) => [
      group,
      notes.map((n) => {
        const own = call(Math.round(n.midi), n.start);
        const name = own && nameAtFifth(fifthsOf(own) - off.get(call)!);
        return placed(Math.round(n.midi) + up, name ?? names.get(n)!);
      }),
    ]),
  );
}

/** One line, bar by bar. */
function onPaper(
  line: Line,
  bars: readonly Bar[],
  keys: readonly SheetKey[],
  names: ReadonlyMap<Group, SpelledNote[]>,
  words: Player['words'],
  said: Said,
  hands: ReadonlyMap<string, AtHand>,
  call: Calls,
  /** Where a rest with a sign above it begins and ends: it stands by itself. */
  alone: readonly number[],
): SheetEvent[][] {
  const { groups } = line;
  const up = line.clef === 'treble-8' ? 12 : 0;
  const sung = wordsFor(groups, words);
  let g = 0;
  return bars.map((bar, b) => {
    const end = bar.start + bar.length;
    const key = keys[b]!;
    const stretches: Stretch[] = [];
    const extras = new Map<number, Partial<SheetEvent>>();
    /** What each stretch is of. */
    const made = new Map<Stretch, Group>();
    let at = bar.start;
    const gapOf = (group: Group | undefined) => (group?.isHandedOn ? group.end - group.start : 0);
    /** How long the gaps are that a run has here because another voice strikes in them. */
    let gap = gapOf(groups[g - 1]);
    const silent = (to: number) => {
      if (to <= at + HAIR) return;
      for (const next of [...alone.filter((cut) => cut > at + HAIR && cut < to - HAIR), to]) {
        if (next > at + HAIR)
          stretches.push({ start: at - bar.start, ticks: next - at, pitches: [] });
        at = next;
      }
    };
    for (; g < groups.length && groups[g]!.start < end - HAIR; g += 1) {
      const group = groups[g]!;
      const from = Math.max(group.start, bar.start);
      const to = Math.min(group.end, end);
      if (to <= from + HAIR) continue;
      gap = Math.max(gap, gapOf(group));
      silent(from);
      const isHeld = group.end > end + HAIR;
      const isNew = group.start >= bar.start - HAIR;
      const pitches = names.get(group)!.map((name) => {
        const atHand = isNew && hands.get(`${group.start} ${spelledToMidi(name) - up}`);
        return atHand ? { ...name, atHand } : name;
      });
      stretches.push({
        start: from - bar.start,
        ticks: to - from,
        pitches,
        ...(isHeld ? { held: true } : {}),
      });
      made.set(stretches.at(-1)!, group);
      if (isNew) {
        const signs = `${group.isShort ? '.' : ''}${takenAt(said, group.start)}`;
        extras.set(stretches.length - 1, {
          ...sung.get(g),
          ...(group.grace
            ? {
                grace: spellLine(
                  group.grace.map((m) => m + up),
                  key,
                ).map((name, n) => {
                  const own = call(group.grace![n]!, group.start);
                  return own ? placed(group.grace![n]! + up, own) : name;
                }),
              }
            : {}),
          ...(signs ? { signs } : {}),
        });
      }
      at = to;
      if (isHeld) break;
    }
    silent(end);
    const events = written(stretches, bar);
    let place = 0;
    let before = 0;
    return events.map((event): SheetEvent => {
      const s = stretches.findIndex(
        (stretch) => stretch.ticks > HAIR && Math.abs(stretch.start - place) <= HAIR,
      );
      const ticks = eventTicks(event);
      const isFilled = ticks <= gap + HAIR && line.others.strikes(bar.start + place);
      const from = bar.start + place;
      const its = stretches.find(
        ({ start, ticks: long }) => start <= place + HAIR && start + long > place + HAIR,
      );
      place += ticks;
      if (event.pitches.length === 0)
        return line.isSecond || isFilled ? { ...event, unseen: true } : event;
      // What has no time of its own on the page is printed small before what comes next.
      const small = stretches
        .slice(before, Math.max(before, s))
        .flatMap(({ ticks, pitches }, i) => {
          const highest = pitches.at(-1);
          const own = extras.get(before + i)?.grace ?? [];
          return ticks <= HAIR && highest ? [...own, highest] : [];
        });
      before = Math.max(before, s + 1);
      const more = extras.get(s);
      const grace = [...small, ...(more?.grace ?? [])];
      const typed = signsAt(its && made.get(its), from, from + ticks, event);
      const signs = `${typed.signs ?? ''}${more?.signs ?? ''}`;
      return {
        ...event,
        ...more,
        ...typed,
        ...(signs ? { signs } : {}),
        ...(grace.length > 0 ? { grace } : {}),
      };
    });
  });
}

/** What its typist put at a note, for one of the shapes in which it is written: from one moment to another. */
function signsAt(
  group: Group | undefined,
  from: number,
  to: number,
  event: SheetEvent,
): Pick<SheetEvent, 'signs' | 'over'> {
  if (!group) return {};
  const signs = signText(
    [
      ...(from <= group.start + HAIR ? (group.signs ?? []) : []),
      ...(group.later ?? [])
        .filter(({ at }) => at >= from - HAIR && at < to - HAIR)
        .map(({ sign }) => sign),
    ],
    event,
  );
  return {
    ...(signs ? { signs } : {}),
    ...(group.signs?.includes('on') ? { over: true } : {}),
  };
}

/** Takes the signs that stand at a place out of those that are left, as they are written in the text of a song. */
function takenAt(said: Said, at: number): string {
  for (const [place, names] of said) {
    if (place > at + HAIR) break;
    if (Math.abs(place - at) > HAIR) continue;
    said.delete(place);
    return names.map((name) => `!${name}!`).join('');
  }
  return '';
}

/**
 * A bar of one voice as shapes. Where its places cannot all be written, such
 * as a third and a fifth of the same beat, each beat gets the one division
 * that comes nearest. The stretches are moved to where they are written.
 */
function written(stretches: Stretch[], bar: Bar): SheetEvent[] {
  const tried = (some: readonly Stretch[], length?: number) =>
    length === undefined
      ? layOut(some, bar.length, bar.meter, bar.place)
      : layOut(some, length, bar.meter);
  const isFull = (events: readonly SheetEvent[], length = bar.length) =>
    Math.abs(events.reduce((sum, event) => sum + eventTicks(event), 0) - length) <= HAIR;
  const meant = stretches.map(({ start, ticks }) => ({ start, end: start + ticks }));
  /** Of two that come to the same place the later one has it, but no rest takes it from a note. What comes to the end of the bar stays inside. */
  const moved = (place: (start: number) => number) => {
    const kept: Stretch[] = [];
    stretches.forEach((stretch, i) => {
      const last = kept.at(-1);
      const start = Math.max(0, Math.round(place(meant[i]!.start)));
      stretch.start = start < bar.length - HAIR ? start : (last?.start ?? 0);
      stretch.ticks = 0;
      if (last && stretch.start - last.start <= HAIR) {
        if (stretch.pitches.length === 0 && last.pitches.length > 0) return;
        kept.pop();
      }
      kept.push(stretch);
    });
    kept.forEach((stretch, i) => {
      stretch.ticks = (kept[i + 1]?.start ?? bar.length) - stretch.start;
    });
    return tried(kept.filter((s) => s.ticks > HAIR));
  };
  const asMeant = tried(stretches);
  if (isFull(asMeant)) return asMeant;
  const alone = [{ ...bar, start: 0 }];
  /** Where things begin in each beat that cannot be written as it is meant. */
  const inBeats = new Map<number, number[]>();
  for (const { start } of meant) {
    const { from, ticks } = beatAt(alone, start);
    if (inBeats.has(from)) continue;
    const inside = stretches.flatMap((stretch) => {
      const begins = Math.max(from, stretch.start);
      const ends = Math.min(from + ticks, stretch.start + stretch.ticks);
      return ends > begins + HAIR
        ? [{ ...stretch, start: begins - from, ticks: ends - begins }]
        : [];
    });
    const isFine = isFull(tried(inside, ticks), ticks);
    const places = meant.filter(
      (one) => one.start >= from - HAIR && one.start < from + ticks - HAIR,
    );
    inBeats.set(from, isFine ? [] : places.map((one) => (one.start - from) / ticks));
  }
  const byBeats = moved((start) => {
    const { from, ticks, isThree } = beatAt(alone, start);
    const places = inBeats.get(from) ?? [];
    if (places.length === 0) return start;
    const parts = divisionFor(places, isThree, true);
    return from + (Math.round(((start - from) / ticks) * parts) / parts) * ticks;
  });
  // In a bar of an odd length even that may not come out: then thirty-seconds, counted from its end.
  return isFull(byBeats)
    ? byBeats
    : moved((start) => bar.length - Math.round((bar.length - start) / BREATH) * BREATH);
}

/** Which word is sung on which note. */
function wordsFor(
  groups: readonly Group[],
  words: Player['words'],
): Map<number, { word: string; joined?: boolean }> {
  const out = new Map<number, { word: string; joined?: boolean }>();
  // In files for singing along a new word begins with a space, a new line with a stroke. (A space
  // here and there says nothing: somebody has typed it by chance. Nor does one that is all there is:
  // so notes are marked on which the last syllable goes on.)
  const isNew = (text: string | undefined) => text === undefined || /^[\s/\\]/.test(text);
  const isOver = (text: string) => /\s$/.test(text);
  const real = words.filter((w) => w.text.trim());
  const hasSpaces = real.filter((w) => isNew(w.text) || isOver(w.text)).length * 4 >= real.length;
  const starts = groups.map((g) => g.start);
  words.forEach(({ at, text }, i) => {
    const whole = syllable(text.replace(/[\\/]/g, ' '));
    const word = whole.replace(/[-_]+$/, '').trim();
    if (!word) return;
    const after = firstFrom(starts, at);
    const g = [after - 1, after, after + 1]
      .filter((k) => groups[k])
      .sort((a, b) => Math.abs(starts[a]! - at) - Math.abs(starts[b]! - at))[0];
    if (g === undefined || Math.abs(starts[g]! - at) > QUARTER / 2) return;
    const joined =
      whole.endsWith('-') || (hasSpaces && !isOver(text) && !isNew(words[i + 1]?.text));
    const before = out.get(g);
    out.set(g, { word: before ? `${before.word} ${word}` : word, ...(joined ? { joined } : {}) });
  });
  return out;
}
