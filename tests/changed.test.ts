import { beforeAll, describe, expect, it } from 'vitest';
import { dice } from '../src/engine/random';
import { createScheduler, learnerDay, type Scheduler } from '../src/engine/schedule/scheduler';
import { readAbc, writeSheet } from '../src/engine/score/abc';
import {
  besides,
  putBarLine,
  remove,
  setKey,
  setPitch,
  setShape,
  takeBarLine,
  write,
} from '../src/engine/score/edit';
import { keyWith, type Sheet } from '../src/engine/score/sheet';
import { Catalog } from '../src/engine/skills/catalog';
import { Learner } from '../src/engine/skills/learner';
import { changeOf, cutsAfter, partsOf } from '../src/engine/songs/changed';
import { loadSong, type Song } from '../src/engine/songs/library';
import type { EventRecord } from '../src/store/db';

// What was learned of a song stays with its notes when the song is changed.
// Each test learns a tune, changes something in it, and asks the learner
// model what is still known.

let scheduler: Scheduler;
beforeAll(async () => {
  scheduler = await createScheduler();
});

/** Sixteen bars, all different, so that every two of them are a piece to learn. */
const TUNE = `X:1
T:Study
M:4/4
L:1/4
K:C
"C"C D E F | "F"G A B c | "G"c B A G | "C"F E D C | C E G c | c G E C | D F A d | d A F D |
E G B e | e B G E | F A c f | f c A F | G2 A2 | B2 c2 | d2 e2 | c4 |]
`;

const songOf = (sheet: Sheet, cuts?: number[]): Song =>
  loadSong({
    id: 'study',
    title: 'Study',
    abc: writeSheet(sheet).abc,
    source: '',
    origin: 'mine',
    ...(cuts ? { cuts } : {}),
  });
const note = (letter: 'C' | 'D' | 'E' | 'F' | 'G' | 'A' | 'B', octave = 4, alter = 0) => ({
  letter,
  octave,
  alter,
});
const at = (bar: number, event: number) => ({ voice: 0, bar, event });
const QUARTER = { base: 4, dots: 0 } as const;

const T0 = new Date(2026, 11, 1, 10).getTime();
let id = 0;
const event = (type: string, t: number, data: unknown): EventRecord => {
  id += 1;
  return { id: `e${id}`, deviceId: 'test', t, type, data };
};

/** Somebody who has played every part of a song once, each a minute after the other. */
function learned(song: Song): EventRecord[] {
  return [...partsOf(song).keys()].map((part, i) =>
    event('attempt', T0 + i * 60_000, {
      skill: `song.${song.id}.${part}`,
      day: learnerDay(new Date(T0)),
      correct: true,
      grade: 3,
      drill: 'x',
    }),
  );
}
const learnerOf = (events: EventRecord[]) => new Learner(scheduler).replay(events);

/** Changes the tune, and says which parts of it are still known afterwards, and which are to be learned again. */
function after(before: Song, then: Song) {
  const log = learned(before);
  const change = changeOf(before, then);
  if (change) log.push(event('song-changed', T0 + 86_400_000, change));
  const learner = learnerOf(log);
  const parts = [...partsOf(then).keys()];
  const has = (part: string) => learner.introduced(`song.study.${part}`);
  return {
    change,
    learner,
    known: parts.filter(has),
    fresh: parts.filter((part) => !has(part)),
    /** Everything the learner model still says about this song. */
    left: [...learner.skills.keys()].filter((skill) => skill.startsWith('song.study.')),
  };
}

const sheet = readAbc(TUNE);
const song = songOf(sheet);

/** The tune with changes, in the pieces it was learned in. */
const changed = (next: Sheet) => songOf(next, cutsAfter(sheet, song.plan, next));

describe('a song that is changed', () => {
  it('keeps everything when nothing that is played is other than before', () => {
    expect(changeOf(song, songOf(sheet))).toBeNull();
    const renamed = songOf({ ...sheet, title: 'Another name', composer: 'Somebody', tempo: 60 });
    expect(changeOf(song, renamed)).toBeNull();
    // Written in another key, but sounding the same.
    expect(changeOf(song, songOf(setKey(sheet, keyWith(-3, 'major'))))).toBeNull();
  });

  it('starts only what has the changed bar in it afresh', () => {
    // The fifth bar gets another note.
    const { known, fresh, left } = after(song, changed(setPitch(sheet, at(4, 1), note('F'))));
    const isIn = (part: string) => {
      const [from, to] = part.split('.')[1]?.split('-').map(Number) ?? [1, 16];
      return from! <= 5 && to! >= 5;
    };
    expect(fresh.length).toBeGreaterThan(5);
    expect(fresh.every(isIn)).toBe(true);
    expect(known.some(isIn)).toBe(false);
    expect(known).toContain('notes.1-2');
    expect(known).toContain('sing.7-8');
    expect(known).toContain('time.9-16');
    expect(fresh).toEqual(expect.arrayContaining(['notes.5-6', 'time.5-8', 'notes.1-16', 'whole']));
    // Nothing is left behind of what was known of the old bar.
    expect(left.length).toBe(known.length);
  });

  it('hears of a change in the first bar of a part and in the last one alike', () => {
    for (const [bar, parts] of [
      [3, ['notes.3-4', 'sing.3-4', 'time.1-4', 'chords.1-4']],
      [4, ['notes.3-4', 'sing.3-4', 'time.1-4', 'chords.1-4']],
      [16, ['notes.15-16', 'time.9-16', 'whole']],
    ] as const) {
      const { fresh } = after(song, changed(setPitch(sheet, at(bar - 1, 0), note('B', 3))));
      expect(fresh, `bar ${bar}`).toEqual(expect.arrayContaining([...parts]));
    }
  });

  it('goes along with its notes when a bar before them is taken out or put in', () => {
    let shorter = sheet;
    for (let i = 0; i < 4; i += 1) shorter = remove(shorter, at(2, 0)).sheet;
    const out = after(song, changed(shorter));
    // What were the bars 5 and 6 are 4 and 5 now, and so on to the end.
    expect(out.known).toEqual(
      expect.arrayContaining(['notes.1-2', 'notes.4-5', 'sing.6-7', 'time.8-15', 'notes.14-15']),
    );
    expect(out.fresh).toEqual(expect.arrayContaining(['notes.3-3', 'whole']));
    const [first, ...rest] = sheet.bars;
    const more = { ...sheet, bars: [{ ...first!, id: 99 }, first!, ...rest] };
    const put = after(song, songOf(more, [2, 4, 6, 8, 10, 12, 14, 16]));
    expect(put.known).toEqual(
      expect.arrayContaining(['notes.2-3', 'notes.4-5', 'sing.8-9', 'notes.16-17']),
    );
  });

  it('takes the chords along with the tune when it moves', () => {
    const bars = sheet.bars.map((bar) => {
      const [first, ...rest] = bar.voices[0]!;
      return { ...bar, voices: [[{ ...first!, chord: 'C' }, ...rest]] };
    });
    const all = { ...sheet, bars };
    const before = songOf(all);
    let next: Sheet = all;
    for (let i = 0; i < 4; i += 1) next = remove(next, at(2, 0)).sheet;
    const { known, fresh } = after(before, songOf(next, cutsAfter(all, before.plan, next)));
    expect(known).toContain('chords.8-15');
    expect(fresh).toEqual(expect.arrayContaining(['chords.1-7', 'chords.1-15']));
  });

  it('keeps the notes of a bar as learned when only their lengths change, but not its time', () => {
    const next = setShape(sheet, at(12, 0), { base: 4, dots: 1 });
    const { known, fresh } = after(song, changed(setShape(next, at(12, 1), { base: 4, dots: 0 })));
    expect(known).toContain('notes.13-14');
    expect(fresh).toEqual(expect.arrayContaining(['time.13-14', 'sing.13-14', 'whole']));
    expect(fresh.some((part) => part.startsWith('notes.'))).toBe(false);
  });

  it('keeps the tune as learned when only a chord letter changes, but not the tune with its chords', () => {
    const bars = sheet.bars.map((bar, b) =>
      b === 2
        ? { ...bar, voices: [[{ ...bar.voices[0]![0]!, chord: 'Em' }, ...bar.voices[0]!.slice(1)]] }
        : bar,
    );
    const { fresh } = after(song, changed({ ...sheet, bars }));
    expect(fresh).toEqual(['chords.1-4', 'chords.1-8', 'chords.1-16']);
  });

  it('keeps every bar behind a new one, though all of them have other numbers now', () => {
    // A bar is put in behind the second one.
    const line = putBarLine(sheet, at(1, 3));
    let pen = { ...line.at, bar: 1, event: 3 };
    let next = line.sheet;
    expect(next).toBe(sheet); // there is a bar line already
    const rest = { ...sheet, bars: sheet.bars.slice(0, 2) };
    for (const letter of ['E', 'D', 'E', 'F'] as const) {
      const more = write({ ...next, bars: next.bars.slice(0, pen.bar + 1) }, pen, {
        pitches: [note(letter)],
        shape: QUARTER,
      });
      [next, pen] = [more.sheet, more.at];
    }
    expect(rest.bars.length).toBe(2);
    next = {
      ...next,
      bars: [...next.bars.slice(0, 2), { ...next.bars[2]!, id: 99 }, ...sheet.bars.slice(2)],
    };
    expect(next.bars.length).toBe(17);
    expect(cutsAfter(sheet, song.plan, next)).toEqual([3, 4, 6, 8, 10, 12, 14, 16]);
    const { known, fresh, learner } = after(song, changed(next));
    const pieces = (list: string[]) => list.filter((part) => part.startsWith('notes.'));
    expect(pieces(known)).toEqual(
      expect.arrayContaining([
        'notes.1-2',
        'notes.4-5',
        'notes.6-7',
        'notes.8-9',
        'notes.10-11',
        'notes.12-13',
        'notes.14-15',
        'notes.16-17',
      ]),
    );
    expect(fresh).toContain('notes.3-3');
    // What was learned about the last two bars is what is now said of them, and not of others.
    const before = learnerOf(learned(song)).get('song.study.notes.15-16')!;
    expect(learner.get('song.study.notes.16-17')).toMatchObject({
      attempts: before.attempts,
      pKnow: before.pKnow,
      id: 'song.study.notes.16-17',
    });
  });

  it('gives back what was learned when the notes come back', () => {
    const wrong = changed(setPitch(sheet, at(4, 1), note('F')));
    const log = learned(song);
    const before = learnerOf(log);
    log.push(event('song-changed', T0 + 1e8, changeOf(song, wrong)));
    expect(learnerOf(log).introduced('song.study.notes.5-6')).toBe(false);
    log.push(event('song-changed', T0 + 2e8, changeOf(wrong, song)));
    const again = learnerOf(log);
    for (const [skill, state] of before.skills) expect(again.get(skill)).toEqual(state);
    expect(again.skills.size).toBe(before.skills.size);
  });

  it('moves the history of a phrase that comes twice to where it is still played', () => {
    const twice = readAbc(`X:1\nM:4/4\nL:1/4\nK:C\nC D E F | G A B c | c B A G | F E D C |
C D E F | G A B c | E E E E | C4 |]\n`);
    const old = songOf(twice);
    expect(old.plan.order).not.toContain('5-6');
    // Each of the two has a history of its own.
    const signs = [...partsOf(songOf(twice, [3, 5, 7])).values()];
    expect(new Set(signs).size).toBe(signs.length);
    const { known, fresh } = after(old, songOf(setPitch(twice, at(0, 0), note('E'))));
    expect(known).toContain('notes.5-6');
    expect(fresh).toContain('notes.1-2');
  });

  it('is told apart from one that is only played in another order', () => {
    const bars = sheet.bars.map((bar, b) => (b === 7 ? { ...bar, closes: true } : bar));
    const { fresh } = after(song, changed({ ...sheet, bars }));
    expect(fresh).toEqual(['whole']);
  });

  it('counts the same after the log has been read again, and takes no notice of a damaged entry', () => {
    const then = changed(setPitch(sheet, at(4, 1), note('F')));
    const log = [...learned(song), event('song-changed', T0 + 1e8, changeOf(song, then))];
    const live = new Learner(scheduler);
    for (const entry of log) live.apply(entry);
    expect([...learnerOf(log).skills]).toEqual([...live.skills]);
    const count = live.skills.size;
    for (const broken of [{}, { song: 3 }, { song: 'study' }, { song: 'other', was: { a: 'b' } }])
      live.apply(event('song-changed', T0 + 2e8, broken));
    expect(live.skills.size).toBe(count);
  });
});

describe('the pieces a changed song is learned in', () => {
  const cuts = (next: Sheet) => cutsAfter(sheet, song.plan, next);
  const usual = [3, 5, 7, 9, 11, 13, 15];

  it('are the ones it was learned in', () => {
    expect(cuts(sheet)).toEqual(usual);
    expect(cuts(setPitch(sheet, at(4, 1), note('F')))).toEqual(usual);
    expect(changed(sheet).plan).toEqual(song.plan);
  });

  it('get longer or shorter where a bar line is put or taken away', () => {
    // Bar 3 in two halves: three bars in that piece, and the later ones move on by one.
    expect(cuts(putBarLine(sheet, at(2, 1)).sheet)).toEqual([3, 6, 8, 10, 12, 14, 16]);
    // Bars 3 and 4 in one.
    expect(cuts(takeBarLine(sheet, 2)!)).toEqual([3, 4, 6, 8, 10, 12, 14]);
  });

  it('close up where a bar goes', () => {
    let next = sheet;
    for (let i = 0; i < 4; i += 1) next = remove(next, at(2, 0)).sheet;
    expect(next.bars.length).toBe(15);
    expect(cuts(next)).toEqual([3, 4, 6, 8, 10, 12, 14]);
  });

  it('are of the usual size where many new bars come', () => {
    const more = {
      ...sheet,
      bars: [...sheet.bars, ...sheet.bars.slice(0, 5).map((bar, i) => ({ ...bar, id: 50 + i }))],
    };
    expect(cuts(more)).toEqual([...usual, 17, 19, 21]);
    const all = { ...sheet, bars: sheet.bars.map((bar) => ({ ...bar, id: bar.id + 100 })) };
    expect(cuts(all)).toEqual(usual);
  });

  it('count from the first full bar where there are notes before it', () => {
    const early = readAbc(
      'X:1\nM:3/4\nL:1/4\nK:G\nD | G A B | c B A | G3 | D3 | G A B | d c B |]\n',
    );
    const plan = songOf(early).plan;
    expect(plan.chunks.filter((c) => c.level === 0).map((c) => c.id)).toEqual([
      '0-2',
      '3-4',
      '5-6',
    ]);
    expect(cutsAfter(early, plan, early)).toEqual([3, 5]);
  });
});

describe('whatever is changed', () => {
  it('every part whose notes are still there is still known, and no other', () => {
    for (let seed = 1; seed <= 40; seed += 1) {
      const roll = dice(seed);
      let now = sheet;
      let mine = song;
      const log = learned(song);
      /** The sign of every part, and whether it has been played. */
      const known = new Set(partsOf(song).values());
      for (let round = 0; round < 4; round += 1) {
        const from = now;
        for (let step = 0; step < 3; step += 1) {
          const bar = Math.floor(roll() * now.bars.length);
          const place = at(bar, Math.floor(roll() * now.bars[bar]!.voices[0]!.length));
          const way = Math.floor(roll() * 5);
          if (way === 0) now = setPitch(now, place, note('CDEFGAB'[Math.floor(roll() * 7)] as 'C'));
          else if (way === 1) now = remove(now, place).sheet;
          else if (way === 2) now = putBarLine(now, place).sheet;
          else if (way === 3) now = takeBarLine(now, bar) ?? now;
          else if (besides(now, place, 1))
            now = write(now, place, { pitches: [note('G')], shape: QUARTER }).sheet;
        }
        const next = songOf(now, cutsAfter(from, mine.plan, now));
        const change = changeOf(mine, next);
        if (change) log.push(event('song-changed', T0 + (round + 1) * 1e8, change));
        const learner = learnerOf(log);
        for (const [part, sign] of partsOf(next))
          expect(learner.introduced(`song.study.${part}`), `seed ${seed}: ${part}`).toBe(
            known.has(sign),
          );
        const count = [...learner.skills.keys()].length;
        expect(count).toBe([...partsOf(next).values()].filter((sign) => known.has(sign)).length);
        mine = next;
      }
    }
  });

  it('a song always has a whole path through it', () => {
    const cut = songOf(sheet, [2, 3, 7, 40, 0]);
    const starts = cut.plan.chunks.filter((c) => c.level === 0).map((c) => c.id);
    expect(starts).toEqual(['1-1', '2-2', '3-6', '7-16']);
    expect(new Catalog([cut]).path('study')!.steps.at(-1)!.chunk.id).toBe('1-16');
  });
});
