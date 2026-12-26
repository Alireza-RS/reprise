import { afterEach, describe, expect, it } from 'vitest';
import {
  broughtUpToDate,
  DEFAULT_PREFS,
  isDeviceKey,
  partOf,
  rulesFrom,
  shapeFrom,
  type Prefs,
} from '../src/app/prefs';
import {
  differing,
  GROUPS,
  isPreset,
  sameValue,
  SETTINGS,
  settingsOf,
  shownNumber,
  storedNumber,
  usable,
  type Preset,
  type Setting,
  type Slider,
} from '../src/app/settings';
import { lessonById } from '../src/content/lessons';
import { nextPart } from '../src/content/lessons/parts';
import { midiToHz } from '../src/engine/music/pitch';
import { rules, setRules, STANDARD_RULES } from '../src/engine/rules';
import { createScheduler, learnerDay, waitsAhead } from '../src/engine/schedule/scheduler';
import { gradeAnswer, gradeRun } from '../src/engine/session/grade';
import { planSession, USUAL_SHAPE, type SessionPlan } from '../src/engine/session/planner';
import { Catalog } from '../src/engine/skills/catalog';
import { Learner } from '../src/engine/skills/learner';
import { AREAS } from '../src/engine/skills/types';
import { builtInSongs } from '../src/engine/songs/library';
import { judgeRun, windowFor } from '../src/engine/time/match';
import { nextTempo, tempoLadder } from '../src/engine/time/tempo';
import { passageTimeline, patternTimeline } from '../src/engine/time/timeline';
import { RHYTHM_SETS } from '../src/content/rhythms';
import { judgeSung } from '../src/engine/voice/sung';
import type { WithoutPage } from './helpers/settings';
import { lineSungAs, passage } from './helpers/voice';

const rows = GROUPS.flatMap((group) => group.rows);
const presets = rows.filter(isPreset);
const sliders = SETTINGS.filter(
  (s): s is Setting & { control: Slider } => s.control.kind === 'slider',
);
const withThese = (some: Partial<Prefs>): Prefs => ({ ...DEFAULT_PREFS, ...some });

describe('the list of settings', () => {
  it('has a row for everything that can be chosen, and only one', () => {
    const beside = [
      'micOk',
      'songId',
      'resting',
      'voice',
      'timing',
      'quietUntil',
      'soundlessUntil',
      'guitarlessUntil',
      'seeTaste',
      'beat',
      'knownChords',
    ];
    const onPage = SETTINGS.map((s) => s.key);
    expect(new Set(onPage).size).toBe(onPage.length);
    expect([...onPage, ...beside].sort()).toEqual(Object.keys(DEFAULT_PREFS).sort());
  });

  it('says in words what each one does', () => {
    for (const row of [...SETTINGS, ...presets]) {
      expect(row.name.length, row.name).toBeGreaterThan(3);
      expect(row.text, row.name).toMatch(/^[A-Z].*\.$/);
    }
    const names = [...SETTINGS, ...presets].map((row) => row.name);
    expect(new Set(names).size).toBe(names.length);
  });

  it('starts every one at a value that its own control can show', () => {
    expect(usable(withThese({}))).toEqual(DEFAULT_PREFS);
    for (const { key, control } of sliders) {
      const steps = (control.max - control.min) / control.step;
      expect([key, Number.isInteger(Number(steps.toFixed(6)))]).toEqual([key, true]);
      const shown = shownNumber(control, DEFAULT_PREFS[key] as number);
      expect([key, storedNumber(control, shown)]).toEqual([key, DEFAULT_PREFS[key]]);
    }
  });

  it('has buttons for several at once that set only rows beside them, each to a value of its own', () => {
    expect(presets.map((p) => p.id)).toEqual(['pace', 'strictness']);
    for (const preset of presets) {
      const group = GROUPS.find((g) => (g.rows as readonly unknown[]).includes(preset))!;
      const beside = group.rows.filter((r): r is Setting => !isPreset(r)).map((r) => r.key);
      const keys = Object.keys(preset.options[0]!.sets);
      for (const { label, sets } of preset.options) {
        expect([label, Object.keys(sets)]).toEqual([label, keys]);
        expect(usable(withThese(sets))).toEqual(withThese(sets));
      }
      for (const key of keys) expect(beside).toContain(key);
      const all = preset.options.map((option) => JSON.stringify(option.sets));
      expect(new Set(all).size).toBe(all.length);
      // One of them is what the app starts with, so the row never stands on "your own" by itself.
      expect(startsOn(preset)).toHaveLength(1);
    }
    function startsOn(preset: Preset) {
      return preset.options.filter(
        ({ sets }) => differing(withThese({}), withThese(sets)).length === 0,
      );
    }
  });

  it('can say every number of every slider in words that read well', () => {
    for (const { key, control } of sliders) {
      const { min, max, step, phrase } = control;
      if (!phrase) continue;
      for (let i = 0; min + i * step <= max; i += 1) {
        const shown = Number((min + i * step).toFixed(6));
        const said = phrase(shown, withThese({ [key]: storedNumber(control, shown) }));
        expect([key, shown, said]).not.toEqual([
          key,
          shown,
          expect.stringMatching(/NaN|undefined|Infinity| {2}|^\s|\s$|\b1 [a-z]+s\b|\b0 [a-z]+s?\b/),
        ]);
      }
    }
    const say = (key: string, n: number) => {
      const { control } = sliders.find((s) => s.key === key)!;
      return control.phrase!(n, withThese({ [key]: storedNumber(control, n) }));
    };
    expect(say('longestWait', 14)).toBe('2 weeks');
    expect(say('longestWait', 90)).toBe('about 3 months');
    expect(say('longestWait', 365)).toBe('a year');
    expect(say('longestWait', 730)).toBe('2 years');
    expect(say('recall', 97)).toBe('about 3 in 100 forgotten when they come back');
    expect(say('slips', 15)).toBe('up to 1 note in 7');
    expect(say('a4', 440)).toBe('concert pitch');
    expect(say('a4', 466)).toBe('99 hundredths of a key above concert pitch');
    expect(say('firstTempo', 50)).toBe('a tune marked 100 begins at 52');
  });

  it('leaves out rows that would change nothing', () => {
    const shown = (some: Partial<Prefs>) =>
      SETTINGS.filter((s) => s.when?.(withThese(some)) ?? true).map((s) => s.key);
    expect(shown({})).toEqual(SETTINGS.map((s) => s.key));
    const gone = (some: Partial<Prefs>) =>
      SETTINGS.map((s) => s.key).filter((key) => !shown(some).includes(key));
    expect(gone({ newNotes: 0, newPassages: 0, newOthers: 0 })).toEqual(['newRounds']);
    expect(gone({ firstTempo: 100 })).toEqual(['tempoSteps']);
    expect(gone({ scheme: 'light' })).toEqual(['lookDark']);
    expect(gone({ scheme: 'dark' })).toEqual(['lookLight']);
    // Only Folio and Nocturne have a grain. While either can be worn, the row stays.
    expect(gone({ lookLight: 'paper' })).toEqual([]);
    expect(gone({ lookLight: 'paper', lookDark: 'ember' })).toEqual(['grain']);
    expect(gone({ scheme: 'light', lookLight: 'paper' })).toEqual(['lookDark', 'grain']);
  });
});

describe('settings as they are stored', () => {
  it('are brought back into range, and to the starting value where they make no sense', () => {
    const odd = {
      ...DEFAULT_PREFS,
      minutes: 99,
      newNotes: -3,
      recall: 96.6,
      hitWindow: 112,
      clickVolume: 0.523,
      textSize: 'large',
      quickSeconds: NaN,
      midiChannel: 17.2,
      easeOff: 'yes',
      keyNames: 'some',
      noteVoice: null,
      lookLight: 'nocturne',
      lookDark: 'no-such-look',
      areasOff: ['ear', 'juggling', 'keys'],
    } as unknown as Prefs;
    expect(usable(odd)).toMatchObject({
      minutes: 15,
      newNotes: 0,
      recall: 97,
      hitWindow: 110,
      clickVolume: 0.5,
      textSize: 100,
      quickSeconds: 2.5,
      midiChannel: 16,
      easeOff: true,
      keyNames: 'none',
      noteVoice: 'keys',
      lookLight: 'folio',
      lookDark: 'nocturne',
    });
    const { areasOff } = usable(odd);
    expect([...areasOff].sort()).toEqual(['ear', 'keys']);
    expect(areasOff).toEqual(AREAS.filter((area) => areasOff.includes(area)));
    expect(usable({ ...odd, areasOff: 'ear' } as unknown as Prefs).areasOff).toEqual([]);
  });

  it('keep names that this version does not know, and what the app has found out', () => {
    const later = {
      ...DEFAULT_PREFS,
      brandNew: { a: 1 },
      micOk: true,
      songId: 'x',
      timing: { midi: { offset: 4 } },
    };
    expect(usable(later as unknown as Prefs)).toEqual(later);
  });

  it('fall into two halves that make a whole: the device’s, and the learner’s', () => {
    const all = { ...DEFAULT_PREFS, brandNew: 1 } as Partial<Prefs>;
    const [mine, here] = [partOf(all, false), partOf(all, true)];
    expect({ ...mine, ...here }).toEqual(all);
    expect(Object.keys(mine).filter((key) => key in here)).toEqual([]);
    // What the learner has decided travels with the record; what this device can do does not.
    for (const key of [
      'minutes',
      'recall',
      'hitWindow',
      'lookLight',
      'keyNames',
      'voice',
      'singWithin',
      'brandNew',
    ])
      expect([key, isDeviceKey(key)]).toEqual([key, false]);
    for (const key of [
      'midiChannel',
      'timing',
      'loudness',
      'scheme',
      'textSize',
      'areasOff',
      'micOk',
      'quietUntil',
      'soundlessUntil',
      'guitarlessUntil',
      'singWith',
    ])
      expect([key, isDeviceKey(key)]).toEqual([key, true]);
  });

  it('of an earlier version keep a look that was picked, and follow light and dark otherwise', () => {
    const now = (stored: object) => ({ ...DEFAULT_PREFS, ...broughtUpToDate(stored) });
    expect(now({ look: 'ember' })).toMatchObject({
      scheme: 'dark',
      lookDark: 'ember',
      lookLight: 'folio',
    });
    expect(now({ look: 'daylight' })).toMatchObject({
      scheme: 'light',
      lookLight: 'daylight',
      lookDark: 'nocturne',
    });
    expect(now({ look: 'nocturne' })).toMatchObject({ scheme: 'dark', lookDark: 'nocturne' });
    for (const stored of [{}, { look: 'folio' }, { look: 'gone' }, { look: 7 }])
      expect(now(stored)).toMatchObject({ scheme: 'follow', lookLight: 'folio' });
    // Light or dark was one choice for all devices for a while. It is where each of them starts now,
    // and it is not undone by the older one that stays in the record beside it.
    for (const lookMode of ['follow', 'light', 'dark'])
      expect(now({ look: 'ember', lookMode })).toMatchObject({
        scheme: lookMode,
        lookDark: 'nocturne',
      });
    expect(now({ lookMode: 'sideways' }).scheme).toBe('follow');
    // Neither name is taken out of what is stored: another device may still be on that version.
    expect(broughtUpToDate({ look: 'ember', lookMode: 'light' })).toMatchObject({
      look: 'ember',
      lookMode: 'light',
    });
  });

  it('are compared by what they hold', () => {
    const a = withThese({ areasOff: ['ear'], micOk: true });
    expect(differing(a, withThese({ areasOff: ['ear'] }))).toEqual([]);
    expect(differing(a, withThese({ minutes: 9 })).map((s) => s.key)).toEqual([
      'minutes',
      'areasOff',
    ]);
    expect(sameValue(['a', 'b'], ['a', 'b'])).toBe(true);
    expect(sameValue(['a', 'b'], ['b', 'a'])).toBe(false);
    expect(Object.keys(settingsOf(a))).toEqual(SETTINGS.map((s) => s.key));
  });
});

// From here on: does each setting do what its row says?

const songs = builtInSongs();
const catalog = new Catalog(songs);
const usualScheduler = await createScheduler();
const T0 = new Date(2026, 11, 19, 10).getTime();
const DAY = 86_400_000;

let counter = 0;
/** A learner who has answered these, in this order. */
function whoKnows(ids: readonly string[], at = T0, correct = true): Learner {
  const learner = new Learner(usualScheduler, (id) => catalog.bkt(id));
  ids.forEach((skill, i) => {
    const t = at + i * 1000;
    learner.apply({
      id: `s${(counter += 1)}`,
      deviceId: 'test',
      t,
      type: 'attempt',
      data: { skill, correct, grade: correct ? 3 : 1, day: learnerDay(new Date(t)), drill: 'x' },
    });
  });
  return learner;
}
const pairs = (midis: readonly number[]) =>
  midis.flatMap((midi) => [`reading.treble.${midi}`, `keys.treble.${midi}`]);

const FIRST_SONG = 'stepping-stones';
function plan(
  some: Partial<Prefs>,
  { learner = whoKnows([]), at = T0, songId = FIRST_SONG } = {},
): SessionPlan {
  const p = withThese(some);
  return planSession({
    learner,
    catalog,
    now: new Date(at),
    minutes: p.minutes,
    songId,
    can: () => true,
    shape: shapeFrom(p),
  });
}
const by = (p: SessionPlan, reason: string) =>
  p.items.filter((i) => i.reason === reason).map((i) => i.skill);

const rulesBy = (some: Partial<Prefs>) => setRules(rulesFrom(withThese(some)));

/** For every setting that can be checked without a page: that it does what its row says. */
const DOES: Record<WithoutPage, () => void | Promise<void>> = {
  minutes: () => {
    // Three days on, more is due than any session holds.
    const treble = pairs(Array.from({ length: 36 }, (_, i) => 48 + i));
    const learner = whoKnows([...treble, ...treble.map((id) => id.replace('treble', 'bass'))]);
    for (const minutes of [2, 5, 10, 15]) {
      const { seconds } = plan({ minutes }, { learner, at: T0 + 3 * DAY });
      expect(seconds, `${minutes} minutes`).toBeLessThanOrEqual(minutes * 60);
      expect(seconds, `${minutes} minutes`).toBeGreaterThan(minutes * 60 - 30);
    }
  },
  newNotes: () => {
    // This song's first passage has five notes.
    const reads = (newNotes: number) =>
      plan({ minutes: 15, newNotes }, { songId: 'five-finger-walk' }).newSkills.filter((id) =>
        id.startsWith('reading.'),
      ).length;
    expect([0, 1, 2, 3, 4, 5, 8].map(reads)).toEqual([0, 1, 2, 3, 4, 5, 5]);
    // None means none: also not the other half of a note that was begun before.
    const begun = whoKnows(['reading.treble.60'], T0 - DAY / 2);
    expect(plan({ newNotes: 0 }, { learner: begun }).newSkills).toEqual([]);
    expect(plan({ newNotes: 1 }, { learner: begun }).newSkills).toContain('keys.treble.60');
  },
  newPassages: () => {
    const passages = (newPassages: number, learner = whoKnows([])) =>
      plan({ minutes: 15, newPassages }, { learner }).newSkills.filter((id) =>
        id.includes('.notes.'),
      );
    const name = (bars: string) => `song.${FIRST_SONG}.notes.${bars}`;
    expect(passages(0)).toEqual([]);
    expect(passages(1)).toEqual([name('1-2')]);
    expect(passages(2)).toEqual([name('1-2'), name('3-4')]);
    // Bars 1 to 4 are put together from the two before, so they wait until those are known.
    const more = passages(4);
    expect(more.slice(0, 2)).toEqual([name('1-2'), name('3-4')]);
    expect(more).not.toContain(name('1-4'));
    const known = whoKnows([...pairs([60, 62, 64]), name('1-2'), name('3-4')], T0 - DAY);
    expect(passages(1, known)).toEqual([name('1-4')]);
    expect(passages(2, known)[0]).toBe(name('1-4'));
    expect(passages(2, known)).toHaveLength(2);
  },
  newOthers: () => {
    const learner = whoKnows(
      catalog
        .path(FIRST_SONG)!
        .steps.flatMap((s) => [...s.newNotes.flatMap((n) => [n.read, n.find]), s.notes]),
      T0 - DAY,
    );
    const others = (newOthers: number) =>
      plan({ minutes: 15, newOthers }, { learner }).newSkills.filter(
        (id) => !/^(reading|keys|theory)\.|\.notes\./.test(id),
      ).length;
    expect([0, 1, 2, 4].map(others)).toEqual([0, 1, 2, 4]);
  },
  newRounds: () => {
    // Three new notes were met this morning: one session's worth.
    const learner = whoKnows(pairs([60, 62, 64]), T0 - 3_600_000);
    const more = (newRounds: number) =>
      plan({ minutes: 15, newRounds }, { learner, songId: 'five-finger-walk' }).newSkills.filter(
        (id) => id.startsWith('reading.'),
      ).length;
    expect(more(1)).toBe(0);
    expect(more(2)).toBe(2);
  },
  warmUps: () => {
    const learner = whoKnows(pairs([60, 62, 64, 65, 67]));
    const first = (warmUps: number) => {
      const p = plan({ minutes: 15, warmUps }, { learner, at: T0 + 3 * DAY });
      expect(p.items.slice(0, warmUps).every((i) => i.reason === 'warmup')).toBe(true);
      expect(p.reviews).toBe(10); // however many warm up, all of them are gone over
      return by(p, 'warmup').length;
    };
    expect([0, 1, 2, 4].map(first)).toEqual([0, 1, 2, 4]);
  },
  secondLooks: () => {
    const again = (secondLooks: number) =>
      by(plan({ minutes: 15, secondLooks }), 'retry').filter((id) => id === 'reading.treble.60')
        .length;
    expect([0, 1, 2, 3].map(again)).toEqual([0, 1, 2, 3]);
  },
  lessonSeconds: () => {
    const part = (lessonSeconds: number) => {
      const items = plan({ minutes: 15, lessonSeconds }).items.filter((i) => i.reason === 'why');
      expect(items.length).toBe(lessonSeconds === 0 ? 0 : 1);
      return items[0]?.seconds ?? 0;
    };
    const [none, usual, long] = [0, 110, 300].map(part) as [number, number, number];
    expect(none).toBe(0);
    expect(usual).toBeLessThanOrEqual(110);
    expect(long).toBeGreaterThan(usual);
    expect(long).toBeLessThanOrEqual(300);
    // However short, it is one whole step: a thought is not cut in half.
    const shortest = nextPart(lessonById('staff')!, 0, 10);
    expect(shortest.to).toBe(1);
    expect(part(10)).toBe(shortest.seconds);
  },
  recall: async () => {
    const waits = async (recall: number) =>
      waitsAhead(await createScheduler({ retention: recall / 100 }), 5);
    const [low, usual, high] = [await waits(85), await waits(97), await waits(99)];
    expect(usual).toEqual([1, 2, 4, 7, 13]);
    for (let i = 1; i < 5; i += 1) {
      expect(low[i]).toBeGreaterThan(usual[i]!);
      expect(high[i]).toBeLessThan(usual[i]!);
    }
  },
  longestWait: async () => {
    const waits = waitsAhead(await createScheduler({ retention: 0.9, longestWait: 21 }), 8);
    expect(Math.max(...waits)).toBe(21);
    // It only cuts what would be longer: the first review comes when it would have come anyway.
    const uncut = waitsAhead(await createScheduler({ retention: 0.9 }), 8);
    expect(uncut[1]).toBeGreaterThan(21);
    expect(waits[0]).toBe(uncut[0]);
  },
  dayStarts: () => {
    const night = new Date(2026, 11, 20, 2, 30);
    for (const [dayStarts, day] of [
      [4, '2026-12-19'],
      [3, '2026-12-19'],
      [2, '2026-12-20'],
      [0, '2026-12-20'],
    ] as const) {
      rulesBy({ dayStarts });
      expect([dayStarts, learnerDay(night)]).toEqual([dayStarts, day]);
    }
  },
  quickSeconds: () => {
    // Three seconds, from somebody who usually needs one.
    expect(gradeAnswer(true, 3000, 1000)).toBe(2);
    rulesBy({ quickSeconds: 4 });
    expect(gradeAnswer(true, 3000, 1000)).toBe(3);
    expect(gradeAnswer(false, 3000, 1000)).toBe(1);
  },
  slips: () => {
    const three = () => gradeRun(3, 20); // 15 in 100
    expect(three()).toEqual({ correct: true, grade: 2 });
    rulesBy({ slips: 10 });
    expect(three()).toEqual({ correct: false, grade: 1 });
    rulesBy({ slips: 0 });
    expect(gradeRun(1, 100).correct).toBe(false);
    expect(gradeRun(0, 100)).toEqual({ correct: true, grade: 3 });
  },
  hitWindow: () => {
    const slow = [{ ms: 0 }, { ms: 1000 }];
    for (const hitWindow of [40, 70, 110, 200]) {
      rulesBy({ hitWindow });
      expect(windowFor(slow)).toBe(hitWindow);
    }
    // Quick notes narrow it by themselves: here to two fifths of the 125 ms between them.
    expect(windowFor([{ ms: 0 }, { ms: 125 }])).toBe(50);
  },
  evenWithin: () => {
    const { meter, patterns } = RHYTHM_SETS[0]!;
    const timeline = patternTimeline(meter, patterns[0]!, 80);
    // Every other note 25 ms early and 25 ms late: a scatter of 37 ms around the middle.
    const played = timeline.onsets.map((o, i) => ({
      ms: o.ms + (i % 2 ? 25 : -25),
      source: 'pad',
    }));
    const grade = () => judgeRun(timeline, played).grade;
    expect(grade()).toBe(3);
    rulesBy({ evenWithin: 30 });
    expect(grade()).toBe(2);
  },
  countInBars: () => {
    const song = songs.find((s) => s.id === FIRST_SONG)!;
    const { meter, patterns } = RHYTHM_SETS[0]!;
    const beats = () => [
      patternTimeline(meter, patterns[0]!, 80).countInBeats,
      passageTimeline(song.score, 1, 2, 80).countInBeats,
    ];
    expect(beats()).toEqual([4, 4]);
    rulesBy({ countInBars: 3 });
    expect(beats()).toEqual([12, 12]);
  },
  firstTempo: () => {
    expect(tempoLadder(100)[0]).toBe(72);
    rulesBy({ firstTempo: 50 });
    expect(tempoLadder(100)[0]).toBe(52);
    expect(nextTempo(0, 100)).toBe(52);
    rulesBy({ firstTempo: 100 });
    expect(tempoLadder(100)).toEqual([100]);
  },
  tempoSteps: () => {
    for (const tempoSteps of [2, 4, 6]) {
      rulesBy({ tempoSteps });
      expect(tempoLadder(160)).toHaveLength(tempoSteps);
      expect(tempoLadder(160).at(-1)).toBe(160);
    }
  },
  easeOff: () => {
    const [first, second] = tempoLadder(100);
    expect(nextTempo(first!, 100, 2)).toBe(first);
    rulesBy({ easeOff: false });
    expect(nextTempo(first!, 100, 2)).toBe(second);
  },
  singWithin: () => {
    // Four notes: right on it, 40 cents low, 70 cents high, a semitone and a half high.
    const targets = passage(
      [57, 59, 61, 62].map((midi) => [midi, 1]),
      80,
    );
    const offs = [0, -40, 70, 150];
    const line = lineSungAs(targets, { off: (i) => offs[i]! });
    const outcomes = () => judgeSung(line, targets).notes.map((n) => n.outcome);
    expect(outcomes()).toEqual(['right', 'right', 'high', 'high']);
    rulesBy({ singWithin: 20 });
    expect(outcomes()).toEqual(['right', 'low', 'high', 'high']);
    rulesBy({ singWithin: 100 });
    expect(outcomes()).toEqual(['right', 'right', 'right', 'high']);
  },
  a4: () => {
    expect(midiToHz(69)).toBe(440);
    rulesBy({ a4: 415 });
    expect(midiToHz(69)).toBe(415);
    expect(midiToHz(57)).toBeCloseTo(207.5, 6);
  },
};

describe('what each setting does', () => {
  afterEach(() => setRules());

  it('starts with the app as it was built and tested', () => {
    expect(rulesFrom(withThese({}))).toEqual(STANDARD_RULES);
    expect(shapeFrom(withThese({}))).toEqual(USUAL_SHAPE);
    setRules({ slips: 0.3 });
    setRules();
    expect(rules()).toEqual(STANDARD_RULES);
  });

  for (const [key, check] of Object.entries(DOES)) {
    const { name } = SETTINGS.find((s) => s.key === key)!;
    it(`${name} (${key})`, async () => {
      await check();
    });
  }
});
