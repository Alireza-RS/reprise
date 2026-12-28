// The signs around the notes: what the lessons say of them is what the player
// does, every sign can be asked for, the pages to walk through go where they
// say, and a song brings its signs into the sessions.

import { beforeAll, describe, expect, it } from 'vitest';
import { lessonById } from '../src/content/lessons';
import {
  ALL_SIGNS,
  isWaySign,
  lineWith,
  signById,
  SIGNS,
  signsAt,
  WAY_SIGNS,
  waySignsIn,
} from '../src/content/signs';
import { createScheduler, learnerDay, type Scheduler } from '../src/engine/schedule/scheduler';
import { planSession } from '../src/engine/session/planner';
import { Catalog } from '../src/engine/skills/catalog';
import { Learner } from '../src/engine/skills/learner';
import { loadSong } from '../src/engine/songs/library';
import { formsOf, heardWith, optionsFor } from '../src/features/signs/drills';
import { lineOf } from '../src/features/signs/line';
import { roundOf } from '../src/features/signs/round';
import { pageOf, whyNext } from '../src/features/signs/Walk';
import { asPlayed } from '../src/features/songs/player';
import { readAbc } from '../src/engine/score/abc';
import {
  askedIn,
  BARS,
  BEGINNINGS,
  CURVES,
  gapsIn,
  harderBy,
  rowOf,
  SAYS_WHY,
  shareOf,
  SHARED,
  startsIn,
  WALKS,
} from '../src/ui/demos/signs';

/** The whole text of a lesson, without its stars. */
const textOf = (id: string): string => JSON.stringify(lessonById(id)).replace(/\*/g, '');
const four = (sign: string) => lineOf(rowOf(`${sign}G `.repeat(4).trim()));
/** What becomes of the A between two Fs. */
const between = (what: string) =>
  lineOf(rowOf(`F ${what} F`, '3/4')).blocks.filter(({ of }) => of === 1);
const walk = (bars: string) => pageOf(bars).order.map((bar) => bar + 1);

describe('what the lessons say of the player', () => {
  it('a dot is half of the time, a line all of it, both three quarters, and no sign 94 percent', () => {
    expect(['', '.', '!tenuto!', '!tenuto!.'].map((sign) => shareOf(four(sign)))).toEqual([
      94, 50, 100, 75,
    ]);
    for (const said of ['half of its time', 'costs an ordinary note 6 percent', 'three quarters'])
      expect(textOf('touch')).toContain(said);
    const by = (sign: string) => harderBy(lineOf(rowOf(`G G ${sign}G G`)), 2);
    expect(['!accent!', '!marcato!', '!sfz!'].map(by)).toEqual([2.5, 3.5, 3]);
    expect(textOf('touch')).toContain('adds 2.5 decibels');
  });

  it('under a slur only the first note begins anew, with dots all do, and the last one is softer', () => {
    const [none, one, two, dotted] = CURVES.map(({ value }) => lineOf(rowOf(value), 'violin'));
    expect([none, one, two, dotted].map((line) => startsIn(line!))).toEqual([4, 1, 2, 4]);
    expect(shareOf(dotted!)).toBe(75);
    expect(one!.blocks[3]!.hard / none!.blocks[3]!.hard).toBeCloseTo(0.84, 2);
    // A piano strikes every note. What the slur does there is to leave no gap.
    const [apart, joined, pairs] = CURVES.map(({ value }) => lineOf(rowOf(value)));
    expect(startsIn(joined!)).toBe(4);
    expect([gapsIn(apart!), gapsIn(joined!), gapsIn(pairs!)]).toEqual([[0, 1, 2], [], [1]]);
  });

  it('a fermata holds half as long again, at most 1.2 seconds, and a comma takes up to a quarter of a second', () => {
    // (Far enough from the end, where a piece slows down.)
    const third = (sign: string, tempo: number) =>
      asPlayed({ ...readAbc(rowOf(`G G ${sign}G G | A4 | B4 | A4 | G4`)), tempo }).events[3]!.at;
    const lasts = (tempo: number) => third('!fermata!', tempo) - third('', tempo);
    expect(lasts(60)).toBeCloseTo(0.5, 2);
    expect(lasts(20)).toBeCloseTo(1.2, 2);
    expect(lasts(120)).toBeCloseTo(0.3, 2);
    expect(textOf('waiting')).toContain('at least 0.3 and never more than 1.2 seconds');
    const gap = (tempo: number) => {
      const line = lineOf(rowOf('G G !breath!G G'), null, tempo);
      return line.notes[2]!.dur - line.blocks[2]!.dur;
    };
    expect(gap(30) - 0.06 * 2).toBeLessThanOrEqual(0.25);
    expect(gap(30)).toBeGreaterThan(0.25);
    expect(textOf('waiting')).toContain('up to a quarter of a second');
  });

  it('writes out each figure as the lesson does', () => {
    const keys = (what: string) => between(what).map(({ midi }) => midi);
    expect(keys('!uppermordent!A')).toEqual([69, 71, 69]);
    expect(keys('!lowermordent!A')).toEqual([69, 67, 69]);
    expect(keys('!turn!A')).toEqual([71, 69, 67, 69]);
    const trill = between('!trill!A');
    expect(trill[0]!.midi).toBe(71);
    const perSecond = trill.length / (60 / 76);
    expect(perSecond).toBeGreaterThan(12);
    expect(perSecond).toBeLessThan(15);
    // Little notes take 7 hundredths of a second each, from the note before, in a slow piece as in a fast one.
    for (const tempo of [40, 76, 120]) {
      const { blocks, notes } = lineOf(rowOf('F {GB}A F', '3/4'), null, tempo);
      const [g, b, a] = [67, 71, 69].map((midi) => blocks.find((block) => block.midi === midi)!);
      expect(a!.at).toBeCloseTo(notes[1]!.at, 3);
      expect(b!.at - g!.at).toBeCloseTo(0.07, 2);
      expect(blocks[0]!.at + blocks[0]!.dur).toBeLessThanOrEqual(g!.at);
    }
    expect(textOf('ornaments')).toContain('7 hundredths of a second');
    // Two strokes are sixteenths: eight of them in a half note, whatever is seen.
    expect(lineOf(rowOf('!//!G2 G2')).blocks.filter(({ of }) => of === 0)).toHaveLength(8);
    const rolled = between('!arpeggio![FAc]');
    expect(rolled.map(({ midi }) => midi)).toEqual([65, 69, 72]);
    expect(rolled[1]!.at - rolled[0]!.at).toBeCloseTo(0.035, 3);
  });

  it('however many share a beat, they share it equally', () => {
    for (const [n, { notes }] of Object.entries(SHARED)) {
      const { blocks } = lineOf(rowOf(`${notes} ${notes}`, '2/4'), null, 60);
      expect(blocks).toHaveLength(2 * Number(n));
      blocks.forEach(({ at }, i) => expect(at).toBeCloseTo(i / Number(n), 3));
    }
  });

  it('has a reason for each note of its bars with sharps and flats', () => {
    expect(BARS.map(({ abc }) => askedIn(abc).map(({ named }) => named.why))).toEqual([
      ['bar', 'octave', 'bar', 'over'],
      ['bar', 'bar', 'tie', 'over'],
      ['front', 'bar', 'over', 'over'],
    ]);
    for (const { abc } of BARS)
      for (const { named } of askedIn(abc)) expect(SAYS_WHY[named.why]).toBeDefined();
  });

  it('counts a pickup as the last beat of a bar, as the numbers under the notes do', () => {
    const [led, whole] = BEGINNINGS.map(({ abc }) => {
      const { beats, notes } = lineOf(abc);
      const counted = notes.map(({ at }) => beats.find((beat) => Math.abs(beat.at - at) < 0.01)!);
      const printed = readAbc(abc).bars.flatMap(({ voices }) => voices[0]!.map(({ word }) => word));
      expect(counted.map(({ name }) => name)).toEqual(printed);
      return beats.map(({ name }) => name).join('');
    });
    expect(whole).toBe('123'.repeat(4));
    expect(led).toBe(`3${whole}`);
  });
});

describe('the way through a page', () => {
  it('goes as the lesson says', () => {
    expect(WALKS.loop.map(({ value }) => walk(value).join(' '))).toEqual([
      '1 2 3 4 1 2 3 4',
      '1 2 3 4 3 4 5',
      '1 2 3 4 1 2 3 5',
    ]);
    expect(WALKS.jumps.map(({ value }) => walk(value).join(' '))).toEqual([
      '1 2 3 4 5 6 1 2 3',
      '1 2 3 4 5 2 3',
      '1 2 3 4 5 2 3 6',
    ]);
    const eight = 'C | E | G | "^Fine"C | F | A | G | "^D.C. al Fine"D |]';
    expect(walk(eight)).toHaveLength(12);
    expect(walk('C | E | G | c | G | E :|')).toHaveLength(12);
  });

  it('gives the reason that holds at each step', () => {
    const [, facing, endings] = WALKS.loop.map(({ value }) => pageOf(value));
    expect(whyNext(facing!, 4)).toContain('the dots that face them');
    expect(whyNext(facing!, 6)).toContain('once already');
    expect(whyNext(endings!, 4)).toContain('back to the beginning');
    expect(whyNext(endings!, 7)).toContain('for the first round only');
    const [head, sign, coda] = WALKS.jumps.map(({ value }) => pageOf(value));
    expect(whyNext(head!, 3)).toContain('only after you have been sent back');
    expect(whyNext(head!, 6)).toContain('from the head');
    expect(whyNext(head!, 9)).toContain('now Fine is the end');
    expect(whyNext(sign!, 5)).toContain('from the sign');
    expect(whyNext(coda!, 3)).toContain('only after you have been sent back');
    expect(whyNext(coda!, 7)).toContain('jump to the tail');
    expect(whyNext(coda!, 8)).toContain('no bar is left');
  });
});

describe('the practice', () => {
  let scheduler: Scheduler;
  beforeAll(async () => {
    scheduler = await createScheduler();
  });
  const catalog = new Catalog([]);
  const now = new Date(2027, 1, 1, 18);
  const someone = () => new Learner(scheduler, (id) => catalog.bkt(id));
  let count = 0;
  const tried = (them: Learner, skill: string, correct: boolean, daysAgo: number) => {
    const t = now.getTime() - daysAgo * 86_400_000;
    const data = { skill, correct, grade: correct ? 3 : 1, drill: 'read-sign', ms: 4000 };
    const day = learnerDay(new Date(t));
    them.apply({
      ...{ id: `t${(count += 1)}`, deviceId: 'test', t, type: 'attempt' },
      data: { ...data, day },
    });
  };

  it('has every sign once, with a lesson, other signs it is taken for, and a text of its own', () => {
    expect(ALL_SIGNS).toHaveLength(SIGNS.length + WAY_SIGNS.length);
    expect(new Set(ALL_SIGNS.map(({ asks }) => asks)).size).toBe(ALL_SIGNS.length);
    for (const sign of ALL_SIGNS) {
      expect(lessonById(sign.lesson), sign.id).not.toBeNull();
      for (const id of sign.rests ?? []) {
        const [before, after] = [id, sign.id].map((one) => ALL_SIGNS.indexOf(signById(one)!));
        expect(before, `${id} before ${sign.id}`).toBeLessThan(after!);
      }
      if (isWaySign(sign)) {
        for (const page of sign.pages) {
          expect(waySignsIn(page), page).toContain(sign.id);
          expect(walk(page).length).toBeGreaterThan(pageOf(page).chars.length);
        }
        continue;
      }
      expect(signsAt(lineWith(sign).split('\n')[4]!), sign.id).toContain(sign.id);
      const wrong = sign.wrong ?? sign.near.map((id) => signById(id)!.asks);
      expect(optionsFor(sign.asks, wrong, 3)).toHaveLength(4);
      expect(formsOf(sign)[0]).toBe('meaning');
      for (const id of [...sign.near, ...(sign.apart ?? [])])
        expect(signById(id), id).toBeDefined();
    }
  });

  it('asks by ear only for what can be heard: no two of the lines on offer sound alike', () => {
    for (const sign of SIGNS.filter(({ apart }) => apart)) {
      const heard = [sign.id, ...sign.apart!].map((id) => {
        const { blocks } = heardWith(signById(id) as (typeof SIGNS)[number], sign);
        return blocks.map(({ midi, at, dur }) => [midi, Math.round(at * 6), Math.round(dur * 6)]);
      });
      expect(new Set(heard.map((one) => JSON.stringify(one))).size, sign.id).toBe(heard.length);
    }
  });

  it('a round begins with what fades, and brings each new sign round twice', () => {
    const them = someone();
    expect(roundOf({ learner: them, catalog, now, can: () => true }).map((t) => t.skill)).toEqual([
      ...['signs.dot', 'signs.line', 'signs.accent'],
      ...['signs.dot', 'signs.line', 'signs.accent'],
    ]);
    tried(them, 'signs.dot', true, 9);
    tried(them, 'signs.line', false, 0.01);
    const round = roundOf({ learner: them, catalog, now, can: () => true });
    expect(round.slice(0, 2).map(({ skill }) => skill)).toEqual(['signs.dot', 'signs.line']);
    expect(round.filter(({ fresh }) => fresh)).toHaveLength(3);
    expect(round.length).toBeLessThanOrEqual(10);
  });

  it('a song that is learned brings its signs into the sessions, once its notes can be found', () => {
    const abc = 'X:1\nT:Little steps\nM:4/4\nL:1/4\nK:C\nC .D C !fermata!D | "^dolce"C .D C2 :|\n';
    const song = loadSong({ id: 'mine', title: 'Little steps', abc, addedAt: 0 } as never);
    const own = new Catalog([song]);
    const [first] = own.path('mine')!.steps;
    expect(first!.signs).toEqual(['signs.repeat', 'signs.dot', 'signs.fermata']);
    const them = new Learner(scheduler, (id) => own.bkt(id));
    const newIn = () =>
      planSession({
        ...{ learner: them, catalog: own, now, minutes: 10, songId: 'mine' },
        can: ({ needs }) => needs !== 'mic' && needs !== 'cable',
      }).newSkills.filter((id) => id.startsWith('signs.'));
    expect(newIn()).toEqual([]);
    for (const { read, find } of first!.newNotes)
      for (const daysAgo of [4, 3, 2])
        for (const id of [read, find]) tried(them, id, true, daysAgo);
    for (const daysAgo of [3, 2, 1]) tried(them, first!.notes, true, daysAgo);
    expect(newIn()).toEqual(['signs.repeat', 'signs.dot']);
  });
});
