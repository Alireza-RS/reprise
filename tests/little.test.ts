// The little notes printed small before a big one: heard when a page is played, and neither asked
// for nor counted as mistakes when somebody practises it.

import { describe, expect, it } from 'vitest';
import { handsPassage } from '../src/engine/hands/meet';
import { judgeHands } from '../src/engine/hands/judge';
import { HandsWait } from '../src/engine/hands/wait';
import { readAbc } from '../src/engine/score/abc';
import { littleNotes } from '../src/engine/score/little';
import { parseScore } from '../src/engine/score/score';
import { WaitRun } from '../src/engine/session/waitrun';
import { matchPlayed } from '../src/engine/time/match';
import { passageTimeline } from '../src/engine/time/timeline';
import { asPlayed } from '../src/features/songs/player';

const near = (value: number) => Math.round(value * 1000) / 1000;

describe('when the little notes sound', () => {
  it('is just before their note, and the note before them lets go', () => {
    const { little, moved } = littleNotes([
      { voice: 0, at: 0, dur: 1 },
      { voice: 0, at: 1, dur: 1, little: [64, 65] },
      { voice: 1, at: 0, dur: 2 },
    ]);
    expect(little.map(({ at, dur, midi, of }) => [near(at), near(dur), midi, of])).toEqual([
      [0.86, 0.07, 64, 1],
      [0.93, 0.07, 65, 1],
    ]);
    // The other hand holds on.
    expect([...moved.keys()]).toEqual([0]);
    expect(near(moved.get(0)!.dur)).toBe(0.86);
  });

  it('is on the beat at the very beginning, and their note comes behind them', () => {
    const { little, moved } = littleNotes([{ voice: 0, at: 0, dur: 1, little: [64] }]);
    expect(little[0]!.at).toBe(0);
    expect([near(moved.get(0)!.at), near(moved.get(0)!.dur)]).toEqual([0.07, 0.93]);
  });

  it('takes no more than half of the note before, however many there are', () => {
    const row = Array.from({ length: 18 }, (_, i) => 60 + i);
    const { little } = littleNotes([
      { voice: 0, at: 0, dur: 0.4 },
      { voice: 0, at: 0.4, dur: 1, little: row },
    ]);
    expect(little).toHaveLength(18);
    expect(near(little[0]!.at)).toBe(0.2);
  });
});

const ADORNED = 'X:1\nT:Little\nM:4/4\nL:1/4\nQ:1/4=60\nK:C\nc {e}d {fg}[ce] c | c4 |]';

it('are among what is heard when a page is played, a little softer than their note', () => {
  const { events, marks } = asPlayed(readAbc(ADORNED));
  const plain = asPlayed(readAbc(ADORNED.replace(/\{\w+\}/g, '')));
  expect(events.length - plain.events.length).toBe(3);
  const big = events.findIndex(({ midi }) => midi === 74);
  const little = events.findIndex(
    ({ midi, at }) => midi === 76 && at < events[big]!.at && at > events[big]!.at - 0.1,
  );
  expect(little).toBeGreaterThanOrEqual(0);
  expect(events[little]!.how!.gain!).toBeLessThan(events[big]!.how!.gain!);
  // The page lights up the note that they adorn.
  expect(marks[little]).toEqual(marks[big]);
});

describe('while somebody practises', () => {
  const score = parseScore(ADORNED);

  it('may be played or left out where the app waits', () => {
    const run = new WaitRun(score.melody);
    run.press({ midi: 72, t: 0, source: 'keys' });
    expect(run.press({ midi: 76, t: 500, source: 'keys' })).toEqual({ kind: 'ignored' });
    expect(run.press({ midi: 74, t: 560, source: 'keys' }).kind).toBe('right');
    expect(run.wrong).toEqual([]);
  });

  it('are no mistakes in time, with one hand or two', () => {
    const line = passageTimeline(score, 1, 2, 60);
    const played = line.onsets.map(({ ms, midi }) => ({
      ms,
      midi: midi!,
      source: 'keys' as const,
    }));
    const early = { ms: line.onsets[1]!.ms - 90, midi: 76, source: 'keys' as const };
    const match = matchPlayed(line, [...played, early]);
    expect(match.extras).toEqual([]);
    expect(match.wrongPitch).toEqual([]);

    const { moments, timeline } = handsPassage(score, 1, 2, 60);
    const keys = moments.flatMap(({ ms, notes }) => notes.map(({ midi }) => ({ ms, midi })));
    const little = { ms: moments[1]!.ms - 90, midi: 76 };
    expect(judgeHands(moments, [...keys, little], timeline.lengthMs).extras).toEqual([]);
    const wait = new HandsWait(moments);
    wait.press(72, 0);
    expect(wait.press(76, 900)).toEqual({ kind: 'ignored' });
    expect(wait.wrong).toEqual([]);
  });
});
