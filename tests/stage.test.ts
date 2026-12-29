import { describe, expect, it } from 'vitest';
import type { PiecePart, Sits } from '../src/engine/player/piece';
import {
  keptOf,
  namesOn,
  onStage,
  planOf,
  playersOn,
  saidOf,
  seatsFrom,
  shiftOf,
  wayOf,
  whoIsAt,
} from '../src/engine/player/stage';

// The stage from above: who has a seat on it and where, and what is kept of somebody who was moved.

type Part = Pick<PiecePart, 'id' | 'sits'>;
const part = (id: string, player: string, who: Sits['who'], pan: number, many = false): Part => ({
  id,
  sits: { player, who, pans: [pan], isGroup: many },
});
const ORCHESTRA = [
  part('0', 'Solo violin', 'violin', 0),
  part('1', 'Violin 1', 'violins', -0.42, true),
  part('2', 'Violin 2', 'violins', 0.42, true),
  part('3', 'Viola', 'viola', 0.2, true),
  part('4', 'Cello', 'cello', -0.2, true),
  part('5', 'Flute', 'flute', -0.05),
  part('6', 'Horn', 'horn', -0.25),
  part('7', 'Double bass', 'bass', 0.05, true),
];
const ROOM = { width: 960, height: 480, letters: 12, below: 46 };

describe('the stage', () => {
  it('has a seat for each player, one for both hands of a pianist, and none where somebody plays alone', () => {
    const hands = [part('0', 'Piano', null, 0), part('1', 'Piano', null, 0)];
    expect(playersOn(hands)).toEqual([]);
    const song = [part('2', 'Mandolin (guitar)', 'guitar', 0.1), ...hands, { id: 'words' }];
    expect(playersOn(song).map(({ name, parts }) => [name, parts])).toEqual([
      ['Mandolin', ['2']],
      ['Piano', ['0', '1']],
    ]);
  });

  it('seats an orchestra as it is seated in a hall, and nobody on another', () => {
    const plan = planOf(playersOn(ORCHESTRA), ROOM);
    expect(ORCHESTRA.map((_, i) => saidOf(plan, i))).toEqual([
      'in the middle, in front',
      'far to the left, in front',
      'far to the right, in front',
      'to the right, in front',
      'to the left, in front',
      expect.stringMatching(/^in the middle, (half way|at the) back$/),
      expect.stringMatching(/^to the left, (half way|at the) back$/),
      'in the middle, at the back',
    ]);
    const chairs = plan.chairs.flat();
    chairs.forEach((a, i) =>
      chairs.slice(i + 1).forEach((b) => {
        expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(2 * plan.chair);
      }),
    );
  });

  it('knows whom a finger means, and lets nobody be dragged off it', () => {
    const players = playersOn(ORCHESTRA);
    const plan = planOf(players, ROOM);
    const names = namesOn(plan, players, [], ROOM.width);
    const [flute] = plan.chairs[5]!;
    const near = { x: flute!.x + 12, y: flute!.y };
    expect(whoIsAt(plan, names, new Map(), near, 24)).toBe(5);
    expect(whoIsAt(plan, names, new Map(), { x: 3, y: 3 }, 24)).toBeNull();
    // Once they have gone to the left they are found there.
    const way = onStage(plan, 5, { x: -5000, y: 0 });
    expect(flute!.x + way.x).toBeGreaterThan(plan.middle - plan.half);
    expect(whoIsAt(plan, [], new Map([[5, way]]), { ...near, x: near.x + way.x }, 24)).toBe(5);
    expect(wayOf(plan, shiftOf(plan, way)).x).toBeCloseTo(way.x);
  });

  it('keeps who was moved by their names, and does without what it cannot read', () => {
    const kept = keptOf(ORCHESTRA, new Map([['5', { side: -0.31234, back: 0.2 }]]));
    expect(kept).toEqual({ Flute: [-0.312, 0.2] });
    // (The parts of a song that was changed may be counted in another way.)
    const later = [part('0', 'Flute', 'flute', 0), part('1', 'Oboe', 'oboe', 0.2)];
    expect([...seatsFrom(later, kept)]).toEqual([['0', { side: -0.312, back: 0.2 }]]);
    const broken = { Flute: 'left', Oboe: [null, 1] } as never;
    expect(seatsFrom(later, broken).size).toBe(0);
  });
});
