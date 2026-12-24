import { describe, expect, it } from 'vitest';
import type { PackVinylTrack } from '../src/engine/songs/library';
import {
  emptyListening,
  INSTRUMENTS,
  type Listening,
  type TrackVerdicts,
} from '../src/engine/listen/verdicts';
import { dice } from '../src/engine/random';
import { asUnusual, coins, gapBetween, handful } from '../src/engine/taste/chance';
import {
  compareSongs,
  ENOUGH,
  groupsBy,
  openingAgainstWhole,
  tryModel,
  type Duel,
  type Trial,
} from '../src/engine/taste/judge';
import { FEATURES, judgedSongs, namesIn, soundOf } from '../src/engine/taste/songs';
import { isSameArtist, isSameTitle, yearIn, yearQuestions } from '../src/engine/taste/years';
import { spread, ticks } from '../src/features/taste/Strip';
import {
  byLuckWords,
  comparisonSays,
  duelSays,
  foundIn,
  groupingSays,
  groupSays,
  timesIn,
  trialSays,
  weightOf,
} from '../src/features/taste/words';
import { bell, shelf, song, sound } from './helpers/listener';

const sum = (xs: readonly number[]) => xs.reduce((a, b) => a + b, 0);

describe('how easily chance could have done it', () => {
  it('knows the lady who tasted tea', () => {
    // Eight cups, four with the milk in first. Fisher worked out 1 in 70 for four right guesses.
    const odds = handful(4, 4, 8);
    expect(odds.map((p) => Math.round(p * 70))).toEqual([1, 16, 36, 16, 1]);
    expect(sum(odds)).toBeCloseTo(1, 10);
    // All right and all wrong are equally unusual.
    expect(asUnusual(odds, 4)).toBeCloseTo(2 / 70, 10);
    expect(asUnusual(odds, 3)).toBeCloseTo(34 / 70, 10);
    expect(asUnusual(odds, 2)).toBeCloseTo(1, 10);
  });

  it('knows what cannot be', () => {
    // Three liked songs in all: a handful of five holds at most three of them, and at least one when only four others exist.
    const odds = handful(5, 3, 7);
    expect(odds[0]).toBe(0);
    expect(odds[4]).toBe(0);
    expect(sum(odds)).toBeCloseTo(1, 10);
  });

  it('throws coins', () => {
    expect(coins(2)).toEqual([0.25, 0.5, 0.25].map((p) => expect.closeTo(p, 10) as number));
    // Nine heads or more, or one or fewer, in ten throws: 22 ways in 1,024.
    expect(asUnusual(coins(10), 9)).toBeCloseTo(22 / 1024, 10);
    expect(asUnusual(coins(0), 0)).toBeCloseTo(1, 10);
  });

  it('finds how far two groups lie apart', () => {
    const apart = gapBetween([{ first: [7, 8, 9], second: [1, 2, 3] }])!;
    expect(apart.higher).toBe(1);
    // Of the 20 ways to deal six numbers to two hands of three, two part them as cleanly.
    expect(apart.chance).toBeCloseTo(0.1, 1);
    expect(gapBetween([{ first: [1, 2, 3], second: [7, 8, 9] }])!.higher).toBeCloseTo(0, 10);
    // 3 beats 2 and not 5; 5 beats 2 and equals 5, which counts half.
    expect(gapBetween([{ first: [3, 5], second: [5, 2] }])!.higher).toBeCloseTo(2.5 / 4, 10);
    expect(gapBetween([{ first: [4, 4, 4], second: [4, 4] }])).toEqual({ higher: 0.5, chance: 1 });
    expect(gapBetween([{ first: [], second: [1] }])).toBeNull();
    expect(gapBetween([])).toBeNull();
  });

  it('compares all songs, whatever record they are on', () => {
    // The same numbers in one bunch or in three: just as far apart.
    const [first, second] = [
      [5, 9, 2, 7],
      [1, 6, 3],
    ];
    const one = gapBetween([{ first, second }])!;
    const three = gapBetween([
      { first: [5, 9], second: [] },
      { first: [2], second: [1, 6] },
      { first: [7], second: [3] },
    ])!;
    expect(three.higher).toBeCloseTo(one.higher, 10);
    const beaten = first.flatMap((x) => second.map((y) => (x > y ? 1 : 0) as number));
    expect(one.higher).toBeCloseTo(sum(beaten) / 12, 10);
  });

  it('takes ten songs of one record for one witness, where the record explains it', () => {
    const some = (from: number, n: number) => Array.from({ length: n }, (_, i) => from + i);
    // One record is bright and liked, the other is dull and not. That is two witnesses, not twenty.
    const two = gapBetween([
      { first: some(100, 10), second: [] },
      { first: [], second: some(1, 10) },
    ])!;
    expect(two.higher).toBe(1);
    expect(two.chance).toBeGreaterThan(0.4);
    // The same twenty songs, mixed on two records: now every song speaks for itself.
    const mixed = gapBetween([
      { first: some(100, 5), second: some(1, 5) },
      { first: some(105, 5), second: some(6, 5) },
    ])!;
    expect(mixed.higher).toBe(1);
    expect(mixed.chance).toBeLessThan(0.01);
    // Eight records that all say the same are worth as much as eight coins that all fall the same way.
    const eight = Array.from({ length: 8 }, (_, i) =>
      i % 2 === 0 ? { first: [100 + i], second: [] } : { first: [], second: [i] },
    );
    expect(gapBetween(eight)!.chance).toBeCloseTo(2 / 256, 2);
  });

  it('cries wolf about as seldom as it says, also where records are liked as a whole', () => {
    const claims = (isByRecord: boolean) => {
      const roll = dice(5);
      let below = 0;
      for (let i = 0; i < 300; i += 1) {
        const bunches = Array.from({ length: 8 }, () => {
          const [tone, taste] = [bell(roll) * 2, roll()];
          const bunch = { first: [] as number[], second: [] as number[] };
          for (let song = 0; song < 6; song += 1) {
            const liked = isByRecord ? taste < 0.6 : roll() < 0.6;
            bunch[liked ? 'first' : 'second'].push(tone + bell(roll));
          }
          return bunch;
        });
        if ((gapBetween(bunches, i, 300)?.chance ?? 1) <= 0.1) below += 1;
      }
      return below;
    };
    // Thirty of the three hundred are expected.
    for (const isByRecord of [false, true]) {
      expect(claims(isByRecord), `by record: ${isByRecord}`).toBeGreaterThan(15);
      expect(claims(isByRecord), `by record: ${isByRecord}`).toBeLessThan(46);
    }
  });
});

describe('what is known of the songs', () => {
  const listed = (told: Partial<PackVinylTrack>): PackVinylTrack => ({
    record: 1,
    side: 'A',
    track: 1,
    title: 'A song',
    writers: '',
    artist: 'Somebody',
    label: 'unheard',
    dagger: false,
    ...told,
  });
  const heardAt = (at: number, told: Partial<Listening>): Listening => ({
    ...emptyListening(at),
    ...told,
  });
  const track = (key: string, listenings: Listening[]): TrackVerdicts => ({
    key,
    title: `Track ${key}`,
    artist: 'Somebody else',
    source: 'other',
    listenings,
  });

  it('takes the names of songwriters apart', () => {
    expect(namesIn('Gilbert & Sullivan')).toEqual(['Gilbert', 'Sullivan']);
    expect(namesIn('Gilbert, Sullivan; arr. Bach')).toEqual(['Gilbert', 'Sullivan', 'Bach']);
    expect(namesIn('Words: Gilbert / Music: Sullivan')).toEqual(['Gilbert', 'Sullivan']);
    expect(namesIn('Trad.')).toEqual([]);
    expect(namesIn('Traditional and Holst')).toEqual(['Holst']);
    // A name that only begins like one of those words stays whole.
    expect(namesIn('Arrand and Musicant')).toEqual(['Arrand', 'Musicant']);
    expect(namesIn('')).toEqual([]);
  });

  it('goes by the mark on the list, and otherwise by the first listening with both answers', () => {
    const list = [
      listed({ track: 1, label: 'liked' }),
      listed({ track: 2, label: 'not_liked' }),
      listed({ track: 3 }),
      listed({ track: 4 }),
      listed({ track: 5, label: 'aside' }),
    ];
    const played = [
      // The mark on the list was there first.
      track('1A1', [heardAt(1, { gut: 'not', final: 'not_liked' })]),
      track('1A3', [
        heardAt(1, { gut: 'like', final: 'liked' }),
        heardAt(2, { gut: 'not', final: 'not_liked' }),
      ]),
      track('1A5', [heardAt(1, { gut: 'like', final: 'liked' })]),
      track('own', [heardAt(1, { final: 'not_liked' })]),
      track('open', [heardAt(1, { gut: 'like' })]),
    ];
    const songs = judgedSongs(list, played);
    expect(songs.map((s) => [s.key, s.isLiked])).toEqual([
      ['1A1', true],
      ['1A2', false],
      ['1A3', true],
      ['own', false],
    ]);
    // A song of its own has no record to share anything with.
    expect(songs[0]!.record).toBe(songs[1]!.record);
    expect(songs[3]!.recordTitle).toBe('');
    expect(songs[3]!.record).not.toBe(songs[0]!.record);
    expect(songs[3]!.dagger).toBeNull();
    expect(songs[0]!.recordTitle).toBe('Record 1');
  });

  it('puts songs that were typed in on the record they were said to be on', () => {
    const on = (key: string, album?: string) => ({
      ...track(key, [heardAt(1, { final: 'liked' })]),
      ...(album === undefined ? {} : { album }),
    });
    const songs = judgedSongs(
      [],
      [on('a', 'Blue Harbour '), on('b', 'blue harbour'), on('c', ' '), on('d')],
    );
    expect(songs[0]!.record).toBe(songs[1]!.record);
    expect(songs[0]!.recordTitle).toBe('Blue Harbour');
    expect(new Set(songs.map((s) => s.record)).size).toBe(3);
    expect(songs.slice(2).map((s) => s.recordTitle)).toEqual(['', '']);
  });

  it('knows a year where one was found', () => {
    const list = [listed({ track: 1, label: 'liked' }), listed({ track: 2, label: 'liked' })];
    const years = [
      { key: '1A1', year: 1961, askedAt: 1 },
      { key: '1A2', year: null, askedAt: 1 },
    ];
    expect(judgedSongs(list, [], years).map((s) => s.year)).toEqual([1961, null]);
    expect(judgedSongs(list, []).map((s) => s.year)).toEqual([null, null]);
  });

  it('gathers what was heard in all listenings', () => {
    const [mic, file, later] = [
      { by: 'mic', opening: sound({ bpm: 80 }), whole: null },
      { by: 'file', opening: null, whole: sound({ bpm: 90 }) },
      { by: 'mic', opening: sound({ bpm: 100 }), whole: null },
    ] as const;
    const [one] = judgedSongs(
      [],
      [
        track('x', [
          heardAt(1, {
            final: 'liked',
            tempo: { bpm: 72, gaps: 8, wobbleMs: 10 },
            mode: 'minor',
            instruments: ['piano'],
            heard: mic,
          }),
          heardAt(2, { heard: file, mode: 'unsure', voiceAtSeconds: 12 }),
          heardAt(3, { heard: later }),
        ]),
      ],
    );
    expect(soundOf(one!, 'mic', 'opening')?.tempo?.bpm).toBe(100);
    expect(soundOf(one!, 'file', 'whole')?.tempo?.bpm).toBe(90);
    expect(soundOf(one!, 'file', 'opening')).toBeNull();
    expect(one!.ear).toEqual({
      tempo: { bpm: 72, gaps: 8, wobbleMs: 10 },
      mode: 'minor',
      instruments: ['piano'],
      voiceAtSeconds: 12,
    });
  });

  it('believes the ear before its own count, and says nothing where it is not sure', () => {
    const of = (
      id: string,
      one: Parameters<typeof song>[0],
      measured: ReturnType<typeof sound> | null,
    ) => FEATURES.find((f) => f.id === id)!.of(song(one), measured);
    const ear = { tempo: null, mode: null, instruments: [], voiceAtSeconds: null };
    const tapped = { bpm: 60, gaps: 8, wobbleMs: 10 };
    expect(of('tempo', { key: 'a', ear: { ...ear, tempo: tapped } }, sound({ bpm: 120 }))).toBe(60);
    expect(of('tempo', { key: 'a' }, sound({ bpm: 120 }))).toBe(120);
    expect(of('tempo', { key: 'a' }, null)).toBeNull();
    const minor = { pc: 0, mode: 'minor', cents: 0 } as const;
    expect(of('mode', { key: 'a' }, sound({ key: { ...minor, ahead: 0.2 } }))).toBe(0);
    expect(of('mode', { key: 'a' }, sound({ key: { ...minor, ahead: 0.05 } }))).toBeNull();
    expect(
      of(
        'mode',
        { key: 'a', ear: { ...ear, mode: 'major' } },
        sound({ key: { ...minor, ahead: 0.2 } }),
      ),
    ).toBe(1);
    expect(of('swung', { key: 'a' }, sound({ between: 0.66 }))).toBe(1);
    expect(of('swung', { key: 'a' }, sound({ between: 0.5 }))).toBe(0);
    expect(of('swung', { key: 'a' }, sound({ between: 0.585 }))).toBeNull();
    expect(of('swung', { key: 'a' }, sound())).toBeNull();
    // No beat at all is as far from plain as can be. Nothing measured says nothing.
    expect(of('plain', { key: 'a' }, { ...sound(), tempo: null })).toBe(0);
    expect(of('plain', { key: 'a' }, null)).toBeNull();
    // Without a single tick nobody was asked.
    expect(of('with piano', { key: 'a' }, null)).toBeNull();
    expect(of('with piano', { key: 'a', ear: { ...ear, instruments: ['drums'] } }, null)).toBe(0);
    expect(of('with drums', { key: 'a', ear: { ...ear, instruments: ['drums'] } }, null)).toBe(1);
    // A count of nothing would be endlessly far below every other count.
    expect(of('starts', { key: 'a' }, sound({ starts: 0 }))).toBeNull();
    expect(of('starts', { key: 'a' }, sound({ starts: 0.2 }))).toBe(0.2);
    expect(of('brightness', { key: 'a' }, sound({ brightness: 0 }))).toBeNull();
    expect(of('dagger', { key: 'a' }, null)).toBeNull();
    expect(of('dagger', { key: 'a', dagger: true }, null)).toBe(1);
  });

  it('says every number in words', () => {
    expect(FEATURES.map((f) => f.id)).toHaveLength(new Set(FEATURES.map((f) => f.id)).size);
    const by = new Map(FEATURES.map((f) => [f.id, f]));
    for (const [id, name, value, said] of [
      ['tempo', 'Tempo', 119.6, '120 beats a minute'],
      ['starts', 'Busyness', 3.14, '3.1 a second'],
      ['brightness', 'Brightness', 1234, '1230 Hz'],
      ['year', 'When it came out', 1961, '1961'],
      ['mode', 'Major or minor', 1, 'major'],
      ['range', 'Swing of the loudness', 21.4, '21 decibels'],
      ['plain', 'How plain the beat is', 0.634, '63 of 100'],
      ['swung', 'Swung or straight', 0, 'straight'],
      ['voice', 'When the voice comes in', 12.4, '12 seconds'],
      ['dagger', 'Made over from mono', 0, 'without the dagger'],
      ...INSTRUMENTS.map(
        (one) => [`with ${one}`, one[0]!.toUpperCase() + one.slice(1), 1, `with ${one}`] as const,
      ),
    ] as const) {
      expect(by.get(id)?.say(value), id).toBe(said);
      expect(by.get(id)?.name).toBe(name);
      by.delete(id);
    }
    expect([...by.keys()]).toEqual([]);
  });

  it('knows which numbers are compared by how many times one is the other', () => {
    const those = (is: (f: (typeof FEATURES)[number]) => unknown) =>
      FEATURES.filter(is).map((f) => f.id);
    expect(those((f) => f.isTimes)).toEqual(['tempo', 'starts', 'brightness']);
    expect(those((f) => f.isYear)).toEqual(['year']);
    expect(FEATURES.filter((f) => f.per).map((f) => [f.id, f.per])).toEqual([['plain', 100]]);
  });
});

describe('likes by record, singer and songwriter', () => {
  const on = (record: string, isLiked: boolean, i: number, more = {}) =>
    song({ key: `${record}${i}`, record, recordTitle: record, isLiked, ...more });
  const many = (record: string, liked: number, not: number) => [
    ...Array.from({ length: liked }, (_, i) => on(record, true, i)),
    ...Array.from({ length: not }, (_, i) => on(record, false, liked + i)),
  ];

  it('finds the record that stands out, and says how easily luck would do the same', () => {
    const songs = [...many('one', 10, 0), ...many('two', 5, 5), ...many('three', 0, 10)];
    const found = groupsBy(songs, 'record')!;
    expect(found.groups.map((g) => [g.name, g.liked, g.songs.length])).toEqual([
      ['one', 10, 10],
      ['three', 0, 10],
      ['two', 5, 10],
    ]);
    expect(found.chance).toBeLessThan(0.002);
    // The first record: C(15,10) ways out of C(30,10), and as many for the other end.
    expect(found.groups[0]!.chance).toBeCloseTo((2 * 3003) / 30_045_015, 6);
    // Three such groups were looked at, each as likely to do it.
    expect(found.groups[0]!.byLuck).toBeCloseTo((3 * 2 * 3003) / 30_045_015, 6);
    expect(found.groups[2]!.chance).toBeCloseTo(1, 6);
    expect(found.groups[2]!.byLuck).toBeCloseTo(3, 6);
  });

  it('is not impressed by small groups', () => {
    const songs = many('box', 20, 10).map((s, i) => ({ ...s, artist: `Singer ${i >> 1}` }));
    const found = groupsBy(songs, 'artist')!;
    expect(found.groups).toHaveLength(15);
    // Two of two liked happens to nearly half of all pairs: C(20,2) of C(30,2).
    const both = found.groups.find((g) => g.liked === 2)!;
    expect(both.chance).toBeGreaterThan(0.4);
    expect(both.byLuck).toBeGreaterThan(5);
  });

  it('counts a song for each of its writers, once, and leaves out who wrote only one', () => {
    const songs = [
      on('box', true, 1, { writers: ['A', 'B'] }),
      on('box', true, 2, { writers: ['A', 'A'] }),
      on('box', false, 3, { writers: ['B', 'C'] }),
      on('box', false, 4, { writers: [] }),
    ];
    const found = groupsBy(songs, 'writer')!;
    expect(found.groups.map((g) => [g.name, g.liked, g.songs.length]).sort()).toEqual([
      ['A', 2, 2],
      ['B', 1, 2],
    ]);
  });

  it('works out exactly enough how easily luck makes the same', () => {
    // Four liked songs on one record and four others on another: 2 of the 70 ways to deal them.
    const parted = groupsBy([...many('one', 4, 0), ...many('two', 0, 4)], 'record')!;
    expect(parted.chance).toBeGreaterThan(0.019);
    expect(parted.chance).toBeLessThan(0.039);
    // One of the two has one liked song more than the other: that is as even as five can be.
    const even = groupsBy([...many('one', 3, 1), ...many('two', 2, 2)], 'record')!;
    expect(even.chance).toBeCloseTo(1, 5);
  });

  it('sees a singer who is liked less than the rest, too', () => {
    // Three singers with four songs each, none of them liked, among songs by people with one song, all of them liked.
    const songs = [
      ...Array.from({ length: 12 }, (_, i) =>
        on('box', false, i, { artist: `Singer ${Math.floor(i / 4)}` }),
      ),
      ...Array.from({ length: 24 }, (_, i) => on('box', true, 12 + i, { artist: `Guest ${i}` })),
    ];
    const found = groupsBy(songs, 'artist')!;
    expect(found.groups).toHaveLength(3);
    expect(found.chance).toBeLessThan(0.001);
  });

  it('has nothing to say about one record, or where every song is liked', () => {
    expect(groupsBy(many('one', 5, 5), 'record')).toBeNull();
    expect(groupsBy([...many('one', 5, 0), ...many('two', 5, 0)], 'record')).toBeNull();
    expect(groupsBy([], 'writer')).toBeNull();
    // Songs that came without a record are no record.
    expect(groupsBy([...many('', 5, 5), ...many('one', 5, 5)], 'record')).toBeNull();
  });
});

describe('liked songs beside the others', () => {
  it('finds the difference that is there, and puts it first', () => {
    const songs = shelf(3, {
      records: 6,
      songsEach: 8,
      ofTheRecord: 0,
      likes: ({ brightness }) => -brightness,
    });
    const found = compareSongs(songs, 'mic', 'opening');
    expect(found[0]!.feature.id).toBe('brightness');
    expect(found[0]!.gap.higher).toBeLessThan(0.1);
    expect(found[0]!.byLuck).toBeLessThan(0.02);
    expect(found[0]!.middle.liked).toBeLessThan(found[0]!.middle.not);
    expect(found[0]!.liked.length + found[0]!.not.length).toBe(48);
    // Seven things are known from the sound; swing was never heard here, and the ear said nothing.
    expect(found.map((c) => c.feature.id).sort()).toEqual(
      ['brightness', 'mode', 'plain', 'range', 'starts', 'tempo'].sort(),
    );
    for (const c of found) expect(c.byLuck).toBeCloseTo(c.gap.chance * found.length, 10);
  });

  it('counts yes and no by their share', () => {
    const songs = Array.from({ length: 8 }, (_, i) =>
      song({ key: String(i), isLiked: i < 4, dagger: i < 4 }),
    );
    const [only] = compareSongs(songs, null, 'whole');
    expect(only!.feature.id).toBe('dagger');
    expect(only!.gap).toEqual({ higher: 1, chance: expect.closeTo(2 / 70, 1) as number });
    expect(only!.middle).toEqual({ liked: 1, not: 0 });
  });

  it('needs four songs on each side, and something that differs', () => {
    const some = (liked: number, not: number, dagger: (i: number) => boolean) =>
      Array.from({ length: liked + not }, (_, i) =>
        song({ key: String(i), isLiked: i < liked, dagger: dagger(i) }),
      );
    expect(
      compareSongs(
        some(4, 4, (i) => i % 2 === 0),
        null,
        'whole',
      ),
    ).toHaveLength(1);
    expect(
      compareSongs(
        some(9, 3, (i) => i % 2 === 0),
        null,
        'whole',
      ),
    ).toHaveLength(0);
    expect(
      compareSongs(
        some(6, 6, () => true),
        null,
        'whole',
      ),
    ).toHaveLength(0);
  });
});

describe('a model that is only believed on records it has not seen', () => {
  const tasteForSound = {
    records: 8,
    songsEach: 8,
    ofTheRecord: 0.3,
    likes: (x: { tempo: number; brightness: number }) => 0.6 - 1.2 * x.tempo - 1.2 * x.brightness,
  };

  it('foretells the verdicts of somebody whose taste lies in the sound', () => {
    const songs = shelf(11, tasteForSound);
    const trial = tryModel(songs, 'mic', 'opening', 'records')!;
    expect(trial.guesses).toHaveLength(64);
    expect(new Set(trial.guesses.map((g) => g.song.key)).size).toBe(64);
    expect(trial.lazy).toBe(
      Math.max(songs.filter((s) => s.isLiked).length, songs.filter((s) => !s.isLiked).length),
    );
    expect(trial.right).toBeGreaterThan(trial.lazy + 8);
    expect(trial.order.higher).toBeGreaterThan(0.85);
    expect(trial.against.chance).toBeLessThan(0.05);
    expect(trial.against.model - trial.against.lazy).toBe(trial.right - trial.lazy);
    const weight = (id: string) => trial.weights[trial.features.findIndex((f) => f.id === id)]!;
    expect(weight('tempo')).toBeLessThan(-0.5);
    expect(weight('brightness')).toBeLessThan(-0.5);
  });

  it('is not fooled by verdicts that hang on the record alone', () => {
    // Every record has a sound of its own, and is liked or not as a whole, for reasons nobody can hear.
    let [seen, unseen] = [0, 0];
    for (let seed = 0; seed < 12; seed += 1) {
      const roll = dice(seed + 100);
      const verdict = Array.from({ length: 8 }, (_, i) => (i % 2 === 0) as boolean).sort(
        () => roll() - 0.5,
      );
      const songs = shelf(seed, {
        records: 8,
        songsEach: 8,
        ofTheRecord: 0.9,
        likes: ({ record }) => (verdict[record] ? 1 : -1),
      });
      seen += tryModel(songs, 'mic', 'whole', 'fifths')!.order.higher / 12;
      unseen += tryModel(songs, 'mic', 'whole', 'records')!.order.higher / 12;
    }
    // Hiding single songs, it seems to know a lot. Hiding whole records shows that it had only recognised them.
    expect(seen).toBeGreaterThan(0.75);
    expect(unseen).toBeLessThan(0.6);
  });

  it('claims nothing about somebody who throws a coin', () => {
    let claims = 0;
    for (let seed = 0; seed < 40; seed += 1) {
      const roll = dice(seed + 500);
      const songs = shelf(seed + 40, { ...tasteForSound, likes: () => roll() - 0.4 });
      const trial = tryModel(songs, 'mic', 'opening', 'records')!;
      if (trial.right > trial.lazy && trial.against.chance < 0.05) claims += 1;
    }
    expect(claims).toBeLessThanOrEqual(2);
  });

  it('asks for enough songs of each verdict, and uses one thing for every five of the rarer one', () => {
    const songs = shelf(11, tasteForSound);
    const [liked, not] = [songs.filter((s) => s.isLiked), songs.filter((s) => !s.isLiked)];
    expect(
      tryModel([...liked, ...not.slice(0, ENOUGH - 1)], 'mic', 'opening', 'records'),
    ).toBeNull();
    expect(
      tryModel([...liked, ...not.slice(0, ENOUGH)], 'mic', 'opening', 'records'),
    ).not.toBeNull();
    const few = tryModel([...liked, ...not.slice(0, 14)], 'mic', 'opening', 'records')!;
    // The first two in the fixed order, whatever they turn out to be worth.
    expect(few.features.map((f) => f.id)).toEqual(['tempo', 'starts']);
    expect(tryModel(songs, 'file', 'opening', 'records')).toBeNull();
    // All on one record: there is no other record to learn from.
    const one = songs.map((s) => ({ ...s, record: '1' }));
    expect(tryModel(one, 'mic', 'opening', 'records')).toBeNull();
    expect(tryModel(one, 'mic', 'opening', 'fifths')).not.toBeNull();
    // Two are enough: what it learns on one it is asked about on the other.
    const two = songs.map((s, i) => ({ ...s, record: String(i % 2) }));
    expect(tryModel(two, 'mic', 'opening', 'records')!.guesses).toHaveLength(64);
    // Songs without a record are dealt into heaps instead.
    const alone = songs.map((s) => ({ ...s, record: `alone ${s.key}`, recordTitle: '' }));
    expect(tryModel(alone, 'mic', 'opening', 'records')!.guesses).toHaveLength(64);
  });

  it('uses what is yes or no as well, where enough songs have it and enough do not', () => {
    // Major is liked, minor is not, and now and then it is the other way round.
    const songs = shelf(17, { ...tasteForSound, likes: () => 0 }).map((s, i) => ({
      ...s,
      isLiked: (s.heard.mic!.opening!.key!.mode === 'major') === (i % 9 !== 0),
    }));
    const trial = tryModel(songs, 'mic', 'opening', 'records')!;
    expect(trial.features.map((f) => f.id).slice(0, 4)).toEqual([
      'tempo',
      'starts',
      'brightness',
      'mode',
    ]);
    expect(trial.weights[3]).toBeGreaterThan(1);
    expect(trial.right).toBeGreaterThan(trial.lazy + 8);

    const withMinor = (count: number) => {
      const some = songs.map((s, i) => ({
        ...s,
        ear: { ...s.ear, mode: i < count ? ('minor' as const) : ('major' as const) },
      }));
      return tryModel(some, 'mic', 'opening', 'records')!.features.some((f) => f.id === 'mode');
    };
    expect([3, 4, 60, 61].map(withMinor)).toEqual([false, true, true, false]);
  });

  it('leaves out what is the same for every song, and what is known of too few', () => {
    const songs = shelf(11, tasteForSound);
    const ids = (some: typeof songs) =>
      tryModel(some, 'mic', 'opening', 'records')!.features.map((f) => f.id);
    expect(ids(songs)).toContain('starts');
    const same = songs.map((s) => ({
      ...s,
      heard: { mic: { ...s.heard.mic!, opening: { ...s.heard.mic!.opening!, starts: 3 } } },
    }));
    expect(ids(same)).not.toContain('starts');
    const dated = (count: number) =>
      songs.map((s, i) => ({ ...s, year: i < count ? 1950 + i : null }));
    // Two thirds of the sixty-four are forty-three.
    expect(ids(dated(43))).toContain('year');
    expect(ids(dated(42))).not.toContain('year');
  });

  it('guesses a song before it sees the verdict', () => {
    const songs = shelf(11, tasteForSound);
    const before = tryModel(songs, 'mic', 'opening', 'records')!;
    // Turning one record's verdicts round changes nothing in what is guessed about that record.
    const turned = songs.map((s) => (s.record === '3' ? { ...s, isLiked: !s.isLiked } : s));
    const after = tryModel(turned, 'mic', 'opening', 'records')!;
    const about = (trial: typeof before, record: string) =>
      trial.guesses.filter((g) => g.song.record === record).map((g) => g.chance);
    expect(about(after, '3')).toEqual(about(before, '3'));
    expect(about(after, '4')).not.toEqual(about(before, '4'));
  });

  it('sets fifteen seconds against the whole song, with nothing but the sound', () => {
    const songs = shelf(11, tasteForSound).map((s) => ({
      ...s,
      // An ear that knew the verdict would make both look perfect.
      ear: { ...s.ear, instruments: s.isLiked ? ['piano'] : ['drums'] },
      dagger: s.isLiked,
    }));
    const { opening, whole, onlyRight } = openingAgainstWhole(songs, 'mic')!;
    expect(opening.features.map((f) => f.id)).toEqual(whole.features.map((f) => f.id));
    expect(opening.features.every((f) => f.from === 'sound')).toBe(true);
    expect(opening.guesses.map((g) => g.song.key)).toEqual(whole.guesses.map((g) => g.song.key));
    expect(whole.order.higher).toBeGreaterThan(0.85);
    expect(opening.order.higher).toBeGreaterThan(0.8);
    // Where just one of the two is right, it is counted for that one.
    const right = (trial: Trial) =>
      trial.guesses.map((guess) => guess.chance >= 0.5 === guess.song.isLiked);
    const [a, b] = [right(opening), right(whole)];
    const only = { opening: 0, whole: 0 };
    a.forEach((is, i) => {
      if (is && !b[i]) only.opening += 1;
      if (!is && b[i]) only.whole += 1;
    });
    expect(only.opening + only.whole).toBeGreaterThan(0);
    expect(onlyRight).toEqual({
      ...only,
      chance: asUnusual(coins(only.opening + only.whole), only.opening),
    });
    const without = songs.map((s) => ({
      ...s,
      heard: { mic: { ...s.heard.mic!, opening: null } },
    }));
    expect(openingAgainstWhole(without, 'mic')).toBeNull();
  });
});

describe('the year in which a song came out', () => {
  const by = (...credits: [name: string, joined?: string][]) =>
    credits.map(([name, joinphrase = '']) => ({ name, joinphrase }));
  const recording = (title: string, date: unknown, credits = by(['Ada Vale'])) => ({
    title,
    'first-release-date': date,
    'artist-credit': credits,
  });

  it('asks for the words as they stand, then for any of them', () => {
    const [exact, loose] = yearQuestions(
      'Don’t "Go" (from the film Harbour)',
      'Ada Vale & The Lamps',
    ).map((url) => new URL(url));
    expect(exact!.origin + exact!.pathname).toBe('https://musicbrainz.org/ws/2/recording');
    expect(exact!.searchParams.get('query')).toBe(
      'recording:"Don’t Go" AND artist:"Ada Vale & The Lamps"',
    );
    expect(exact!.searchParams.get('fmt')).toBe('json');
    // Every word stands in quotes, so that none is taken for a command of the search.
    expect(loose!.searchParams.get('query')).toBe(
      'recording:("Don’t" "Go") AND artist:("Ada" "Vale" "&" "The" "Lamps")',
    );
  });

  it('knows a title in another spelling, and does not take one song for another', () => {
    expect(isSameTitle('The Falling Rain', 'Fallin’ Rain')).toBe(true);
    expect(isSameTitle('Blue Lamp (from “Harbour”)', 'Blue Lamp')).toBe(true);
    expect(isSameTitle('Medley: Blue Lamp / Red Lamp', 'Blue Lamp/Red Lamp')).toBe(true);
    expect(isSameTitle('Blue Lamp', 'Blue Lamp Boogie')).toBe(false);
    expect(isSameTitle('Blue Lamp Boogie', 'Blue Lamp')).toBe(false);
    // Short words have to be right: one letter makes another word of them.
    expect(isSameTitle('My Man', 'My Mam')).toBe(false);
    // A title that is nothing but small words is taken as it stands.
    expect(isSameTitle('With a Her', 'Of the His')).toBe(false);
    expect(isSameTitle('With Her', 'With Her')).toBe(true);
    // Nor is everything lost that stands in brackets.
    expect(isSameTitle('(Again)', 'Again')).toBe(true);
  });

  it('knows a singer who is named with a band, a partner or an orchestra', () => {
    expect(isSameArtist('Ada Vale', 'Ada Vale with the Otto Lind Orchestra')).toBe(true);
    expect(isSameArtist('Ada Vale and The Lamps', 'Ada Vale')).toBe(true);
    expect(isSameArtist('The Lamps', 'Lamps')).toBe(true);
    expect(isSameArtist('Ada Vale', 'Ada Stone')).toBe(false);
    expect(isSameArtist('', 'Ada Vale')).toBe(false);
  });

  it('takes the earliest of those that fit', () => {
    const answer = {
      recordings: [
        recording('Blue Lamp', '1983-05-01'),
        recording('Blue Lamp', '1961'),
        recording('Blue Lamp (live)', '1964-01'),
        // Another song, another singer, a date that is not one, none at all.
        recording('Red Lamp', '1950'),
        recording('Blue Lamp', '1932', by(['Bruno Hart'])),
        recording('Blue Lamp', '0061'),
        recording('Blue Lamp', ''),
        recording('Blue Lamp', undefined),
        null,
        { title: 'Blue Lamp', 'first-release-date': '1940' },
      ],
    };
    expect(yearIn(answer, 'Blue Lamp', 'Ada Vale')).toBe(1961);
    expect(yearIn(answer, 'Blue Lamp', 'Bruno Hart')).toBe(1932);
    expect(yearIn(answer, 'Green Lamp', 'Ada Vale')).toBeNull();
    const two = by(['Bruno Hart', ' & '], ['Ada Vale']);
    expect(yearIn({ recordings: [recording('Duet', '1970', two)] }, 'Duet', 'Ada Vale')).toBe(1970);
    // Some name two people and do not say how they belong together.
    const loose = by(['Bruno Hart'], ['Ada Vale']);
    expect(yearIn({ recordings: [recording('Duet', '1970', loose)] }, 'Duet', 'Ada Vale')).toBe(
      1970,
    );
    // No record was on sale before 1890.
    const old = { recordings: [recording('Blue Lamp', '1889'), recording('Blue Lamp', '1890')] };
    expect(yearIn(old, 'Blue Lamp', 'Ada Vale')).toBe(1890);
  });

  it('makes nothing of an answer of another kind', () => {
    for (const answer of [null, {}, [], 'no', { recordings: 'none' }, { recordings: [1, null] }])
      expect(yearIn(answer, 'Blue Lamp', 'Ada Vale')).toBeNull();
  });
});

describe('how the findings are said', () => {
  it('counts out of ten, a hundred or a thousand', () => {
    expect(
      [0.0004, 0.0006, 0.0094, 0.01, 0.043, 0.099, 0.1, 0.31, 0.94, 0.96, 1].map(timesIn),
    ).toEqual([
      'less than once in 1,000 times',
      'about once in 1,000 times',
      'about 9 times in 1,000',
      'about once in 100 times',
      'about 4 times in 100',
      'about 10 times in 100',
      'about once in 10 times',
      'about 3 times in 10',
      'about 9 times in 10',
      'nearly every time',
      'nearly every time',
    ]);
  });

  it('calls a finding clear only where luck hardly makes one like it among all', () => {
    expect([0, 0.049, 0.05, 0.49, 0.5, 3].map(weightOf)).toEqual([
      'clear',
      'clear',
      'lead',
      'lead',
      'nothing',
      'nothing',
    ]);
    expect(byLuckWords(0.04, 9, 'records')).toBe(
      'Among 9 records, luck hardly ever turns up one like this.',
    );
    expect(byLuckWords(0.31, 9, 'records')).toBe(
      'Among 9 records, luck turns up 0.3 like this on average.',
    );
    expect(byLuckWords(2.7, 9, 'records')).toBe(
      'Among 9 records, luck turns up 3 like this on average.',
    );
  });

  it('says what a record has of liked songs', () => {
    const group = (liked: number, of: number) => ({
      name: 'Blue Harbour',
      liked,
      songs: Array.from({ length: of }, (_, i) => song({ key: String(i) })),
      chance: 1,
      byLuck: 1,
    });
    expect(groupSays(group(5, 5))).toBe('Blue Harbour: you like all 5.');
    expect(groupSays(group(0, 5))).toBe('Blue Harbour: you like none of 5.');
    expect(groupSays(group(2, 5))).toBe('Blue Harbour: you like 2 of 5.');
    expect(groupingSays('writer', { groups: [], chance: 0.02 })).toBe(
      'Your likes go by who wrote it. If your verdicts were dealt out at random, they would be as uneven about 2 times in 100.',
    );
    expect(groupingSays('record', { groups: [], chance: 0.3 })).toMatch(
      /^No sign that your likes go by the record\. .* about 3 times in 10\.$/,
    );
  });

  it('says which way the liked ones lie, and not when it is a toss-up', () => {
    const tempo = FEATURES.find((f) => f.id === 'tempo')!;
    const one = (higher: number) =>
      comparisonSays({
        feature: tempo,
        liked: [],
        not: [],
        middle: { liked: 1, not: 1 },
        gap: { higher, chance: 0.5 },
        byLuck: 1,
      });
    expect(one(0.74)).toMatch(/the liked one is faster 74 times in 100\.$/);
    expect(one(0.26)).toMatch(/the liked one is slower 74 times in 100\.$/);
    expect(one(0.52)).toMatch(/the liked one is as often faster as slower\.$/);
    expect(one(0.47)).toMatch(/slower 53 times in 100\.$/);
    const strings = FEATURES.find((f) => f.id === 'with strings')!;
    const marks = (...values: number[]) =>
      values.map((value) => ({ song: song({ key: 'x' }), value }));
    expect(
      comparisonSays({
        feature: strings,
        liked: marks(1, 1, 0),
        not: marks(0, 0, 1, 0),
        middle: { liked: 2 / 3, not: 1 / 4 },
        gap: { higher: 0.7, chance: 0.5 },
        byLuck: 1,
      }),
    ).toBe('Of the 3 songs you like, 2 have strings. Of the 4 others, 1.');
  });

  it('believes a model only where it beats the lazy guess by more than luck', () => {
    const trial = (told: Partial<Trial>): Trial => ({
      features: [],
      weights: [],
      guesses: Array.from({ length: 60 }, (_, i) => ({
        song: song({ key: String(i), isLiked: i < 40 }),
        chance: 0.5,
        lean: 0,
      })),
      right: 50,
      lazy: 40,
      order: { higher: 0.8, chance: 0.001 },
      against: { model: 14, lazy: 4, chance: 0.03 },
      ...told,
    });
    expect(foundIn(trial({}))).toBe('verdicts');
    expect(trialSays(trial({}))).toBe(
      'It foretold 50 of 60 verdicts. Saying “liked” every time is right for 40. So it has found something of your taste in the sound.',
    );
    // Ahead, but no further than two coins would be apart.
    const close = trial({ right: 42, against: { model: 6, lazy: 4, chance: 0.75 } });
    expect(foundIn(close)).toBe('leaning');
    expect(trialSays(close)).toMatch(
      /ahead by too little to mean much\. Still, it leans the right way: .* right order 80 times in 100\.$/,
    );
    // Clearly behind the lazy guess is no find either.
    const behind = trial({
      right: 30,
      against: { model: 4, lazy: 14, chance: 0.03 },
      order: { higher: 0.4, chance: 0.01 },
    });
    expect(foundIn(behind)).toBe('nothing');
    expect(trialSays(behind)).toMatch(/of no use yet\. It has found nothing in the sound/);
    const mostlyNot = trial({
      guesses: trial({}).guesses.map((g, i) => ({
        ...g,
        song: song({ key: String(i), isLiked: i < 20 }),
      })),
    });
    expect(trialSays(mostlyNot)).toContain('Saying “not liked” every time');
  });

  it('compares the opening with the whole song only where one of them says anything', () => {
    const trial = (higher: number) =>
      ({
        guesses: [],
        right: 0,
        lazy: 1,
        order: { higher, chance: higher > 0.6 ? 0.01 : 0.6 },
        against: { model: 0, lazy: 1, chance: 1 },
      }) as unknown as Trial;
    const duel = (opening: number, whole: number, onlyRight: Duel['onlyRight']) =>
      duelSays({ opening: trial(opening), whole: trial(whole), onlyRight });
    const clearly = { opening: 2, whole: 14, chance: 0.004 };
    expect(duel(0.5, 0.52, clearly)).toMatch(/^Neither foretells/);
    expect(duel(0.7, 0.8, { opening: 5, whole: 6, chance: 1 })).toMatch(/no more than luck/);
    expect(duel(0.5, 0.8, clearly)).toBe('For the app the whole song says more than its opening.');
    expect(duel(0.8, 0.5, { opening: 14, whole: 2, chance: 0.004 })).toBe(
      'For the app the opening says more than the whole song.',
    );
  });
});

describe('the marks', () => {
  it('puts round numbers under them, and not too many', () => {
    expect(ticks(62, 151, 4)).toEqual([75, 100, 125, 150]);
    expect(ticks(62, 151, 2)).toEqual([100, 150]);
    expect(ticks(1948, 1980, 6)).toEqual([1950, 1960, 1970, 1980]);
    expect(ticks(0.21, 0.69, 5)).toEqual([0.3, 0.4, 0.5, 0.6]);
    expect(ticks(2, 4, 4)).toEqual([2, 2.5, 3, 3.5, 4]);
    expect(ticks(5, 5)).toEqual([5]);
    for (let i = 1; i < 60; i += 1) {
      const some = ticks(i * 1.7, i * 1.7 + 0.31 * i ** 1.5, 5);
      expect(some.length, `${i}`).toBeGreaterThan(1);
      expect(some.length, `${i}`).toBeLessThan(8);
    }
  });

  it('steps aside so that no mark hides another, for as long as there is room', () => {
    expect(spread([0, 20, 40], 8)).toEqual([0, 0, 0]);
    expect(spread([0, 3, 6, 9], 8)).toEqual([0, -1, 1, 0]);
    // In whatever order they come.
    expect(spread([9, 0, 6, 3], 8)).toEqual([0, 0, 1, -1]);
    expect(spread([5, 5, 5, 5, 5], 8).sort()).toEqual([-1, -2, 0, 1, 2].sort());
    const crowd = spread(new Array<number>(9).fill(5), 8);
    expect(crowd).toHaveLength(9);
    expect(Math.max(...crowd.map(Math.abs))).toBe(2);
  });
});
