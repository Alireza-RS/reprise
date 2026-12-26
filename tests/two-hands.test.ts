// Two hands: laid over each other as one row, waited for, and judged.

import { describe, expect, it } from 'vitest';
import { HANDS_SETS, handsAbc } from '../src/content/hands';
import { gradeHands, judgeHands, type HandsEvent } from '../src/engine/hands/judge';
import {
  handsOf,
  handsPassage,
  onsetsOf,
  turnOf,
  type Moment,
  type Turn,
} from '../src/engine/hands/meet';
import { handsNeeds } from '../src/engine/hands/needs';
import { HandsWait } from '../src/engine/hands/wait';
import { parseScore } from '../src/engine/score/score';
import { Catalog } from '../src/engine/skills/catalog';
import { builtInSongs } from '../src/engine/songs/library';

/** Two bars, written with one letter for a hand: "bar" is a passage of its own. */
const tapped = (meter: string, right: string, left: string, bpm = 60) =>
  handsPassage(parseScore(handsAbc(meter, [right, left])), 1, 2, bpm);
const LETTER: Record<Turn, string> = { both: 'b', right: 'r', left: 'l' };
const turns = (moments: readonly Moment[]) => moments.map(({ turn }) => LETTER[turn]).join('');
const beats = (moments: readonly Moment[]) => moments.map(({ beat }) => Number(beat.toFixed(3)));

const SONGS = builtInSongs();
const song = SONGS.find(({ id }) => id === 'two-hands')!;
const bars = (from: number, to: number, bpm = 60) => handsPassage(song.score, from, to, bpm);

/** Everything as it is written, each hand so much too late. */
const performed = (moments: readonly Moment[], late = { right: 0, left: 0 }): HandsEvent[] =>
  moments.flatMap(({ ms, notes }) =>
    notes.map(({ midi, side }) => ({ ms: ms + late[side], midi })),
  );

describe('two hands as one row', () => {
  it('has a place for every beginning, and says whose turn it is', () => {
    const { moments, timeline } = bars(1, 2);
    expect(turns(moments)).toBe('brrrbr');
    expect(beats(moments)).toEqual([0, 1, 2, 3, 4, 6]);
    expect(moments.map(({ ms }) => Math.round(ms))).toEqual([0, 1000, 2000, 3000, 4000, 6000]);
    expect(
      moments[0]!.notes.map(({ side, name, midi, beats: long }) => [side, name, midi, long]),
    ).toEqual([
      ['right', 'E4', 64, 1],
      ['left', 'C3', 48, 4],
    ]);
    expect(timeline.onsets).toHaveLength(6);
    expect(timeline.lengthMs).toBe(8000);
  });

  it('begins anew with the bars that were asked for', () => {
    const { moments } = bars(3, 4, 120);
    expect(moments[0]!.ms).toBe(0);
    expect(moments.every(({ bar }) => bar >= 3)).toBe(true);
    // Twice as fast is half as long.
    expect(bars(3, 4, 60).moments.at(-1)!.ms).toBeCloseTo(2 * moments.at(-1)!.ms, 6);
  });

  it('keeps three against two apart, and what comes together together', () => {
    const { moments } = tapped('3/4', 'B B B | B B B |', 'B3/2 B3/2 | B3/2 B3/2 |');
    expect(turns(moments)).toBe('brlrbrlr');
    expect(beats(moments).slice(0, 4)).toEqual([0, 1, 1.5, 2]);
    // One rhythm: a note for each place, as long as the longest that begins there.
    expect(
      onsetsOf(moments)
        .map(({ beats: long }) => long)
        .slice(0, 4),
    ).toEqual([1.5, 1, 1.5, 1]);
  });

  it('gives the left hand what stands in the bass clef, or else all but the tune', () => {
    expect(handsOf([{ clef: 'treble' }, { clef: 'bass' }])).toEqual(['right', 'left']);
    expect(handsOf([{ clef: 'treble' }, { clef: 'treble' }])).toEqual(['right', 'left']);
    expect(handsOf([{ clef: 'treble' }, { clef: 'treble' }, { clef: 'bass' }])).toEqual([
      'right',
      'right',
      'left',
    ]);
    expect(handsOf([{ clef: 'bass' }])).toEqual(['right']);
    expect(turnOf([{ side: 'left' }, { side: 'left' }])).toBe('left');
  });

  it('is empty where there are no bars', () => {
    expect(bars(90, 91).moments).toEqual([]);
  });
});

describe('the rhythms for two fingers', () => {
  const all = HANDS_SETS.flatMap((set) => set.patterns.map((pattern, i) => ({ set, pattern, i })));

  it('are two full bars in each hand, and both have something to do', () => {
    const faults = all.flatMap(({ set, pattern, i }) => {
      const score = parseScore(handsAbc(set.meter, pattern));
      const full = score.bars.every((bar) => bar.lengthTicks === bar.nominalTicks);
      const { moments } = handsPassage(score, 1, 2, set.bpm);
      const has = (letter: string) => /[bl]/.test(letter) && /[br]/.test(letter);
      return score.bars.length === 2 && full && has(turns(moments)) ? [] : [`${set.id} ${i}`];
    });
    expect(faults).toEqual([]);
  });

  it('ask for what they are called, and for nothing that comes later', () => {
    const order = HANDS_SETS.map(({ id }) => `hands.${id}`);
    const faults = all.flatMap(({ set, pattern, i }) => {
      const beatsPerBar = Number(set.meter[0]);
      const { moments } = tapped(set.meter, ...pattern);
      const needs = handsNeeds(moments, beatsPerBar);
      const mine = order.indexOf(`hands.${set.id}`);
      const later = needs.filter((id) => order.indexOf(id) > mine);
      return needs.includes(`hands.${set.id}`) && later.length === 0
        ? []
        : [`${set.id} ${i}: ${needs.join(' ')}`];
    });
    expect(faults).toEqual([]);
  });
});

describe('what a passage leans on', () => {
  const needs = (meter: string, right: string, left: string) =>
    handsNeeds(tapped(meter, right, left).moments, Number(meter[0])).map((id) => id.slice(6));

  it('is nothing where both hands always move together', () => {
    expect(needs('4/4', 'B B B B | B2 B2 |', 'B B B B | B2 B2 |')).toEqual([]);
  });
  it('is one hand that holds while the other walks', () => {
    expect(needs('4/4', 'B B B B | B4 |', 'B4 | B4 |')).toEqual(['hold']);
  });
  it('is taking turns where neither holds', () => {
    expect(needs('4/4', 'z B z B | z B z B |', 'B z B z | B z B z |')).toEqual(['turns']);
  });
  it('is the waltz only in three', () => {
    expect(needs('3/4', 'z B B | z B B |', 'B3 | B3 |')).toEqual(['hold', 'turns', 'waltz']);
    expect(needs('4/4', 'z B B B | z B B B |', 'B4 | B4 |')).toEqual(['hold', 'turns']);
  });
  it('is the dotted note that lasts over a beat of the other hand', () => {
    expect(needs('4/4', 'B3/2 B/2 B2 | B4 |', 'B B B B | B B B B |')).toEqual([
      'hold',
      'eighths',
      'dotted',
    ]);
  });
  it('is the answer between two beats', () => {
    expect(needs('4/4', 'z/2B/2 B B2 | B4 |', 'B B B B | B4 |')).toContain('offbeat');
  });
  it('is three against two, and then not the dotted note that hides in it', () => {
    const found = needs('3/4', 'B B B | B3 |', 'B3/2 B3/2 | B3 |');
    expect(found).toContain('three-two');
    expect(found).not.toContain('dotted');
  });
  it('is told simplest first', () => {
    const order = HANDS_SETS.map(({ id }) => id);
    const found = needs('4/4', 'B3/2 B/2 z/2B/2 B | z B z B |', 'B B B B | B z B z |');
    expect(found).toEqual(order.filter((id) => found.includes(id)));
    expect(found.length).toBeGreaterThan(3);
  });
});

describe('an app that waits for both hands', () => {
  const { moments } = bars(1, 2);

  it('goes on when everything of a place is down, in whatever order', () => {
    const wait = new HandsWait(moments);
    expect(wait.missing).toEqual([64, 48]);
    expect(wait.press(48, 0)).toEqual({
      kind: 'right',
      index: 0,
      isComplete: false,
      isDone: false,
    });
    expect(wait.missing).toEqual([64]);
    // As long as somebody likes.
    expect(wait.press(64, 30_000)).toMatchObject({ kind: 'right', isComplete: true });
    expect(wait.index).toBe(1);
    expect(wait.missing).toEqual([67]);
  });

  it('counts a wrong key once, and only when no right one came along with it', () => {
    const wait = new HandsWait(moments);
    // A key beside the right one, let go at once: it came with the right one.
    expect(wait.press(65, 1000)).toEqual({ kind: 'ignored' });
    expect(wait.press(64, 1020)).toMatchObject({ kind: 'right' });
    expect(wait.flush(2000)).toEqual({ kind: 'ignored' });
    expect(wait.wrong).toEqual([]);
    // And one that came alone.
    wait.press(50, 3000);
    expect(wait.flush(3049)).toEqual({ kind: 'ignored' });
    expect(wait.flush(3050)).toMatchObject({ kind: 'wrong', index: 0, got: 50 });
    expect(wait.flush(3100)).toEqual({ kind: 'ignored' });
    expect(wait.wrong).toHaveLength(1);
    // The place still waits for its other hand.
    expect(wait.missing).toEqual([48]);
  });

  it('lets a key of the place be struck again without counting it', () => {
    const wait = new HandsWait(moments);
    wait.press(48, 0);
    expect(wait.press(48, 500)).toEqual({ kind: 'ignored' });
    expect(wait.flush(1000)).toEqual({ kind: 'ignored' });
    expect(wait.wrong).toEqual([]);
  });

  it('notes how far apart the hands were, where both had a turn', () => {
    const wait = new HandsWait(moments);
    let t = 0;
    for (const { notes } of moments)
      for (const { side, midi } of notes) wait.press(midi, (t += side === 'left' ? 70 : 900));
    expect(wait.isDone).toBe(true);
    expect(wait.apart).toEqual([70, 70]);
    expect(wait.press(60, t + 900)).toEqual({ kind: 'ignored' });
    expect(wait.result()).toMatchObject({ correct: true, grade: 3, wrong: 0, total: 8 });
  });

  it('is not through with too many wrong keys on the way', () => {
    const wait = new HandsWait(moments);
    let t = 0;
    for (const { notes } of moments) {
      wait.press(notes[0]!.midi + 1, (t += 500));
      wait.flush((t += 100));
      for (const { midi } of notes) wait.press(midi, (t += 500));
    }
    expect(wait.result()).toMatchObject({ correct: false, grade: 1, wrong: 6, total: 8 });
  });
});

describe('two hands in time', () => {
  const { moments, timeline } = bars(1, 4, 80);
  const judge = (events: readonly HandsEvent[]) => judgeHands(moments, events, timeline.lengthMs);
  const all = performed(moments);

  it('has every note right when all of them come', () => {
    const judgement = judge(all);
    expect(judgement.marks.every(({ outcome }) => outcome === 'right')).toBe(true);
    expect(judgement.extras).toEqual([]);
    expect(judgement.hands.left).toEqual({ wrong: 0, total: 4 });
    expect(judgement.hands.right.wrong).toBe(0);
    expect(gradeHands(judgement)).toMatchObject({ correct: true, grade: 3, wrong: 0 });
  });

  it('tells how much later one hand comes, and in which direction', () => {
    expect(judge(performed(moments, { right: 0, left: 60 })).apart).toBeCloseTo(60, 6);
    expect(judge(performed(moments, { right: 45, left: 0 })).apart).toBeCloseTo(-45, 6);
    // Two places are no habit yet.
    const two = moments.slice(0, 5);
    expect(judgeHands(two, performed(two), 4000).apart).toBeNull();
    expect(judgeHands(two, performed(two), 4000).gaps).toHaveLength(2);
  });

  it('does not let a good right hand cover up a left one that is not there', () => {
    const right = moments.flatMap(({ ms, notes }) =>
      notes.filter(({ side }) => side === 'right').map(({ midi }) => ({ ms, midi })),
    );
    const judgement = judge(right);
    // Four of the notes are the left hand's: in one pile that would nearly have been enough.
    expect(judgement.hands).toMatchObject({ left: { wrong: 4, total: 4 }, right: { wrong: 0 } });
    expect(gradeHands(judgement).correct).toBe(false);
  });

  it('takes a wrong key for the note in whose place it came, and says which one it was', () => {
    const first = all.findIndex(({ midi }) => midi === 48);
    const judgement = judge(all.map((one, i) => (i === first ? { ...one, midi: 50 } : one)));
    const wrong = judgement.marks.filter(({ outcome }) => outcome !== 'right');
    expect(wrong).toHaveLength(1);
    expect(wrong[0]).toMatchObject({ outcome: 'wrong', got: 50, note: { midi: 48, side: 'left' } });
    expect(judgement.extras).toEqual([]);
  });

  it('counts a key too many against the hand that was nearest to it', () => {
    // Beat two has only the right hand.
    const judgement = judge([...all, { ms: moments[1]!.ms + 300, midi: 47 }]);
    expect(judgement.extras).toEqual([{ ms: moments[1]!.ms + 300, midi: 47, side: 'left' }]);
    expect(judgement.hands.left).toEqual({ wrong: 1, total: 4 });
    // And what comes within a twentieth of a second of a right key belongs to it.
    expect(judge([...all, { ms: moments[1]!.ms + 40, midi: 68 }]).extras).toEqual([]);
    // Before and after the music nothing counts.
    expect(
      judge([...all, { ms: -900, midi: 60 }, { ms: timeline.lengthMs + 50, midi: 60 }]).extras,
    ).toEqual([]);
  });

  it('misses what comes too late', () => {
    const late = judge(all.map((one, i) => (i === 0 ? { ...one, ms: one.ms + 400 } : one)));
    expect(late.marks.filter(({ outcome }) => outcome === 'missed')).toHaveLength(1);
    expect(late.extras).toHaveLength(1);
  });

  it('is loose, not clean, when everything wavers', () => {
    const by = [-70, 40, -20, 70, 0, -45];
    const wavering = all.map((one, i) => ({ ...one, ms: one.ms + by[i % by.length]! }));
    const judgement = judge(wavering);
    expect(judgement.hands.right.wrong + judgement.hands.left.wrong).toBe(0);
    expect(gradeHands(judgement)).toMatchObject({ correct: true, grade: 2 });
  });
});

describe('both hands among the skills', () => {
  const catalog = new Catalog(SONGS);

  it('has one for each rhythm, resting on one that comes before it', () => {
    const ids = HANDS_SETS.map(({ id }) => `hands.${id}`);
    ids.forEach((id, i) => {
      const def = catalog.get(id)!;
      expect(def).toMatchObject({
        area: 'rhythm',
        drill: 'hands-tap',
        needs: 'tap',
        why: 'two-hands',
      });
      for (const before of def.prereqs) {
        expect(catalog.get(before), `${id} rests on ${before}`).toBeDefined();
        if (before.startsWith('hands.')) expect(ids.indexOf(before)).toBeLessThan(i);
      }
    });
  });

  it('lets the bars of a song rest on the rhythms that are in them', () => {
    const def = catalog.get('song.two-hands.hands.1-2')!;
    expect(def).toMatchObject({ drill: 'hands-chunk', needs: 'several', why: 'two-hands' });
    expect(def.prereqs).toContain('hands.hold');
    expect(def.prereqs).toContain('song.two-hands.notes.1-2');
    expect(def.prereqs).not.toContain('hands.dotted');
  });

  it('knows no such part of a song for one hand', () => {
    expect(catalog.get('song.five-finger-walk.time.1-2')).toBeTruthy();
    expect(catalog.get('song.five-finger-walk.hands.1-2')).toBeFalsy();
  });
});
