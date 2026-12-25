import { describe, expect, it } from 'vitest';
import {
  agreement,
  ENOUGH_OTHERS,
  measured,
  OWN_ANSWERS,
  ownRound,
  paceSays,
  ROUND,
  TRUST,
  turnsFor,
  type Ask,
  type Opening,
  type OwnAnswer,
} from '../src/engine/ear/own';
import { STRAIGHT, SURELY_KEY, SWUNG, type Sound } from '../src/engine/listen/sound';
import type { Listening, TrackVerdicts } from '../src/engine/listen/verdicts';
import { dice } from '../src/engine/random';
import { sound } from './helpers/listener';

/** A song about which nothing can be asked but its pace, and more where it is told. */
const opening = (key: string, told: Partial<Sound> = {}, more: Partial<Opening> = {}): Opening => ({
  key,
  title: `Song ${key}`,
  artist: '',
  by: 'mic',
  sound: sound({ key: null, ...told }),
  tapped: null,
  ...more,
});

/** Songs with these numbers of one thing, all heard the same way. */
const shelf = (of: 'starts' | 'brightness', values: readonly number[]): Opening[] =>
  values.map((value, i) => opening(`s${i}`, { [of]: value }));

const asks = (song: Opening, all: readonly Opening[] = []) =>
  turnsFor(song, [song, ...all]).map(({ ask }) => ask);

describe('ear games with one’s own records: what can be asked', () => {
  const listening = (told: Partial<Listening>): Listening => ({
    at: 0,
    gut: null,
    sureness: null,
    gutAtSeconds: null,
    final: null,
    finalAtSeconds: null,
    tempo: null,
    tonic: null,
    mode: null,
    instruments: [],
    voiceAtSeconds: null,
    service: null,
    note: '',
    ...told,
  });
  const track = (key: string, listenings: Listening[]): TrackVerdicts => ({
    key,
    title: `Song ${key}`,
    artist: 'Nobody',
    source: 'other',
    listenings,
  });

  it('the song heard last comes first, wherever its record stands', () => {
    const heard = (key: string, ...times: number[]) =>
      track(
        key,
        times.map((at) => listening({ at, heard: { by: 'mic', opening: sound({}), whole: null } })),
      );
    // Heard again without being measured: that is no hearing the app could ask about.
    const again = heard('b', 40);
    again.listenings.push(listening({ at: 90 }));
    const all = measured([heard('a', 30), again, heard('c', 10, 50), heard('d', 20)]);
    expect(all.map((one) => one.key)).toEqual(['c', 'b', 'a', 'd']);
  });

  it('about songs whose opening was measured, each by its latest hearing and its latest taps', () => {
    const [early, late] = [sound({ starts: 3 }), sound({ starts: 5 })];
    const found = measured([
      track('never', [listening({})]),
      track('only-the-whole', [
        listening({ heard: { by: 'mic', opening: null, whole: sound({}) } }),
      ]),
      track('twice', [
        listening({
          heard: { by: 'mic', opening: early, whole: null },
          tempo: { bpm: 90, gaps: 8, wobbleMs: 10 },
        }),
        listening({ heard: { by: 'file', opening: late, whole: null } }),
        listening({ tempo: { bpm: 121, gaps: 8, wobbleMs: 10 } }),
        listening({}),
      ]),
      track('no-taps', [listening({ heard: { by: 'mic', opening: early, whole: null } })]),
    ]);
    expect(found).toEqual([
      { key: 'twice', title: 'Song twice', artist: 'Nobody', by: 'file', sound: late, tapped: 121 },
      {
        key: 'no-taps',
        title: 'Song no-taps',
        artist: 'Nobody',
        by: 'mic',
        sound: early,
        tapped: null,
      },
    ]);
  });

  it('the pace always, and the app keeps out of it: half of what it counts could be twice as fast', () => {
    expect(turnsFor(opening('a'), [])).toEqual([{ ask: 'pace', app: null, trust: null }]);
  });

  it('major or minor where a key was found, with how far that can be believed', () => {
    const with_ = (ahead: number) =>
      turnsFor(opening('a', { key: { pc: 7, mode: 'minor', ahead, cents: 0 } }), []).find(
        ({ ask }) => ask === 'mode',
      );
    expect(with_(SURELY_KEY)).toEqual({
      ask: 'mode',
      app: 'minor',
      trust: TRUST.sureMode,
      home: 7,
    });
    expect(with_(SURELY_KEY - 0.001)).toMatchObject({ app: 'minor', trust: TRUST.perhapsMode });
  });

  it('straight or swung, but not where it lies between the two', () => {
    const app = (between: number | null) =>
      turnsFor(opening('a', { between }), []).find(({ ask }) => ask === 'swing')?.app;
    expect(app(0.5)).toBe('straight');
    expect(app(STRAIGHT)).toBe('straight');
    expect(app((STRAIGHT + SWUNG) / 2)).toBeUndefined();
    expect(app(SWUNG)).toBe('swung');
    expect(app(0.67)).toBe('swung');
    expect(app(null)).toBeUndefined();
  });

  it('busier or brighter than the others, where a song stands out and there are enough others', () => {
    const others = shelf('starts', [2, 3, 4, 5, 6, 7, 8]);
    expect(others).toHaveLength(ENOUGH_OTHERS);
    const busy = (value: number, all = others) =>
      turnsFor(opening('a', { starts: value }), all).find(({ ask }) => ask === 'busy');
    expect(busy(9)).toMatchObject({ app: 'busier', value: 9, middle: 5, trust: TRUST.busy });
    expect(busy(1)).toMatchObject({ app: 'calmer', value: 1, middle: 5 });
    // Two of seven beyond it, or fewer: it stands out. Three of seven: it does not.
    expect(busy(6.5)).toMatchObject({ app: 'busier' });
    expect(busy(5.5)).toBeUndefined();
    expect(busy(3.5)).toMatchObject({ app: 'calmer' });
    expect(busy(4.5)).toBeUndefined();
    expect(busy(9, others.slice(1))).toBeUndefined();
    // At the lower edge of the middle half are above it, and only three of ten below.
    expect(busy(5, shelf('starts', [1, 1, 1, 5, 5, 7, 7, 7, 7, 7]))).toMatchObject({
      app: 'calmer',
    });
    expect(busy(5, shelf('starts', [1, 1, 1, 1, 1, 5, 5, 7, 7, 7]))).toMatchObject({
      app: 'busier',
    });
    // Where all others are alike, so is this one.
    expect(
      asks(opening('a', { brightness: 900 }), shelf('brightness', Array(8).fill(900) as number[])),
    ).toEqual(['pace']);

    const bright = turnsFor(
      opening('a', { brightness: 2000 }),
      shelf('brightness', [500, 600, 700, 800, 900, 1000, 1100]),
    ).find(({ ask }) => ask === 'bright');
    // Brightness is measured, not guessed: there is nothing to believe or not.
    expect(bright).toEqual({
      ask: 'bright',
      app: 'brighter',
      trust: null,
      value: 2000,
      middle: 800,
    });
  });

  it('only beside others that were heard the same way, and never beside itself', () => {
    const files = shelf('starts', [2, 3, 4, 5, 6, 7, 8]).map((one): Opening => ({
      ...one,
      by: 'file',
    }));
    expect(asks(opening('a', { starts: 9 }), files)).toEqual(['pace']);
    expect(asks(opening('a', { starts: 9 }, { by: 'file' }), files)).toEqual(['pace', 'busy']);
    const itself = opening('s0', { starts: 9 });
    const seven = shelf('starts', [9, 3, 4, 5, 6, 7, 8]);
    expect(asks(itself, seven)).toEqual(['pace']);
  });

  it('every answer the app can give is one of those that are shown', () => {
    const song = opening('a', {
      key: { pc: 0, mode: 'major', ahead: 0.3, cents: 0 },
      between: 0.66,
      starts: 9,
      brightness: 100,
    });
    const all = shelf('starts', [2, 3, 4, 5, 6, 7, 8]);
    const turns = turnsFor(song, all);
    expect(turns.map(({ ask, app }) => [ask, app])).toEqual([
      ['pace', null],
      ['mode', 'major'],
      ['swing', 'swung'],
      ['busy', 'busier'],
      ['bright', 'darker'],
    ]);
    for (const { ask, app } of turns) if (app) expect(OWN_ANSWERS[ask]).toContain(app);
  });
});

describe('ear games with one’s own records: the pace, by the learner’s own hand', () => {
  it('is right, wrong, or so near to a hundred that either will do', () => {
    expect(paceSays('faster', { bpm: 131 })).toBe('right');
    expect(paceSays('slower', { bpm: 131 })).toBe('wrong');
    expect(paceSays('slower', { bpm: 62 })).toBe('right');
    expect(paceSays('faster', { bpm: 62 })).toBe('wrong');
    for (const bpm of [96.1, 100, 103.9])
      for (const said of ['slower', 'faster']) expect(paceSays(said, { bpm })).toBe('border');
    expect(paceSays('faster', { bpm: 104.1 })).toBe('right');
    expect(paceSays('slower', { bpm: 95.9 })).toBe('right');
  });
});

describe('ear games with one’s own records: a round over several openings', () => {
  /** Songs of which everything can be asked. */
  const rich = Array.from({ length: 12 }, (_, i) =>
    opening(`r${i}`, {
      key: { pc: i, mode: i % 2 ? 'major' : 'minor', ahead: 0.2, cents: 0 },
      between: i % 3 ? 0.5 : 0.67,
      starts: 1 + i,
      brightness: 500 + 100 * i,
    }),
  );

  it('has one question to each song, five at most, and the kinds take turns', () => {
    const all = new Set<Ask>();
    const firsts = new Set<string>();
    const begins = new Set<Ask>();
    for (let seed = 1; seed <= 200; seed += 1) {
      const round = ownRound(rich, rich, dice(seed));
      expect(round).toHaveLength(ROUND);
      expect(new Set(round.map(({ song }) => song.key)).size).toBe(ROUND);
      firsts.add(round[0]!.song.key);
      begins.add(round[0]!.turn.ask);
      const times = new Map<Ask, number>();
      for (const { song, turn } of round) {
        expect(turnsFor(song, rich)).toContainEqual(turn);
        times.set(turn.ask, (times.get(turn.ask) ?? 0) + 1);
        all.add(turn.ask);
      }
      // Songs in the middle of the shelf are asked less, so a kind may come twice, but never a third time.
      expect(Math.max(...times.values())).toBeLessThanOrEqual(2);
    }
    expect([...all].sort()).toEqual(['bright', 'busy', 'mode', 'pace', 'swing']);
    // And any of them may be the first.
    expect(begins).toEqual(all);
    expect(firsts.size).toBe(rich.length);
  });

  it('is as long as there are songs, and nothing at all without any', () => {
    expect(ownRound(rich.slice(0, 2), rich, dice(1))).toHaveLength(2);
    expect(ownRound([], rich, dice(1))).toEqual([]);
  });
});

describe('ear games with one’s own records: how often two ears agree', () => {
  const answer = (said: string, beside: string): OwnAnswer => ({
    day: '2027-03-01',
    song: 'a',
    ask: 'mode',
    said,
    beside,
  });
  it('counts the latest twenty', () => {
    const same = answer('major', 'major');
    const other = answer('major', 'minor');
    expect(agreement([])).toEqual({ of: 0, same: 0 });
    expect(agreement([same, other, same])).toEqual({ of: 3, same: 2 });
    const long = [...Array<OwnAnswer>(10).fill(other), ...Array<OwnAnswer>(20).fill(same)];
    expect(agreement(long)).toEqual({ of: 20, same: 20 });
    expect(agreement([...long, other])).toEqual({ of: 20, same: 19 });
  });
});
