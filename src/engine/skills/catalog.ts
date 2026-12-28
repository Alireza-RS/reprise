// The skill catalogue: every skill the app can practise, by id.
//
// Ids are namespaced by area ("reading.treble.64", "song.five-finger-walk.notes.1-2",
// "guitar.chord.Em") so that a new phase adds a table here and a drill, not a
// new app. Skills of a song are derived from the song itself, so a song the
// learner imports gets its own skills without any code knowing about it.

import { LESSONS, lessonById } from '../../content/lessons';
import { nextPart, type LessonPart } from '../../content/lessons/parts';
import { HANDS_SETS } from '../../content/hands';
import { RHYTHM_SETS } from '../../content/rhythms';
import { ALL_SIGNS, isWaySign, signsAt, waySignsIn } from '../../content/signs';
import { throughByLuck } from '../ear/round';
import { handsPassage } from '../hands/meet';
import { handsNeeds } from '../hands/needs';
import { noteName, spelledToMidi } from '../music/notes';
import { allOfIt, chunkLabel, chunkPrerequisites, type Chunk } from '../score/chunks';
import { tempoOf, type ScoreNote } from '../score/score';
import type { Song } from '../songs/library';
import { LINES_SKILL } from '../works/which';
import type { BktParams } from './bkt';
import { noteSkillId, readNoteSkill } from './noteskill';
import type { Area, InputNeed, SkillDef } from './types';

interface FixedSkill {
  id: string;
  title: string;
  asks?: string;
  short: string;
  drill: string;
  params?: Record<string, unknown>;
  prereqs?: string[];
  why: string;
  options?: number;
  seconds: number;
  needs: InputNeed;
}

/** The exercises for the voice, beside the singing of songs. */
export const VOICE_SKILLS: readonly FixedSkill[] = [
  {
    id: 'voice.match',
    title: 'Match a note and hold it',
    short: 'Match',
    drill: 'sing-note',
    why: 'voice',
    seconds: 15,
    needs: 'mic',
  },
  {
    id: 'voice.steady',
    title: 'Hold one note steady on a single breath',
    short: 'Breath',
    drill: 'voice-steady',
    prereqs: ['voice.match'],
    why: 'steady',
    seconds: 20,
    needs: 'mic',
  },
  {
    id: 'voice.slide',
    title: 'Slide up to a note and land on it',
    short: 'Slide',
    drill: 'voice-slide',
    prereqs: ['voice.match'],
    why: 'cents',
    seconds: 15,
    needs: 'mic',
  },
  {
    id: 'voice.legato',
    title: 'Join three notes without a gap',
    short: 'Legato',
    drill: 'voice-legato',
    prereqs: ['voice.match'],
    why: 'steady',
    seconds: 20,
    needs: 'mic',
  },
  {
    id: 'voice.onset',
    title: 'Start a note exactly on the beat',
    short: 'Timing',
    drill: 'voice-onset',
    prereqs: ['voice.match', 'rhythm.pulse'],
    why: 'sung-start',
    seconds: 25,
    needs: 'mic',
  },
  {
    id: 'voice.interval',
    title: 'Sing a note a set distance above another',
    short: 'Jump',
    drill: 'voice-interval',
    prereqs: ['voice.match', 'ear.step-jump'],
    why: 'interval',
    seconds: 15,
    needs: 'mic',
  },
  // One line of a song, in five ways that build on each other (engine/voice/phrasing).
  {
    id: 'voice.say',
    title: 'Say a line of a song in time',
    short: 'Say',
    drill: 'sing-line',
    params: { way: 'say' },
    prereqs: ['rhythm.pulse'],
    why: 'sung-start',
    seconds: 40,
    needs: 'mic',
  },
  {
    id: 'voice.breath',
    title: 'Sing a line on one breath',
    short: 'Line',
    drill: 'sing-line',
    params: { way: 'breath' },
    prereqs: ['voice.say', 'voice.steady'],
    why: 'one-breath',
    seconds: 45,
    needs: 'mic',
  },
  {
    id: 'voice.band',
    title: 'Sing a line while the band plays',
    short: 'Band',
    drill: 'sing-line',
    params: { way: 'band' },
    prereqs: ['voice.breath', 'voice.legato'],
    why: 'sung-start',
    seconds: 45,
    needs: 'mic',
  },
  {
    id: 'voice.alone',
    title: 'Keep the pace of a line by yourself',
    short: 'Alone',
    drill: 'sing-line',
    params: { way: 'alone' },
    prereqs: ['voice.band'],
    why: 'late',
    seconds: 45,
    needs: 'mic',
  },
  {
    id: 'voice.late',
    title: 'Sing early or late, and be back in time',
    short: 'Free',
    drill: 'sing-line',
    params: { way: 'late' },
    prereqs: ['voice.alone'],
    why: 'late',
    seconds: 50,
    needs: 'mic',
  },
];

/**
 * Giving back a phrase of avaz, or of any other solo that the learner has opened. It is no exercise like
 * those above: nothing leads to it, and no session asks for it before the learner has done it once.
 */
export const SOLO_SKILL = 'voice.answer';
const SOLO_SKILLS: readonly FixedSkill[] = [
  {
    id: SOLO_SKILL,
    title: 'Give back a phrase of avaz',
    short: 'Answer',
    drill: 'solo-answer',
    prereqs: ['voice.match'],
    why: 'between-keys',
    seconds: 60,
    needs: 'mic',
  },
];

/**
 * What the ear learns. The number of answers is that of one question; a round
 * has several of them (see engine/ear/round).
 */
export const EAR_SKILLS: readonly FixedSkill[] = [
  {
    id: 'ear.higher',
    title: 'Hear which of two notes is higher',
    short: 'Higher',
    drill: 'ear-choice',
    params: { game: 'higher' },
    why: 'sound',
    options: 2,
    seconds: 30,
    needs: 'none',
  },
  {
    id: 'ear.step-jump',
    title: 'Hear a step from a jump',
    short: 'Step',
    drill: 'ear-choice',
    params: { game: 'step-jump' },
    prereqs: ['ear.higher'],
    why: 'interval',
    options: 2,
    seconds: 30,
    needs: 'none',
  },
  {
    id: 'ear.interval.1',
    title: 'Name a second, third, fifth or octave by ear',
    short: '2 3 5 8',
    drill: 'ear-choice',
    params: { game: 'interval', set: [2, 4, 7, 12] },
    prereqs: ['ear.step-jump'],
    why: 'interval',
    options: 4,
    seconds: 35,
    needs: 'none',
  },
  {
    id: 'ear.interval.2',
    title: 'Name seconds to sixths and the octave by ear',
    short: '2 to 6',
    drill: 'ear-choice',
    params: { game: 'interval', set: [2, 3, 4, 5, 7, 9, 12] },
    prereqs: ['ear.interval.1'],
    why: 'interval',
    options: 7,
    seconds: 40,
    needs: 'none',
  },
  {
    id: 'ear.interval.3',
    title: 'Name any interval up to an octave by ear',
    short: 'All',
    drill: 'ear-choice',
    params: { game: 'interval', set: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] },
    prereqs: ['ear.interval.2'],
    why: 'interval',
    options: 12,
    seconds: 40,
    needs: 'none',
  },
  {
    id: 'ear.mode',
    title: 'Hear major from minor',
    short: 'Maj/min',
    drill: 'ear-choice',
    params: { game: 'mode' },
    why: 'mode',
    options: 2,
    seconds: 35,
    needs: 'none',
  },
  {
    id: 'ear.meter',
    title: 'Hear three in a bar from four in a bar',
    short: '3 or 4',
    drill: 'ear-choice',
    params: { game: 'meter' },
    why: 'meter',
    options: 2,
    seconds: 45,
    needs: 'none',
  },
  {
    id: 'ear.pace',
    title: 'Tell whether a beat is slower or faster than 100',
    short: '100?',
    drill: 'ear-choice',
    params: { game: 'pace' },
    prereqs: ['ear.tempo'],
    why: 'beat',
    options: 2,
    seconds: 45,
    needs: 'none',
  },
  {
    id: 'ear.swing',
    title: 'Hear swung notes from straight ones',
    short: 'Swing',
    drill: 'ear-choice',
    params: { game: 'swing' },
    prereqs: ['ear.tempo'],
    why: 'swing',
    options: 2,
    seconds: 45,
    needs: 'none',
  },
  {
    id: 'ear.bright',
    title: 'Hear which of two sounds is brighter',
    short: 'Bright',
    drill: 'ear-choice',
    params: { game: 'bright' },
    why: 'brightness',
    options: 2,
    seconds: 30,
    needs: 'none',
  },
  {
    id: 'ear.busy',
    title: 'Hear in which of two stretches more is going on',
    short: 'Busy',
    drill: 'ear-choice',
    params: { game: 'busy' },
    why: 'onset',
    options: 2,
    seconds: 45,
    needs: 'none',
  },
  {
    id: 'ear.tempo',
    title: 'Tap the tempo of what you hear',
    short: 'Tempo',
    drill: 'ear-tempo',
    why: 'beat',
    seconds: 45,
    needs: 'tap',
  },
  {
    id: 'ear.tonic',
    title: 'Find the resting note of a phrase',
    short: 'Home',
    drill: 'ear-tonic',
    prereqs: ['ear.higher'],
    why: 'key',
    seconds: 45,
    needs: 'note',
  },
  {
    // Asked on a real piece: which of three violins comes in, drops out or is missing.
    id: LINES_SKILL,
    title: 'Follow one line among several',
    short: 'Lines',
    drill: 'ear-lines',
    why: 'following',
    options: 3,
    seconds: 75,
    needs: 'none',
  },
];

/** A passage of a song, but only some of its bars. */
export function partOf(def: SkillDef, [fromBar, toBar]: readonly [number, number]): SkillDef {
  const short = chunkLabel({ fromBar, toBar });
  const title = def.title.replace(def.short, short);
  return { ...def, short, title, params: { ...def.params, fromBar, toBar } };
}

export const GUITAR_CHORDS = ['Em', 'Am', 'E', 'A', 'D', 'Dm', 'G', 'C'] as const;
export const GUITAR_CHANGES: readonly [string, string][] = [
  ['Em', 'Am'],
  ['E', 'A'],
  ['A', 'D'],
  ['Am', 'Dm'],
  ['D', 'G'],
  ['G', 'C'],
  ['C', 'Am'],
  ['Em', 'G'],
];
export const STRUM_PATTERNS: { id: string; title: string; slots: string }[] = [
  // One character per eighth note of a 4/4 bar: D down, U up, - a silent swing.
  { id: 'downs', title: 'Down on every beat', slots: 'D-D-D-D-' },
  { id: 'down-up', title: 'Down and up, even', slots: 'DUDUDUDU' },
  { id: 'd-du-d-du', title: 'Down, down-up, down, down-up', slots: 'D-DUD-DU' },
  { id: 'd-du-udu', title: 'Down, down-up, up-down-up', slots: 'D-DU-UDU' },
];
/** Natural notes in first position: sounding MIDI numbers from the open sixth string to the third fret of the first. */
export const GUITAR_FIRST_POSITION = [
  40, 41, 43, 45, 47, 48, 50, 52, 53, 55, 57, 59, 60, 62, 64, 65, 67,
] as const;

function guitarSkills(): FixedSkill[] {
  const out: FixedSkill[] = [
    {
      id: 'guitar.tune',
      title: 'Tune all six strings',
      short: 'Tune',
      drill: 'guitar-tune',
      why: 'tuning',
      seconds: 90,
      needs: 'mic',
    },
  ];
  for (const midi of GUITAR_FIRST_POSITION) {
    out.push({
      id: `guitar.note.${midi}`,
      title: `Find ${noteName(midi)} on the fretboard`,
      asks: 'Find a note on the fretboard',
      short: noteName(midi),
      drill: 'guitar-find',
      params: { midi },
      why: 'string',
      options: 17,
      seconds: 8,
      needs: 'note',
    });
  }
  for (const name of GUITAR_CHORDS) {
    out.push({
      id: `guitar.chord.${name}`,
      title: `Play the ${name} chord from memory`,
      short: name,
      drill: 'guitar-chord',
      params: { chord: name },
      prereqs: ['guitar.tune'],
      why: 'chord',
      seconds: 15,
      needs: 'mic',
    });
  }
  for (const [a, b] of GUITAR_CHANGES) {
    out.push({
      id: `guitar.change.${a}-${b}`,
      title: `Change between ${a} and ${b} for one minute`,
      short: `${a}/${b}`,
      drill: 'guitar-change',
      params: { from: a, to: b },
      prereqs: [`guitar.chord.${a}`, `guitar.chord.${b}`],
      why: 'chord',
      seconds: 75,
      needs: 'mic',
    });
  }
  for (const p of STRUM_PATTERNS) {
    out.push({
      id: `guitar.strum.${p.id}`,
      title: `Strum: ${p.title.toLowerCase()}`,
      short: p.slots,
      drill: 'guitar-strum',
      params: { slots: p.slots },
      prereqs: ['rhythm.pulse'],
      why: 'strum',
      seconds: 30,
      needs: 'mic',
    });
  }
  return out;
}

function fixedSkills(): SkillDef[] {
  const out: SkillDef[] = [];
  const add = (area: Area, list: readonly FixedSkill[]) => {
    for (const s of list) {
      out.push({
        id: s.id,
        area,
        title: s.title,
        ...(s.asks ? { asks: s.asks } : {}),
        short: s.short,
        drill: s.drill,
        params: s.params ?? {},
        prereqs: s.prereqs ?? [],
        why: s.why,
        options: s.options ?? 0,
        seconds: s.seconds,
        needs: s.needs,
      });
    }
  };
  add(
    'theory',
    LESSONS.map((l) => ({
      id: `theory.${l.id}`,
      title: l.title,
      short: l.short,
      drill: 'why',
      params: { lesson: l.id },
      prereqs: l.builds.map((b) => `theory.${b}`),
      why: l.id,
      options: l.questions[0]!.options.length,
      // One question. Reading the lesson itself is planned for separately, in parts.
      seconds: 20,
      needs: 'none' as const,
    })),
  );
  add(
    'signs',
    ALL_SIGNS.map((sign) => ({
      id: `signs.${sign.id}`,
      title: sign.name,
      asks: isWaySign(sign) ? 'Find the way through a page' : 'Read a sign',
      short: sign.book.split(',')[0]!,
      drill: isWaySign(sign) ? 'page-way' : 'read-sign',
      params: { sign: sign.id },
      prereqs: (sign.rests ?? []).map((id) => `signs.${id}`),
      why: sign.lesson,
      options: isWaySign(sign) ? 0 : 4,
      seconds: isWaySign(sign) ? 20 : 10,
      needs: 'none' as const,
    })),
  );
  add(
    'rhythm',
    RHYTHM_SETS.map((r) => ({
      id: `rhythm.${r.id}`,
      title: r.title,
      short: r.short,
      drill: 'tap-rhythm',
      params: { set: r.id },
      prereqs: r.builds,
      why: r.why,
      seconds: 25,
      needs: 'tap' as const,
    })),
  );
  add(
    'rhythm',
    HANDS_SETS.map(({ id, title, short, builds }) => ({
      id: `hands.${id}`,
      title: `Two hands: ${title.charAt(0).toLowerCase()}${title.slice(1)}`,
      short,
      drill: 'hands-tap',
      params: { set: id },
      prereqs: builds,
      why: 'two-hands',
      seconds: 30,
      needs: 'tap' as const,
    })),
  );
  add('voice', VOICE_SKILLS);
  add('voice', SOLO_SKILLS);
  add('ear', EAR_SKILLS);
  add('guitar', guitarSkills());
  return out;
}

/** One step of learning a song: the notes first met in a chunk, then the chunk itself. */
export interface SongStep {
  chunk: Chunk;
  /** Notes that appear for the first time in this chunk, in order of appearance. */
  newNotes: { read: string; find: string; midi: number }[];
  /** The signs that stand at its notes, and with the first passage those that lead through the page. */
  signs: string[];
  /** Wait mode: the right notes in order, no timing. */
  notes: string;
  /** In time with the metronome, stepped up to the song's tempo. */
  time: string;
  /** Sung, in a key that fits the voice. The way from one section into the next is nothing to sing by itself. */
  sing: string | null;
  /** Left-hand chords under the melody, where the song has chord symbols and the chunk is long enough. */
  chords: string | null;
  /** Both written hands together, for songs on two staves. */
  hands: string | null;
}

export interface SongPath {
  songId: string;
  steps: SongStep[];
  /** Those that together are all of it: the whole song, or the sections of a long one and the ways between them. */
  all: SongStep[];
  /** The whole song in time, without stopping: what all its parts are for. */
  through: string;
  /** The whole song cold, with the app waiting for each note: the month-later milestone. */
  whole: string;
}

/** The skill of finding a note of a song on the instrument it is written for. */
export function findingSkill(
  { instrument }: Pick<Song, 'instrument'>,
  { midi, clef, spelled }: Pick<ScoreNote, 'midi' | 'clef' | 'spelled'>,
): string {
  const key = Math.round(midi);
  return instrument === 'guitar'
    ? `guitar.note.${key}`
    : noteSkillId('keys', clef, key, spelled.letter);
}

/** Which rhythm skills a stretch of melody leans on, judged from its note lengths. */
export function rhythmNeeds(
  notes: readonly ScoreNote[],
  meterNum: number,
  beatTicks: number,
): string[] {
  const needs = new Set<string>(['rhythm.pulse']);
  for (const n of notes) {
    const beats = n.durTicks / beatTicks;
    if (beats >= 3) needs.add('rhythm.three-four');
    else if (beats >= 1) needs.add('rhythm.one-two');
    if (Math.abs(beats - 1.5) < 0.01) needs.add('rhythm.dotted');
    if (beats <= 0.5 + 0.01 && beats > 0.26) needs.add('rhythm.eighths');
    if (beats <= 0.26) needs.add('rhythm.sixteenths');
    if (n.tiedChars.length > 0) needs.add('rhythm.tie');
  }
  if (meterNum === 3) needs.add('rhythm.waltz');
  return [...needs];
}

/** From "this rests on those" to "on this rest those". */
function upsideDown(defs: readonly SkillDef[]): Map<string, string[]> {
  const out = new Map<string, string[]>();
  for (const { id, prereqs } of defs)
    for (const under of new Set(prereqs)) out.set(under, [...(out.get(under) ?? []), id]);
  return out;
}

export class Catalog {
  private readonly fixed = new Map<string, SkillDef>();
  private readonly songs = new Map<string, Song>();
  private readonly paths = new Map<string, SongPath>();
  private readonly cache = new Map<string, SkillDef | null>();

  private onFixed: Map<string, string[]> | null = null;
  private readonly onSongs = new Map<string, Map<string, string[]>>();

  constructor(songs: readonly Song[]) {
    for (const s of fixedSkills()) this.fixed.set(s.id, s);
    for (const song of songs) this.songs.set(song.id, song);
  }

  song(id: string): Song | null {
    return this.songs.get(id) ?? null;
  }

  allSongs(): Song[] {
    return [...this.songs.values()];
  }

  /** Skills that exist whatever songs are loaded. */
  fixedSkills(): SkillDef[] {
    return [...this.fixed.values()];
  }

  /** The ordered path through one song. */
  path(songId: string): SongPath | null {
    const cached = this.paths.get(songId);
    if (cached) return cached;
    const song = this.songs.get(songId);
    if (!song) return null;
    const byId = new Map(song.plan.chunks.map((c) => [c.id, c]));
    const seen = new Set<string>();
    const guitar = song.instrument === 'guitar';
    const twoStaves = song.score.voices.length > 1;
    const steps: SongStep[] = [];
    for (const chunkId of song.plan.order) {
      const chunk = byId.get(chunkId)!;
      const notes = song.score.melody.filter((n) => n.bar >= chunk.fromBar && n.bar <= chunk.toBar);
      const newNotes: SongStep['newNotes'] = [];
      for (const n of notes) {
        const find = findingSkill(song, n);
        if (seen.has(find)) continue;
        seen.add(find);
        // A guitar sounds an octave lower than its notes are written.
        const written = Math.round(spelledToMidi(n.spelled));
        const read = noteSkillId('reading', n.clef, written, n.spelled.letter);
        newNotes.push({ read, find, midi: Math.round(n.midi) });
      }
      const hasChords =
        !guitar &&
        !chunk.isSeam &&
        (chunk.level >= 1 || song.plan.tops.includes(chunkId)) &&
        song.score.chordSymbols.some((c) => c.bar >= chunk.fromBar && c.bar <= chunk.toBar);
      steps.push({
        chunk,
        newNotes,
        signs: [
          ...(steps.length === 0 ? waySignsIn(song.abc) : []),
          ...signsAt(notes.map((n) => song.abc.slice(n.startChar, n.endChar)).join('')),
        ].map((id) => `signs.${id}`),
        notes: `song.${songId}.notes.${chunkId}`,
        time: `song.${songId}.time.${chunkId}`,
        sing: chunk.isSeam ? null : `song.${songId}.sing.${chunkId}`,
        chords: hasChords ? `song.${songId}.chords.${chunkId}` : null,
        hands: twoStaves && !chunk.isSeam ? `song.${songId}.hands.${chunkId}` : null,
      });
    }
    const all = new Set(allOfIt(song.plan));
    const path: SongPath = {
      songId,
      steps,
      all: steps.filter((step) => all.has(step.chunk.id)),
      through: `song.${songId}.through`,
      whole: `song.${songId}.whole`,
    };
    this.paths.set(songId, path);
    return path;
  }

  get(id: string): SkillDef | null {
    const fixed = this.fixed.get(id);
    if (fixed) return fixed;
    if (this.cache.has(id)) return this.cache.get(id)!;
    const def = this.derive(id);
    this.cache.set(id, def);
    return def;
  }

  private derive(id: string): SkillDef | null {
    const single = readNoteSkill(id);
    if (single) {
      const { kind, clef, midi, note } = single;
      if (midi < 21 || midi > 108) return null;
      const name = noteName(note);
      const params = { clef, midi, note };
      if (kind === 'reading') {
        return {
          id,
          area: 'reading',
          title: `Read ${name} on the ${clef} staff`,
          asks: `Read a note on the ${clef} staff`,
          short: name,
          drill: 'name-note',
          params,
          prereqs: [],
          why: 'staff',
          options: 7,
          seconds: 6,
          needs: 'none',
        };
      }
      return {
        id,
        area: 'keys',
        title: `Find ${name} on the keys`,
        asks: 'Find a note on the keys',
        short: name,
        drill: 'find-note',
        params,
        prereqs: [noteSkillId('reading', clef, midi, note.letter)],
        why: 'keyboard',
        options: 12,
        seconds: 7,
        needs: 'note',
      };
    }
    const through = /^song\.([a-z0-9-]+)\.through$/.exec(id);
    if (through) {
      const song = this.songs.get(through[1]!);
      const path = song && this.path(song.id);
      if (!song || !path) return null;
      const { score } = song;
      const [fromBar, toBar] = [score.bars[0]!.number, score.bars.at(-1)!.number];
      const beats = (toBar - fromBar + 1) * score.meter.num;
      return {
        id,
        area: 'song',
        title: `Play ${song.title} from start to finish without stopping`,
        short: 'All',
        drill: 'play-through',
        params: { songId: song.id, fromBar, toBar },
        prereqs: path.all.map((step) => step.time),
        why: 'beat',
        options: 0,
        // At a tempo that is not yet the song's own.
        seconds: 15 + Math.round((beats * 60) / (tempoOf(score) * 0.8)),
        needs: 'note',
      };
    }
    const whole = /^song\.([a-z0-9-]+)\.whole$/.exec(id);
    if (whole) {
      const song = this.songs.get(whole[1]!);
      const path = song && this.path(song.id);
      if (!song || !path) return null;

      return {
        id,
        area: 'song',
        title: `Play ${song.title} from start to finish, cold`,
        short: 'Whole song',
        drill: 'whole-song',
        params: { songId: song.id },
        prereqs: path.all.map((step) => step.time),
        why: 'spacing',
        options: 0,
        seconds: 20 + Math.round(song.score.melody.length * 0.8),
        needs: 'note',
      };
    }
    const part = /^song\.([a-z0-9-]+)\.(notes|time|sing|chords|hands)\.(\d+-\d+)$/.exec(id);
    if (part) {
      const song = this.songs.get(part[1]!);
      const kind = part[2] as 'notes' | 'time' | 'sing' | 'chords' | 'hands';
      const path = song && this.path(song.id);
      const chunk = song?.plan.chunks.find((c) => c.id === part[3]);
      if (!song || !path || !chunk) return null;
      if (kind === 'hands' && song.score.voices.length < 2) return null;
      const label = chunkLabel(chunk);
      const notes = song.score.melody.filter((n) => n.bar >= chunk.fromBar && n.bar <= chunk.toBar);
      const params = {
        songId: song.id,
        chunkId: chunk.id,
        fromBar: chunk.fromBar,
        toBar: chunk.toBar,
      };
      const children = chunkPrerequisites(song.plan, chunk.id);
      const seconds = 8 + Math.round(notes.length * 1.4);
      const base = { id, area: 'song' as const, short: label, params, options: 0 };
      switch (kind) {
        case 'notes': {
          const finds = [...new Set(notes.map((n) => findingSkill(song, n)))];
          return {
            ...base,
            title: `Play ${label} of ${song.title}, note by note`,
            drill: 'wait-chunk',
            prereqs: [...children.map((c) => `song.${song.id}.notes.${c}`), ...finds],
            why: 'staff',
            seconds,
            needs: 'note',
          };
        }
        case 'time':
          return {
            ...base,
            title: `Play ${label} of ${song.title} in time`,
            drill: 'play-time',
            prereqs: [
              `song.${song.id}.notes.${chunk.id}`,
              ...children.map((c) => `song.${song.id}.time.${c}`),
              ...rhythmNeeds(notes, song.score.meter.num, song.score.beatTicks),
            ],
            why: 'beat',
            seconds: seconds + 10,
            needs: 'note',
          };
        case 'sing':
          return {
            ...base,
            title: `Sing ${label} of ${song.title}`,
            drill: 'sing-chunk',
            prereqs: ['voice.match', ...children.map((c) => `song.${song.id}.sing.${c}`)],
            why: 'transpose',
            seconds: seconds + 10,
            needs: 'mic',
          };
        case 'chords':
          return {
            ...base,
            title: `Add the left-hand chords to ${label} of ${song.title}`,
            drill: 'chords-chunk',
            prereqs: [`song.${song.id}.time.${chunk.id}`],
            why: 'chord',
            seconds: seconds + 15,
            needs: 'cable',
          };
        case 'hands':
          return {
            ...base,
            title: `Play both hands in ${label} of ${song.title}`,
            drill: 'hands-chunk',
            prereqs: [
              `song.${song.id}.notes.${chunk.id}`,
              ...children.map((c) => `song.${song.id}.hands.${c}`),
              ...handsNeeds(
                handsPassage(song.score, chunk.fromBar, chunk.toBar, 60).moments,
                song.score.meter.num,
              ),
            ],
            why: 'two-hands',
            seconds: seconds + 15,
            needs: 'several',
          };
      }
    }
    return null;
  }

  /** Slip, guess and learning rates for a skill, from how its drill can be answered. */
  bkt(id: string): BktParams {
    const def = this.get(id);
    const options = def?.options ?? 0;
    const long = def
      ? [
          'wait-chunk',
          'play-time',
          'sing-chunk',
          'chords-chunk',
          'hands-chunk',
          'hands-tap',
          'whole-song',
          'play-through',
          'tap-rhythm',
        ].includes(def.drill)
      : false;
    return {
      guess:
        // A round of questions is got through by luck far more seldom than one question.
        def?.drill === 'ear-choice' || def?.drill === 'ear-lines'
          ? throughByLuck(options)
          : options > 1
            ? 1 / options
            : 0.05,
      slip: long ? 0.15 : 0.1,
      learn: 0.1,
    };
  }

  /** Every skill id that directly rests on the given one, among fixed skills and loaded songs. */
  dependents(id: string): string[] {
    this.onFixed ??= upsideDown([...this.fixed.values()]);
    const out = [...(this.onFixed.get(id) ?? [])];
    // A note that can be read is there to be found on the keys.
    const single = readNoteSkill(id);
    if (single?.kind === 'reading')
      out.push(noteSkillId('keys', single.clef, single.midi, single.note.letter));
    // Nothing but a song's own parts rests on a part of it.
    const own = /^song\.([^.]+)\./.exec(id)?.[1];
    for (const songId of own ? [own] : this.songs.keys())
      out.push(...(this.onSong(songId).get(id) ?? []));
    return out;
  }

  /** What rests on what among the parts of one song. */
  private onSong(songId: string): Map<string, string[]> {
    const known = this.onSongs.get(songId);
    if (known) return known;
    const path = this.path(songId);
    const ids = path
      ? [
          ...path.steps.flatMap((s) => [s.notes, s.time, s.sing, s.chords, s.hands]),
          path.through,
          path.whole,
        ].filter((id) => id !== null)
      : [];
    const made = upsideDown(ids.map((id) => this.get(id)).filter((def) => def !== null));
    this.onSongs.set(songId, made);
    return made;
  }

  lessonTitle(lessonId: string): string {
    return lessonById(lessonId)?.title ?? lessonId;
  }

  /** What to read next of a lesson of which `read` steps are done, or null for a lesson that does not exist. */
  lessonPart(lessonId: string, read: number, room?: number): LessonPart | null {
    const lesson = lessonById(lessonId);
    return lesson ? nextPart(lesson, read, room) : null;
  }

  /** Whether there is still something to read in a lesson of which `read` steps are done. */
  lessonOpen(lessonId: string, read: number): boolean {
    const lesson = lessonById(lessonId);
    return !!lesson && read < lesson.steps.length;
  }
}
