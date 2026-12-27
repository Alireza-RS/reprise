// The lines of a song: what is sung on one breath.
//
// No page of music says where a line begins. A singer sees it from several
// things at once: there is a rest, or a long note, the sentence is over, a
// verse of the poem begins, which is printed with a capital letter, and two or
// four bars have gone by. None of them is always there, and each is misleading
// now and then. So all ways to cut the song are weighed against each other, and
// the one is taken that has the most reasons for its cuts, with every line about
// as long as a breath.
//
// Lines follow the song as it is sung. Where it goes back and ends in another way
// the second time, the two endings stand side by side on the page, and nobody
// sings one after the other.

import type { Piece, SungSpot } from '../player/piece';
import { rules } from '../rules';
import { performNotes, tempoOf, type Score, type ScoreBar, type ScoreNote } from '../score/score';
import { beatMs, clicksPerBeat, originOf, type Timeline } from '../time/timeline';
import type { Due } from './phrasing';

/** Something that is sung as one: a syllable on its note, or on several. */
export interface Syllable {
  /** What is written under it. Empty where the song has no words. */
  word: string;
  /** The word goes on in the next one. */
  joined: boolean;
  /** Each with the tick on which it is sung. */
  notes: ScoreNote[];
  /** From where to where it is sung, in ticks from the beginning of the song as it is played. */
  from: number;
  to: number;
}

export interface SungLine {
  syllables: Syllable[];
  /** Its words as one would write them down. Empty where the song has none. */
  words: string;
  /** The bars that hold it. */
  fromBar: number;
  toBar: number;
  /** How long the voice is silent before it, in ticks: the time there is for a breath. */
  silence: number;
}

/** The highest of the notes that begin together. */
function topsOf(notes: readonly ScoreNote[]): ScoreNote[] {
  const tops = new Map<number, ScoreNote>();
  for (const note of notes) {
    const top = tops.get(note.startTick);
    if (!top || note.midi > top.midi || (note.lyric && !top.lyric)) tops.set(note.startTick, note);
  }
  return [...tops.values()].sort((a, b) => a.startTick - b.startTick);
}

/** The voice that sings: the first one with words, or the tune. */
export const singerIn = (score: Score): number =>
  Math.max(
    0,
    score.voices.findIndex(({ notes }) => notes.some(({ lyric }) => lyric)),
  );

/** The bars of a song as they are played one after the other, each with the ticks between which it then stands. */
function playedBars({ bars, playOrder }: Score): { bar: ScoreBar; from: number; to: number }[] {
  let clock = 0;
  return playOrder.map((b) => {
    const bar = bars[b]!;
    const from = clock;
    clock += bar.lengthTicks;
    return { bar, from, to: clock };
  });
}

/** All that is sung in a song, from its beginning to its end. */
export function syllablesOf(score: Score): Syllable[] {
  const voice = singerIn(score);
  const notes = voice === 0 ? score.melody : topsOf(score.voices[voice]!.notes);
  const isWorded = notes.some(({ lyric }) => lyric);
  const played = playedBars(score);
  /** Where the song goes back or leaps, in the ticks as it is played. No note is held across that. */
  const leaps = played.flatMap(({ bar, to }, i) => {
    const next = played[i + 1]?.bar;
    return next && next.startTick !== bar.startTick + bar.lengthTicks ? [to] : [];
  });
  const out: Syllable[] = [];
  for (const { note: printed, startTick } of performNotes(score, notes)) {
    const leap = leaps.find((tick) => tick > startTick) ?? Infinity;
    const to = Math.min(startTick + printed.durTicks, leap);
    const note = { ...printed, startTick, durTicks: to - startTick };
    const last = out.at(-1);
    if (note.lyric || !isWorded)
      out.push({
        word: note.lyric ?? '',
        joined: !!note.lyricContinues,
        notes: [note],
        from: note.startTick,
        to,
      });
    // What has no word of its own is sung on the one before. After a rest somebody else plays it.
    else if (last?.to === note.startTick) {
      last.notes.push(note);
      last.to = to;
    }
  }
  return out;
}

const written = (syllables: readonly Syllable[]): string =>
  syllables
    .map(({ word, joined }) => word + (joined ? '' : ' '))
    .join('')
    .replace(/\s+/g, ' ')
    .trim();

/** What a line is called in the record: by its song, and the tick it begins on. */
export const nameOfLine = (songId: string, { syllables }: SungLine): string =>
  `${songId}@${syllables[0]!.from}`;

/** The whole word that a syllable belongs to, without its commas. Empty where the song has no words. */
export function wordAt({ syllables }: SungLine, i: number): string {
  let [from, to] = [i, i];
  while (syllables[from - 1]?.joined) from -= 1;
  while (syllables[to]?.joined && to < syllables.length - 1) to += 1;
  return written(syllables.slice(from, to + 1)).replace(
    /^[^\p{L}\p{N}’']+|[^\p{L}\p{N}’']+$/gu,
    '',
  );
}

/** How long a line is to be, in seconds: one that is shorter or longer has to have good reasons. */
const GOOD = { least: 3.2, most: 9 };
/** Nobody is asked to sing for longer than this on one breath, in seconds, or so many syllables. */
const LONGEST = 14;
const MOST = 26;
/** What every cut costs, so that a song is not cut where little speaks for it. */
const CUT = 0.75;
/** A line of fewer syllables than this is none, unless much speaks for it. */
const FEWEST = 3;
/** Words that lean on the one after them: nobody breathes there. English, French, German, Italian and Spanish. */
const LEANING = new Set(
  (
    'a an the of to in on at by for from with my your his her its our their and or but if as than ' +
    'le les un une des du de et à au mon ton son der das ein eine und zu im am mein dein ' +
    'il lo gli una di del della e che con per el los las y al por que mi tu su'
  ).split(' '),
);

/** How much speaks for a new line between two syllables. */
function reasons(
  before: Syllable,
  after: Syllable,
  usual: number,
  second: number,
  hasCapitals: boolean,
): number {
  const rest = (after.from - before.to) / second;
  const last = before.notes.at(-1)!;
  const held = (before.to - Math.max(before.from, last.startTick)) / usual;
  const ends = /[.!?:;…]["'”’)]*$/.test(before.word)
    ? 0.8
    : /[,–—-]["'”’)]*$/.test(before.word)
      ? 0.45
      : 0;
  const leans = LEANING.has(before.word.toLowerCase()) ? 0.6 : 0;
  const isCapital = /^["'“‘(]*\p{Lu}/u.test(after.word) && !/^["'“‘(]*(I|O|Oh)\b/.test(after.word);
  return (
    Math.min(1.2, rest / 0.5) +
    0.8 * Math.min(1, Math.max(0, held - 1.2) / 2) +
    ends +
    (hasCapitals && isCapital ? 0.7 : 0) -
    leans
  );
}

/** Its words and heights. */
const contentOf = (syllables: readonly Syllable[]): string =>
  syllables.map(({ word, notes }) => `${word} ${notes.map(({ midi }) => midi).join(' ')}`).join();

/** Without those that come again when the song goes back. What is new the second time stays, with all of its line. */
function onlyNew(lines: readonly SungLine[]): SungLine[] {
  const seen = new Set<number>();
  const contents = new Set<string>();
  return lines.filter(({ syllables }) => {
    const ids = syllables.flatMap(({ notes }) => notes.map(({ id }) => id));
    const again = ids.filter((id) => seen.has(id)).length;
    const content = contentOf(syllables);
    const isNew = again === 0 || (again < ids.length && !contents.has(content));
    for (const id of ids) seen.add(id);
    contents.add(content);
    return isNew;
  });
}

/** The song cut into its lines. */
export function linesOf(score: Score): SungLine[] {
  const all = syllablesOf(score);
  if (all.length === 0) return [];
  /** Ticks in a second. */
  const second = (tempoOf(score) * score.beatTicks) / 60;
  const lengths = all.map(({ from, to }) => to - from).sort((a, b) => a - b);
  const usual = lengths[lengths.length >> 1]!;
  const firsts = all.filter(({ word }, i) => word && !all[i - 1]?.joined);
  const capitals = firsts.filter(({ word }) => /^["'“‘(]*\p{Lu}/u.test(word)).length;
  // Where every word or none begins with a capital letter, they say nothing.
  const hasCapitals = capitals > 1 && capitals < firsts.length / 2;
  const bar = score.barTicks;
  const cost = (i: number, j: number) => {
    const long = (all[j - 1]!.to - all[i]!.from) / second;
    const tooShort = Math.max(0, GOOD.least - long) * 0.45;
    const tooLong = Math.max(0, long - GOOD.most) * 0.3;
    const beyond = long > LONGEST ? 3 + long - LONGEST : 0;
    const few = 0.4 * Math.max(0, FEWEST - (j - i));
    return tooShort + tooLong + beyond + few + Math.max(0, j - i - MOST);
  };
  /** Two, four or eight bars from one line to the next speak for both. */
  const even = (i: number, j: number) => {
    if (!all[j]) return 0;
    const bars = (all[j]!.from - all[i]!.from) / bar;
    const off = Math.abs(bars / 2 - Math.max(1, Math.round(bars / 2)));
    return off < 0.13 ? 0.35 : 0;
  };
  const best = [0, ...all.map(() => -Infinity)];
  const from = [0, ...all.map(() => 0)];
  for (let j = 1; j <= all.length; j += 1) {
    if (j < all.length && all[j - 1]!.joined) continue;
    const gain =
      j < all.length ? reasons(all[j - 1]!, all[j]!, usual, second, hasCapitals) - CUT : 0;
    for (let i = j - 1; i >= 0 && j - i <= 3 * MOST; i -= 1) {
      const worth = best[i]! - cost(i, j) + even(i, j) + gain;
      if (worth > best[j]!) [best[j], from[j]] = [worth, i];
    }
  }
  const out: SungLine[] = [];
  for (let j = all.length; j > 0; j = from[j]!) {
    const syllables = all.slice(from[j]!, j);
    const before = all[from[j]! - 1];
    out.push({
      syllables,
      words: written(syllables),
      fromBar: syllables[0]!.notes[0]!.bar,
      toBar: syllables.at(-1)!.notes.at(-1)!.bar,
      silence: before ? syllables[0]!.from - before.to : Infinity,
    });
  }
  return onlyNew(out.reverse());
}

// ---- a line in time -----------------------------------------------------------------------

/** A line laid out at a tempo. All of its moments are counted from one bar line. */
export interface TimedLine {
  /**
   * Its notes, in ms. A line that begins in the second half of a bar leads into the next one and is
   * counted from there: its first notes then come before nought, while the app still counts in.
   */
  timeline: Timeline;
  /** Its syllables, and with which of the notes each of them begins. */
  due: Due[];
  firsts: number[];
  /** The bar that begins at nought, by its place among the bars of the song as they are played. */
  origin: number;
  /** What a picture of its words needs, in seconds: from the beat on which it begins to the end of its last bar. */
  picture: Pick<Piece, 'bars' | 'seconds'> & { words: SungSpot[] };
}

/** After its last note a line is listened to for so long, in ms: somebody may be late, or like the note. */
const AFTER = 700;
/** Before its first note the app counts for so long, in ms: the note is given, and there is a breath to take. */
const BEFORE = 2200;
/** The delay of a microphone can be read from no fewer clicks than this. */
const FEWEST_CLICKS = 3;
/** What is sung where a song has no words. */
const LA = 'la';

export function lineInTime(score: Score, line: SungLine, bpm: number): TimedLine {
  const { beatTicks } = score;
  const bars = playedBars(score);
  const [from, to] = [line.syllables[0]!.from, line.syllables.at(-1)!.to];
  const barOf = (tick: number) =>
    Math.max(
      0,
      bars.findLastIndex((one) => one.from <= tick),
    );
  const [first, last] = [barOf(from), barOf(to - 1)];
  const { bar: opening, from: opens } = bars[first]!;
  const begins = opens + originOf(opening) - opening.startTick;
  const leadsOver = last > first && from - begins >= opening.nominalTicks / 2;
  const origin = leadsOver ? first + 1 : first;
  const zero = leadsOver ? bars[origin]!.from : begins;
  const per = beatMs(bpm);
  const beatAt = (tick: number) => (tick - zero) / beatTicks;
  const msAt = (tick: number) => beatAt(tick) * per;
  const beats = Math.ceil(beatAt(to) + AFTER / per);
  const beatsPerBar = score.barTicks / beatTicks;
  const notes = line.syllables.flatMap((one) => one.notes);
  const due = line.syllables.map((one) => ({
    ms: msAt(one.from),
    lengthMs: msAt(one.to) - msAt(one.from),
  }));
  /** The beat on which it begins: of the bar before that nothing is shown. */
  const early = last > first ? Math.floor((from - begins) / beatTicks + 1e-6) : 0;
  const clicks = clicksPerBeat(bpm, beatTicks);
  let countInBeats = beatsPerBar * rules().countInBars;
  while (countInBeats * clicks < FEWEST_CLICKS || msAt(from) + countInBeats * per < BEFORE)
    countInBeats += beatsPerBar;
  return {
    timeline: {
      bpm,
      beatsPerBar,
      beatMs: per,
      clicksPerBeat: clicks,
      countInBeats,
      beats,
      lengthMs: beats * per,
      chords: [],
      onsets: notes.map((note, i) => {
        const before = notes[i - 1];
        const follows = before && before.startTick + before.durTicks === note.startTick;
        return {
          ms: msAt(note.startTick),
          beat: beatAt(note.startTick),
          beats: note.durTicks / beatTicks,
          midi: Math.round(note.midi),
          bar: note.bar,
          startChar: note.startChar,
          previousBeats: follows ? before.durTicks / beatTicks : 0,
        };
      }),
    },
    due,
    firsts: line.syllables.map((one) => notes.indexOf(one.notes[0]!)),
    origin,
    picture: {
      bars: bars.slice(first, last + 1).map((one, i) => {
        const at = i === 0 ? begins + early * beatTicks : one.from;
        return { at: msAt(at) / 1000, number: one.bar.number, beats: (one.to - at) / beatTicks };
      }),
      seconds: msAt(bars[last]!.to) / 1000,
      words: line.syllables.map(({ word, joined, notes: its }, i) => ({
        at: due[i]!.ms / 1000,
        dur: due[i]!.lengthMs / 1000,
        high: Math.round(its[0]!.midi),
        word: word || LA,
        ...(joined ? { joined } : {}),
      })),
    },
  };
}
