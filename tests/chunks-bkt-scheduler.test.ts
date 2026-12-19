import { describe, expect, it } from 'vitest';
import { parseScore } from '../src/engine/score/score';
import { chunkLabel, chunkPrerequisites, planChunks } from '../src/engine/score/chunks';
import {
  BKT_DEFAULT,
  bktPosterior,
  bktPredictCorrect,
  bktUpdate,
  guessForOptions,
} from '../src/engine/skills/bkt';
import {
  createScheduler,
  daysBetween,
  learnerDay,
  type CardState,
  type Grade,
  type Scheduler,
} from '../src/engine/schedule/scheduler';

// An original 16-bar study in the shape A B A C, written for these tests.
const ABAC = `X:1
T:Sixteen-bar study
M:4/4
L:1/4
Q:1/4=100
K:C
C D E C | E G G2 | F E D C | D2 D2 |
E E F G | G F E D | C C D E | E2 D2 |
C D E C | E G G2 | F E D C | D2 D2 |
E E F G | G F E D | C D E D | C4 |]
`;

describe('chunk planning', () => {
  it('teaches two bars at a time and chains them, skipping repeated bars', () => {
    const plan = planChunks(parseScore(ABAC));
    expect(plan.leafBars).toBe(2);
    expect(plan.rootId).toBe('1-16');
    // Bars 9 to 12 repeat bars 1 to 4, and bars 13 to 14 repeat bars 5 to 6.
    expect(plan.order).toEqual(['1-2', '3-4', '1-4', '5-6', '7-8', '5-8', '1-8', '15-16', '1-16']);
    const dup = plan.chunks.find((c) => c.id === '9-12')!;
    expect(dup.duplicateOf).toBe('1-4');
    expect(plan.chunks.find((c) => c.id === '13-14')!.duplicateOf).toBe('5-6');
  });

  it('gives the order the plan lists for a tune shaped A B A C with a new last phrase', () => {
    const abc = ABAC.replace(
      'E E F G | G F E D | C D E D | C4 |]',
      'G G F F | E E D D | C D E D | C4 |]',
    );
    const plan = planChunks(parseScore(abc));
    expect(plan.order).toEqual([
      '1-2',
      '3-4',
      '1-4',
      '5-6',
      '7-8',
      '5-8',
      '1-8',
      '13-14',
      '15-16',
      '13-16',
      '1-16',
    ]);
  });

  it('knows what each piece rests on', () => {
    const plan = planChunks(parseScore(ABAC));
    expect(chunkPrerequisites(plan, '1-4')).toEqual(['1-2', '3-4']);
    expect(chunkPrerequisites(plan, '1-8')).toEqual(['1-4', '5-8']);
    expect(chunkPrerequisites(plan, '1-2')).toEqual([]);
    // 9-16 is not taught on its own, so the whole tune rests on what is under it.
    expect(chunkPrerequisites(plan, '1-16')).toEqual(['1-8', '1-4', '5-6', '15-16']);
  });

  it('handles a pickup bar, odd lengths and very short tunes', () => {
    const pickup = planChunks(
      parseScore(
        'X:1\nM:3/4\nL:1/4\nK:G\nD | G A B | c B A | G3 | D3 | G A B | d c B | A3 | G3 |]\n',
      ),
    );
    expect(pickup.chunks[0]!.fromBar).toBe(0);
    expect(pickup.order[0]).toBe('0-2');
    expect(pickup.rootId).toBe('0-8');
    const six = planChunks(
      parseScore(
        'X:1\nM:4/4\nL:1/4\nK:C\nC D E F | G A G F | E D C D | E F G A | G F E D | C4 |]\n',
      ),
    );
    expect(six.order).toEqual(['1-2', '3-4', '1-4', '5-6', '1-6']);
    const tiny = planChunks(parseScore('X:1\nM:4/4\nL:1/4\nK:C\nC D E F | G4 |]\n'));
    expect(tiny.order).toEqual(['1-2']);
    expect(tiny.rootId).toBe('1-2');
  });

  it('takes longer pieces when bars hold few notes, shorter when they hold many', () => {
    const sparse = planChunks(
      parseScore('X:1\nM:4/4\nL:1/4\nK:C\nC4 | D4 | E4 | F4 | G4 | A4 | B4 | c4 |]\n'),
    );
    expect(sparse.leafBars).toBe(4);
    expect(sparse.order).toEqual(['1-4', '5-8', '1-8']);
    const busy = planChunks(
      parseScore('X:1\nM:4/4\nL:1/8\nK:C\nCDEF GABc | cBAG FEDC | CEGc CEGc | cGEC cGEC |]\n'),
    );
    expect(busy.leafBars).toBe(1);
    expect(busy.order[0]).toBe('1-1');
  });

  it('labels pieces in words', () => {
    expect(chunkLabel({ fromBar: 1, toBar: 4 })).toBe('bars 1 to 4');
    expect(chunkLabel({ fromBar: 3, toBar: 3 })).toBe('bar 3');
    expect(chunkLabel({ fromBar: 0, toBar: 2 })).toBe('the pickup to bar 2');
  });
});

describe('knowledge tracing', () => {
  it("reproduces the plan's worked example", () => {
    // Guess 25%, slip 10%, learn 10%, starting from a 95% belief.
    const afterOneMiss = bktUpdate(0.95, false, BKT_DEFAULT);
    expect(Math.round(afterOneMiss * 100)).toBe(75);
    const thenRight = bktUpdate(afterOneMiss, true, BKT_DEFAULT);
    expect(Math.round(thenRight * 100)).toBe(92);
    const secondMiss = bktUpdate(afterOneMiss, false, BKT_DEFAULT);
    expect(Math.round(secondMiss * 100)).toBe(35);
  });

  it('applies Bayes rule and then the chance of learning', () => {
    const posterior = bktPosterior(0.5, false, BKT_DEFAULT);
    expect(posterior).toBeCloseTo((0.5 * 0.1) / (0.5 * 0.1 + 0.5 * 0.75), 12);
    expect(bktUpdate(0.5, false, BKT_DEFAULT)).toBeCloseTo(posterior + (1 - posterior) * 0.1, 12);
    expect(bktUpdate(0.3, true)).toBeGreaterThan(0.3);
    expect(bktUpdate(0.9, false)).toBeLessThan(0.9);
  });

  it('stays inside 0..1 and climbs with a run of right answers', () => {
    let p = 0.3;
    for (let i = 0; i < 6; i++) p = bktUpdate(p, true);
    expect(p).toBeGreaterThan(0.95);
    expect(p).toBeLessThanOrEqual(1);
    expect(bktUpdate(0, false)).toBeGreaterThanOrEqual(0);
    expect(bktUpdate(1, true)).toBe(1);
    expect(bktPredictCorrect(1)).toBeCloseTo(0.9);
    expect(bktPredictCorrect(0)).toBeCloseTo(0.25);
    expect(guessForOptions(4)).toBe(0.25);
    expect(guessForOptions(5)).toBe(0.2);
  });
});

describe('scheduler', () => {
  const start = new Date('2026-12-19T18:00:00');
  const DAY = 86_400_000;

  /** One session a day at the same hour: the day on which each review falls. */
  function reviewDays(
    s: Scheduler,
    grades: (day: number, n: number) => Grade,
    count: number,
  ): number[] {
    let card: CardState = s.newCard(start);
    let now = start;
    const days: number[] = [];
    for (let n = 0; n < count; n++) {
      const day = Math.round((now.getTime() - start.getTime()) / DAY);
      days.push(day);
      card = s.review(card, grades(day, n), now);
      let next = new Date(now.getTime());
      do {
        next = new Date(next.getTime() + DAY);
      } while (!s.isDue(card, next));
      now = next;
    }
    return days;
  }

  it('brings a skill back on days 1, 3, 7, 14, 27 and 49 at 97% recall', async () => {
    const s = await createScheduler();
    expect(s.retention).toBe(0.97);
    expect(reviewDays(s, () => 3, 8)).toEqual([0, 1, 3, 7, 14, 27, 49, 86]);
  });

  it('would wait five days at the library default of 90%, which is why the app does not use it', async () => {
    const s = await createScheduler({ retention: 0.9 });
    expect(reviewDays(s, () => 3, 4)).toEqual([0, 5, 32, 127]);
  });

  it('pulls the reviews in close again after a miss', async () => {
    const s = await createScheduler();
    const days = reviewDays(s, (day) => (day === 7 ? 1 : 3), 8);
    expect(days.slice(0, 4)).toEqual([0, 1, 3, 7]);
    // After the miss on day 7 the next reviews come daily or nearly so.
    expect(days[4]).toBe(8);
    expect(days[5]! - days[4]!).toBeLessThanOrEqual(2);
  });

  it('predicts recall that falls with time and is about 97% when a review falls due', async () => {
    const s = await createScheduler();
    let card = s.newCard(start);
    expect(s.recall(card, start)).toBe(0);
    card = s.review(card, 3, start);
    card = s.review(card, 3, new Date(start.getTime() + DAY));
    const justAfter = s.recall(card, new Date(start.getTime() + DAY + 60_000));
    const atDue = s.recall(card, new Date(card.dueAt));
    const muchLater = s.recall(card, new Date(start.getTime() + 60 * DAY));
    expect(justAfter).toBeGreaterThan(0.99);
    expect(atDue).toBeGreaterThan(0.96);
    expect(atDue).toBeLessThan(0.98);
    expect(muchLater).toBeLessThan(atDue);
    expect(muchLater).toBeGreaterThan(0);
  });

  it('does not change the card it is given', async () => {
    const s = await createScheduler();
    const card = s.newCard(start);
    const copy = JSON.stringify(card);
    s.review(card, 3, start);
    expect(JSON.stringify(card)).toBe(copy);
  });

  it('starts the practice day at four in the morning', () => {
    expect(learnerDay(new Date(2026, 11, 19, 18, 0))).toBe('2026-12-19');
    expect(learnerDay(new Date(2026, 11, 20, 1, 30))).toBe('2026-12-19');
    expect(learnerDay(new Date(2026, 11, 20, 4, 0))).toBe('2026-12-20');
    expect(learnerDay(new Date(2027, 0, 1, 2, 0))).toBe('2026-12-31');
    expect(daysBetween('2026-12-19', '2026-12-21')).toBe(2);
    expect(daysBetween('2026-12-31', '2027-01-01')).toBe(1);
    expect(daysBetween('2026-12-19', '2026-12-19')).toBe(0);
  });
});
