import { describe, expect, it } from 'vitest';
import {
  balanceOf,
  endOf,
  gameFor,
  inTurn,
  PACE,
  type Game,
  type GameId,
  type Piece,
  type Question,
  type Sounding,
} from '../src/engine/ear/games';
import { CLOSE, GROOVES, judgeTaps, makeGroove, TAPS } from '../src/engine/ear/groove';
import { HOMES, makeHome, nearest, placeInKey, sungOut } from '../src/engine/ear/home';
import { mainChord, makePhrase, type MainChord } from '../src/engine/ear/phrase';
import {
  endOfRound,
  levelFor,
  questionsFor,
  Round,
  SLIPS,
  throughByLuck,
} from '../src/engine/ear/round';
import { noteWeights, rankKeys } from '../src/engine/listen/keyfind';
import { dice } from '../src/engine/random';
import { EAR_SKILLS } from '../src/engine/skills/catalog';
import { apartWords, roundWords, WORDS } from '../src/features/ear/words';
import { wordsOf } from './helpers/words';

type Note = Extract<Sounding, { dur: number }>;
const notesOf = (piece: Piece) => piece.filter((one): one is Note => 'dur' in one);
const clicksOf = (piece: Piece) => piece.filter((one) => 'click' in one);
const keysOf = ({ midi }: Note) => (typeof midi === 'number' ? [midi] : [...midi]);
const single = (note: Note) => {
  expect(keysOf(note)).toHaveLength(1);
  return keysOf(note)[0]!;
};

/** Every kind of game with the settings it is played with. */
const PLAYED: readonly [GameId, Record<string, unknown>][] = [
  ['higher', {}],
  ['step-jump', {}],
  ['interval', { set: [2, 4, 7, 12] }],
  ['interval', { set: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] }],
  ['mode', {}],
  ['meter', {}],
  ['pace', {}],
  ['swing', {}],
  ['bright', {}],
  ['busy', {}],
];

/** So many questions of every answer at every level. */
const EACH = 60;

function everyQuestion(
  game: Game,
  look: (question: Question, level: number, answer: string) => void,
): void {
  for (let level = 1; level <= game.levels; level += 1)
    for (const answer of game.answers) {
      const roll = dice(level * 1000 + Number.parseInt(answer, 36));
      for (let i = 0; i < EACH; i += 1) {
        const question = game.make(level, answer, roll);
        expect(question.right).toBe(answer);
        look(question, level, answer);
      }
    }
}

/** How far apart things come that come again and again. */
function gaps(moments: readonly number[]): number[] {
  return moments.slice(1).map((t, i) => t - moments[i]!);
}

describe('ear games: the right answer can be worked out from what sounds', () => {
  const game = (id: GameId, more: Record<string, unknown> = {}) => gameFor({ game: id, ...more })!;

  it('higher or lower: the higher note is the one with more vibrations, and they come closer from level to level', () => {
    const apart: number[] = [];
    everyQuestion(game('higher'), ({ piece }, level, answer) => {
      const [first, second] = notesOf(piece).map(single);
      expect(second! > first! ? 'second' : 'first').toBe(answer);
      const far = Math.abs(second! - first!);
      apart[level] = Math.max(apart[level] ?? 0, far);
      if (level > 1) expect(far).toBeLessThan(apart[level - 1]!);
    });
    expect(apart.slice(1)).toEqual([12, 5, 2, 0.5, 0.25, 0.125]);
  });

  it('step or jump: at most two keys to the neighbour in the scale, three or more to any other', () => {
    const jumps: number[][] = [];
    everyQuestion(game('step-jump'), ({ piece, was }, level, answer) => {
      const [a, b] = notesOf(piece).slice(-2).map(single);
      const far = Math.abs(b! - a!);
      expect(far <= 2 ? 'step' : 'jump').toBe(answer);
      expect(far).toBeGreaterThan(0);
      expect([was.first, was.second]).toEqual([a, b]);
      if (answer === 'jump') (jumps[level] ??= []).push(far);
      expect(notesOf(piece)).toHaveLength(level === 4 ? 5 : 2);
    });
    // At the third level nothing but thirds, the smallest jumps there are.
    expect(new Set(jumps[3])).toEqual(new Set([3, 4]));
    expect(Math.min(...jumps[1]!)).toBeGreaterThanOrEqual(6);
    expect(Math.max(...jumps[1]!)).toBe(12);
  });

  it('a distance: as many keys as the answer says, up or down or both notes at once', () => {
    for (const set of [
      [2, 4, 7, 12],
      [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
    ]) {
      const ways = new Set<string>();
      everyQuestion(game('interval', { set }), ({ piece }, level, answer) => {
        const notes = notesOf(piece);
        const [a, b] = level === 3 ? keysOf(notes[0]!) : notes.map(single);
        expect(Math.abs(b! - a!)).toBe(Number(answer));
        expect(notes).toHaveLength(level === 3 ? 1 : 2);
        ways.add(`${level} ${b! > a! ? 'up' : 'down'}`);
      });
      expect([...ways].sort()).toEqual(['1 up', '2 down', '2 up', '3 up']);
    }
  });

  it('major or minor: four keys from the home note to its third, or three', () => {
    everyQuestion(game('mode'), ({ piece, was }, level, answer) => {
      const heard = new Set(
        notesOf(piece)
          .flatMap(keysOf)
          .map((m) => (((m - was.home!) % 12) + 12) % 12),
      );
      expect(was.third! - was.home!).toBe(answer === 'major' ? 4 : 3);
      expect(was.otherThird! - was.home!).toBe(answer === 'major' ? 3 : 4);
      if (level <= 3) expect(heard).toEqual(new Set([0, answer === 'major' ? 4 : 3, 7]));
      // Over several chords the key finder has to agree.
      const [best] = rankKeys(
        noteWeights(
          notesOf(piece).flatMap((n) => keysOf(n).map((midi) => ({ midi, length: n.dur }))),
        ),
      );
      expect(best).toMatchObject({ mode: answer });
      if (level === 5) expect(notesOf(piece).every((n) => typeof n.midi === 'number')).toBe(true);
    });
  });

  it('chords in any position: the lowest note is not always the home note', () => {
    const lowest = new Set<number>();
    everyQuestion(game('mode'), ({ piece, was }, level) => {
      if (level === 3) lowest.add((Math.min(...notesOf(piece).flatMap(keysOf)) - was.home!) % 12);
    });
    expect([...lowest].sort((a, b) => a - b)).toEqual([0, 3, 4, 7]);
  });

  it('three or four: what marks the first beat comes round every three beats, or every four', () => {
    everyQuestion(game('meter'), ({ piece, was }, level, answer) => {
      const notes = notesOf(piece);
      const beat = 60 / was.bpm!;
      const onBeat = (n: Note) => Math.round(n.at / beat);
      notes.forEach((n) => expect(n.at / beat).toBeCloseTo(onBeat(n), 9));
      const chords = notes.filter((n) => typeof n.midi !== 'number');
      const marks =
        level === 1
          ? notes.filter((n) => typeof n.midi === 'number')
          : level === 2
            ? chords.filter((n) => n.gain! > 0.4)
            : // Only a change of chord is left: every chord that differs from the one before it.
              chords.filter((n, i) => i === 0 || String(n.midi) !== String(chords[i - 1]!.midi));
      const firsts = marks.map(onBeat).filter((i) => i < 12);
      expect(new Set(gaps(firsts))).toEqual(new Set([Number(answer)]));
      expect(firsts[0]).toBe(0);
      if (level === 3) expect(new Set(chords.slice(0, -1).map((n) => n.gain)).size).toBe(1);
      // It comes home at the end, to the chord it set out from.
      const names = (n: Note) => new Set(keysOf(n).map((midi) => midi % 12));
      expect(names(chords.at(-1)!)).toEqual(names(chords[0]!));
      // And no low note runs into the next one.
      const low = notes.filter((n) => n.voice === 'pluck');
      low.slice(1).forEach((n, i) => expect(low[i]!.at + low[i]!.dur).toBeLessThan(n.at));
      // As long either way.
      expect(Math.max(...notes.map(onBeat))).toBe(12);
    });
  });

  it('slower or faster than 100: the clicks say it, and come closer to it from level to level', () => {
    const near: number[] = [];
    everyQuestion(game('pace'), ({ piece, was }, level, answer) => {
      const beat = gaps(clicksOf(piece).map((one) => one.at));
      beat.forEach((gap) => expect(60 / gap).toBeCloseTo(was.bpm!, 6));
      expect(was.bpm! > PACE ? 'faster' : 'slower').toBe(answer);
      const off = Math.max(was.bpm! / PACE, PACE / was.bpm!);
      near[level] = Math.min(near[level] ?? 9, off);
      if (level > 1) expect(off).toBeLessThan(near[level - 1]!);
      expect(endOf(piece)).toBeGreaterThan(4);
      expect(endOf(piece)).toBeLessThan(6);
    });
    expect(near[4]).toBeGreaterThan(1.05);
  });

  it('straight or swung: the note between two beats lies in the middle, or behind it', () => {
    const behind: Set<string>[] = [];
    everyQuestion(game('swing'), ({ piece, was }, level, answer) => {
      const beats = clicksOf(piece).map((one) => one.at);
      const beat = beats[1]!;
      const places = notesOf(piece)
        .map((n) => (n.at / beat) % 1)
        .filter((x) => x > 0.01 && x < 0.99);
      expect(places).toHaveLength(6);
      const [least, most] = [Math.min(...places), Math.max(...places)];
      expect(most - least).toBeLessThan(1e-9);
      if (answer === 'straight') expect(least).toBeCloseTo(0.5, 9);
      else (behind[level] ??= new Set()).add(least.toFixed(3));
      expect(least).toBeCloseTo(was.ratio! / (1 + was.ratio!), 9);
    });
    expect(behind.slice(1).map((s) => [...s])).toEqual([['0.667'], ['0.600'], ['0.571']]);
  });

  it('bright or dark: the brighter one has its balance higher up, by the factor of the level', () => {
    const factors = [2.4, 1.7, 1.35, 1.15];
    everyQuestion(game('bright'), ({ piece }, level, answer) => {
      const [first, second] = notesOf(piece).map((n) => {
        const h = n.harmonics!;
        // Worked out here by itself: harmonics by their strength.
        let [sum, all] = [0, 0];
        h.forEach((a, i) => ((sum += a * (i + 1)), (all += a)));
        expect(balanceOf(h)).toBeCloseTo(sum / all, 9);
        return sum / all;
      });
      expect(second! > first! ? 'second' : 'first').toBe(answer);
      expect(Math.max(first! / second!, second! / first!)).toBeCloseTo(factors[level - 1]!, 3);
      expect(new Set(notesOf(piece).map((n) => n.midi)).size).toBe(1);
    });
  });

  it('busy or calm: more notes in the same time', () => {
    everyQuestion(game('busy'), ({ piece, was, tells }, _level, answer) => {
      const split = notesOf(piece).filter((n) => n.at < was.seconds!);
      const after = notesOf(piece).filter((n) => n.at >= was.seconds!);
      expect(split.length + after.length).toBe(notesOf(piece).length);
      expect([split.length, after.length]).toEqual([was.first, was.second]);
      expect(split.length > after.length ? 'first' : 'second').toBe(answer);
      expect(new Set(split.map((n) => n.at)).size).toBe(split.length);
      expect(tells).toBeGreaterThan(was.seconds!);
      // Both begin with a note, and both are as long.
      expect(split[0]!.at).toBe(0);
      expect(after[0]!.at).toBeCloseTo(was.seconds! + 1.1, 9);
      // Where the second begins can be heard: no silence inside either of them is nearly as long.
      const waits = notesOf(piece).map((n, i, all) => (i > 0 ? n.at - all[i - 1]!.at : 0));
      const [pause, inside] = [waits[split.length]!, waits.filter((_, i) => i !== split.length)];
      expect(pause).toBeGreaterThan(1.4 * Math.max(...inside));
    });
  });

  it('nothing is too loud, too low, too high or too long, whatever the dice say', () => {
    for (const [id, more] of PLAYED)
      everyQuestion(game(id, more), (question, _level, answer) => {
        const { answers } = game(id, more);
        const said = answers.find((one) => one !== answer)!;
        const proofs = question.proof(said);
        expect(proofs.length, id).toBeGreaterThan(0);
        for (const piece of [question.piece, ...proofs.map((one) => one.piece)]) {
          expect(endOf(piece), id).toBeLessThan(9);
          for (const note of notesOf(piece)) {
            expect(note.at).toBeGreaterThanOrEqual(0);
            expect(note.dur).toBeGreaterThan(0.02);
            for (const key of keysOf(note)) {
              expect(key, id).toBeGreaterThanOrEqual(43);
              expect(key, id).toBeLessThanOrEqual(86);
            }
          }
        }
        expect(question.tells).toBeGreaterThan(0);
        expect(question.tells).toBeLessThan(endOf(question.piece));
      });
  });

  it('what settles a miss belongs to the answers it is shown with', () => {
    everyQuestion(game('interval', { set: [3, 5, 9] }), ({ proof, piece }, level, answer) => {
      const said = answer === '5' ? '9' : '5';
      const [was, thought] = proof(said);
      expect([was!.answer, thought!.answer]).toEqual([answer, said]);
      expect(was!.piece).toEqual(piece);
      const far = (p: Piece) => {
        const keys = notesOf(p).flatMap(keysOf);
        return Math.abs(keys[1]! - keys[0]!);
      };
      expect(far(thought!.piece)).toBe(Number(said));
      // Both from the same first note, or, sounding together, over the same low one.
      expect(keysOf(notesOf(thought!.piece)[0]!)[0]).toBe(keysOf(notesOf(piece)[0]!)[0]);
      void level;
    });
    everyQuestion(game('step-jump'), ({ proof, was }, _level, answer) => {
      const [first, second] = proof(answer === 'step' ? 'jump' : 'step');
      expect(first!.answer).toBe(answer);
      const jump = answer === 'jump' ? first! : second!;
      const step = answer === 'jump' ? second! : first!;
      const [a, b, ...run] = notesOf(jump.piece).map(single);
      expect(Math.abs(b! - a!)).toBeGreaterThan(2);
      // The run goes from one to the other and leaves out no note of the scale.
      expect([run[0], run.at(-1)]).toEqual([a, b]);
      expect(run.length).toBeGreaterThanOrEqual(3);
      expect(Math.max(...gaps(run).map(Math.abs))).toBeLessThanOrEqual(2);
      if (answer === 'jump') expect(run).toHaveLength(was.between! + 2);
      const [c, d] = notesOf(step.piece).map(single);
      expect(Math.abs(d! - c!)).toBeLessThanOrEqual(2);
      expect(c).toBe(was.first);
      expect(a).toBe(was.first);
    });
    everyQuestion(game('meter'), ({ proof }, _level, answer) => {
      for (const { answer: as, piece, count } of proof('')) {
        const firsts = clicksOf(piece).filter((one) => 'click' in one && one.click === 'first');
        expect(new Set(gaps(firsts.map((one) => Math.round(one.at / count![1]!.at))))).toEqual(
          new Set([Number(as)]),
        );
        count!.forEach(({ beat }, i) => expect(beat).toBe((i % Number(as)) + 1));
      }
      expect(proof('')[0]!.answer).toBe(answer);
    });
    everyQuestion(game('higher'), ({ proof, was }) => {
      const [slide] = notesOf(proof('')[0]!.piece);
      expect([slide!.midi, slide!.glideTo]).toEqual([was.first, was.second]);
    });
    everyQuestion(game('pace'), ({ proof, was }) => {
      // About three seconds of each, and never less than four beats.
      for (const { piece } of proof('')) {
        expect(clicksOf(piece).length).toBeGreaterThanOrEqual(4);
        expect(endOf(piece)).toBeGreaterThan(2.4);
        expect(endOf(piece)).toBeLessThan(4.1);
      }
      const speeds = proof('').map(({ piece }) => 60 / clicksOf(piece)[1]!.at);
      expect(speeds[0]).toBeCloseTo(100, 6);
      expect(speeds[1]).toBeCloseTo(was.bpm!, 6);
    });
  });

  it('a skill names its game, and a game nobody knows is none', () => {
    expect(gameFor({ game: 'interval', set: [2, 7] })!.answers).toEqual(['2', '7']);
    expect(gameFor({ game: 'mode' })!.answers).toEqual(['major', 'minor']);
    expect(gameFor({ game: 'juggling' })).toBeNull();
    expect(gameFor({})).toBeNull();
  });

  it('puts pieces one after the other', () => {
    const one: Sounding[] = [{ at: 0.5, dur: 1, midi: 60 }];
    const click: Sounding[] = [{ at: 0, click: 'first' }];
    expect(inTurn([one, click, one], 0.25).map((s) => s.at)).toEqual([0.5, 1.75, 2.55]);
    expect(endOf([])).toBe(0);
  });
});

describe('ear games: rounds', () => {
  const mode = () => gameFor({ game: 'mode' })!;
  const naming = () => gameFor({ game: 'interval', set: [2, 4, 7, 12] })!;
  const wrongOf = (round: Round, game: Game) =>
    game.answers.find((answer) => answer !== round.question.right)!;

  /** Whether the same answer comes four times running. */
  const isStuck = (row: readonly string[]) =>
    row.some((_, k) => k >= 3 && new Set(row.slice(k - 3, k + 1)).size === 1);

  it('has six questions of two answers, five of more, and forgives one slip', () => {
    expect([2, 3, 4, 12].map(questionsFor)).toEqual([6, 5, 5, 5]);
    for (const [slips, correct, grade] of [
      [0, true, 3],
      [1, true, 2],
      [2, false, 1],
      [6, false, 1],
    ] as const) {
      const game = mode();
      const round = new Round(game, 3, dice(slips));
      while (!round.isOver) {
        if (round.asked.length > 0) round.next();
        const isSlip = round.asked.length < slips;
        expect(round.answer(isSlip ? wrongOf(round, game) : round.question.right)).toBe(!isSlip);
      }
      expect(endOfRound(round, null, game, true).result).toEqual({
        correct,
        grade,
        wrong: slips,
        total: 6,
        level: 3,
      });
    }
  });

  it('says how likely a round is got through by guessing, and a guesser does so that often', () => {
    expect(throughByLuck(2)).toBeCloseTo(7 / 64, 12);
    expect(throughByLuck(4)).toBeCloseTo(16 / 1024, 12);
    const game = mode();
    const roll = dice(3);
    let through = 0;
    const N = 4000;
    for (let i = 0; i < N; i += 1) {
      const round = new Round(game, 2, roll);
      while (!round.isOver) {
        if (round.asked.length > 0) round.next();
        round.answer(game.answers[Math.floor(roll() * 2)]!);
      }
      if (!round.isLost) through += 1;
    }
    // Three standard errors of 4000 rounds.
    expect(Math.abs(through / N - 7 / 64)).toBeLessThan(0.015);
  });

  it('goes on a level lower once the round is lost, so that it ends on something that can be heard', () => {
    const game = mode();
    const round = new Round(game, 3, dice(5));
    round.answer(wrongOf(round, game));
    round.next();
    expect(round.at).toBe(3);
    round.answer(wrongOf(round, game));
    expect(round.isLost).toBe(true);
    round.next();
    expect(round.at).toBe(2);
    round.answer(round.question.right);
    round.next();
    expect(round.at).toBe(2);
    expect(round.asked.map((one) => one.level)).toEqual([3, 3, 2]);
    // It counts as a try at the level it was about.
    expect(endOfRound(round, null, game, true).result.level).toBe(3);
    // There is nothing below the first level.
    const first = new Round(game, 1, dice(6));
    for (let i = 0; i < 3; i += 1) {
      first.answer(wrongOf(first, game));
      first.next();
      expect(first.at).toBe(1);
    }
  });

  it('brings a missed distance back in the question after the next', () => {
    let came = 0;
    for (let seed = 0; seed < 100; seed += 1) {
      const game = naming();
      const round = new Round(game, 1, dice(seed));
      const missed = round.question.right;
      round.answer(wrongOf(round, game));
      round.next();
      round.answer(round.question.right);
      round.next();
      if (round.question.right === missed) came += 1;
    }
    expect(came).toBe(100);
  });

  it('gives nothing away after a miss where there are only two answers', () => {
    let came = 0;
    for (let seed = 0; seed < 600; seed += 1) {
      const game = mode();
      const round = new Round(game, 1, dice(seed));
      const missed = round.question.right;
      round.answer(wrongOf(round, game));
      round.next();
      round.answer(round.question.right);
      round.next();
      if (round.question.right === missed) came += 1;
    }
    expect(Math.abs(came / 600 - 0.5)).toBeLessThan(0.07);
  });

  it('never has the same answer four times running, and all answers equally often in the long run', () => {
    for (const make of [mode, naming]) {
      const game = make();
      const roll = dice(9);
      const seen = new Map<string, number>();
      let all = 0;
      for (let i = 0; i < 800; i += 1) {
        const round = new Round(game, 1, roll);
        while (!round.isOver) {
          if (round.asked.length > 0) round.next();
          round.answer(round.question.right);
        }
        const row = round.asked.map((one) => one.right);
        expect(isStuck(row)).toBe(false);
        for (const one of row) seen.set(one, (seen.get(one) ?? 0) + 1);
        all += row.length;
      }
      for (const answer of game.answers)
        expect(Math.abs(seen.get(answer)! / all - 1 / game.answers.length)).toBeLessThan(0.03);
    }
    expect(SLIPS).toBe(1);
    // Not even where every one is missed, and each of them wants to come back.
    const roll = dice(10);
    for (let i = 0; i < 2000; i += 1) {
      const game = naming();
      const round = new Round(game, 1, roll);
      while (!round.isOver) {
        if (round.asked.length > 0) round.next();
        round.answer(wrongOf(round, game));
      }
      expect(isStuck(round.asked.map((one) => one.right))).toBe(false);
    }
  });

  it('offers the next level, a step easier after two lost rounds, and beyond what music needs only to whoever comes for it', () => {
    const steps = { needed: 3, levels: 6 };
    const offer = (level: number, missesInARow = 0, isFree = false) =>
      levelFor({ level, missesInARow }, steps, isFree);
    expect(levelFor(null, steps, false)).toBe(1);
    expect(offer(0)).toBe(1);
    expect(offer(1)).toBe(2);
    expect(offer(2, 1)).toBe(3);
    expect(offer(2, 2)).toBe(2);
    expect(offer(0, 5)).toBe(1);
    expect(offer(3)).toBe(3);
    expect(offer(5)).toBe(3);
    expect(offer(3, 0, true)).toBe(4);
    expect(offer(6, 0, true)).toBe(6);
  });

  it('is written down as it went, and says what comes next', () => {
    const steps = { needed: 3, levels: 6 };
    const after = (wrong: number, level: number, before: [number, number] | null, isFree = true) =>
      endOfRound(
        { wrong, of: 6, level },
        before && { level: before[0], missesInARow: before[1] },
        steps,
        isFree,
      );
    expect(after(0, 1, null)).toEqual({
      result: { correct: true, grade: 3, wrong: 0, total: 6, level: 1 },
      next: 2,
    });
    expect(after(1, 2, [1, 0])).toEqual({
      result: { correct: true, grade: 2, wrong: 1, total: 6, level: 2 },
      next: 3,
    });
    // Lost the first time ever, it begins at the beginning.
    expect(after(3, 1, null).next).toBe(1);
    // Lost once, the level comes again. Lost twice, an easier one comes.
    expect(after(2, 2, [1, 0])).toEqual({
      result: { correct: false, grade: 1, wrong: 2, total: 6, level: 2 },
      next: 2,
    });
    expect(after(3, 2, [1, 1]).next).toBe(1);
    // An easier level than the best one takes nothing back.
    expect(after(0, 1, [3, 0]).next).toBe(4);
    expect(after(0, 1, [3, 0], false).next).toBe(3);
    // More than music asks for: it counts where it went well, and is not held against anybody where it did not.
    expect(after(0, 4, [3, 0])).toMatchObject({ result: { correct: true, beyond: true }, next: 5 });
    expect(after(4, 4, [3, 1])).toMatchObject({
      result: { correct: false, beyond: true },
      next: 4,
    });
    expect(after(0, 3, [2, 0]).result).not.toHaveProperty('beyond');
  });
});

describe('tunes that stop before their end', () => {
  const some = (mode: 'major' | 'minor', closes = false) =>
    Array.from({ length: 200 }, (_, seed) => makePhrase(mode, dice(seed), closes));

  it('keep to the notes of their key, and stop on a note that leans on the home note', () => {
    for (const mode of ['major', 'minor'] as const)
      for (const phrase of some(mode)) {
        const places = phrase.tune.map(({ midi }) => placeInKey(midi, phrase));
        expect(places).not.toContain(null);
        expect([2, 7]).toContain(places.at(-1));
        // One key below it, or two above: a small step from being home.
        const off = phrase.tune.at(-1)!.midi - phrase.rest;
        expect([-1, 2]).toContain(off);
        expect(phrase.rest % 12).toBe(phrase.home);
        const heights = phrase.tune.map(({ midi }) => midi);
        expect(Math.max(...gaps(heights).map(Math.abs))).toBeLessThanOrEqual(9);
        // From the flat sixth to the raised seventh there are three keys: no tune here walks that way.
        places
          .slice(1)
          .forEach((place, i) =>
            expect(mode === 'minor' && [place, places[i]].sort().join() === '6,7').toBe(false),
          );
      }
  });

  it('are in a key that listeners would name, and all twelve home notes come', () => {
    const homes = new Set<number>();
    for (const mode of ['major', 'minor'] as const)
      for (const phrase of some(mode)) {
        const [best] = rankKeys(
          noteWeights(phrase.tune.map(({ midi, dur }) => ({ midi, length: dur }))),
        );
        // The last note is held twice as long here as in the maker's own check: nearly always the same.
        if (best!.pc === phrase.home && best!.mode === mode) homes.add(phrase.home);
      }
    expect(homes.size).toBe(12);
  });

  it('are different tunes, and end on the home note when they are to', () => {
    const tunes = some('major').map(({ tune, home }) =>
      tune.map(({ midi, at }) => `${midi - home}@${at.toFixed(1)}`).join(' '),
    );
    expect(new Set(tunes).size).toBeGreaterThan(190);
    for (const phrase of some('minor', true)) {
      expect(phrase.tune.at(-1)!.midi).toBe(phrase.rest);
      expect(phrase.chords.at(-1)!.bass % 12).toBe(phrase.home);
    }
  });

  it('lie over their chords: on the beat every note belongs to the chord', () => {
    for (const mode of ['major', 'minor'] as const)
      for (const { tune, chords } of some(mode)) {
        const half = chords[1]!.at / 2;
        for (const { at, midi } of tune.slice(0, -1)) {
          const beat = at / half;
          if (Math.abs(beat - Math.round(beat)) > 0.01) continue;
          const under = chords.findLast((one) => one.at <= at + 1e-6)!;
          const names = new Set([...under.midi, under.bass].map((m) => m % 12));
          expect(names).toContain(midi % 12);
        }
      }
  });

  it('can be sung: one note at a time, none cut short, and all within an octave and a half', () => {
    for (const mode of ['major', 'minor'] as const)
      for (const { tune, end, rest } of some(mode)) {
        const starts = [...tune.map(({ at }) => at), end];
        tune.forEach(({ at, dur }, i) => {
          const room = starts[i + 1]! - at;
          expect(dur).toBeLessThan(room);
          expect(dur).toBeGreaterThan(0.9 * room);
        });
        const heights = tune.map(({ midi }) => midi);
        expect(Math.max(...heights) - Math.min(...heights)).toBeLessThanOrEqual(20);
        expect(Math.abs(heights.at(-1)! - rest)).toBeLessThanOrEqual(2);
      }
  });

  it('has three main chords that differ by one note between major and minor, or by none', () => {
    const names = (which: MainChord, mode: 'major' | 'minor') =>
      mainChord(which, mode)
        .midi.map((m) => (m + 12) % 12)
        .sort((a, b) => a - b);
    expect(names('one', 'major')).toEqual([0, 4, 7]);
    expect(names('one', 'minor')).toEqual([0, 3, 7]);
    expect(names('four', 'major')).toEqual([0, 5, 9]);
    expect(names('four', 'minor')).toEqual([0, 5, 8]);
    expect(names('five', 'major')).toEqual([2, 7, 11]);
    expect(names('five', 'minor')).toEqual([2, 7, 11]);
    expect(mainChord('four', 'major').bass).toBe(-7);
  });

  it('are asked with their chords first, then alone, then in minor as well', () => {
    const at = (level: number) => Array.from({ length: 60 }, (_, i) => makeHome(level, dice(i)));
    expect(HOMES.levels).toBe(3);
    expect(at(1).every((q) => q.withChords && q.phrase.mode === 'major')).toBe(true);
    expect(at(2).every((q) => !q.withChords && q.phrase.mode === 'major')).toBe(true);
    expect(new Set(at(3).map((q) => q.phrase.mode)).size).toBe(2);
    expect(at(3).some((q) => q.withChords)).toBe(false);
    const { phrase, piece } = at(2)[0]!;
    expect(piece).toHaveLength(phrase.tune.length);
    expect(at(1)[0]!.piece.length).toBe(
      at(1)[0]!.phrase.tune.length + 2 * at(1)[0]!.phrase.chords.length,
    );
    const ended = sungOut(phrase, false, 65);
    expect(ended.at(-1)).toMatchObject({ at: phrase.end, midi: 65 });
  });

  it('knows which note of the scale was found, and the nearest key of a name', () => {
    const inG = { home: 7, mode: 'major' } as const;
    expect([67, 69, 71, 72, 74, 76, 78, 55].map((m) => placeInKey(m, inG))).toEqual([
      1, 2, 3, 4, 5, 6, 7, 1,
    ]);
    expect(placeInKey(68, inG)).toBeNull();
    expect(placeInKey(65, inG)).toBeNull();
    expect(placeInKey(60, { home: 9, mode: 'minor' })).toBe(3);
    expect(placeInKey(56, { home: 9, mode: 'minor' })).toBe(7);
    expect([nearest(0, 71), nearest(11, 60), nearest(6, 60), nearest(7, 60)]).toEqual([
      72, 59, 66, 55,
    ]);
  });
});

describe('music to tap along with', () => {
  it('keeps its speed to the end, and is marked more and more thinly', () => {
    for (let level = 1; level <= GROOVES.levels; level += 1)
      for (let seed = 0; seed < 80; seed += 1) {
        const { bpm, piece, end, goesOn } = makeGroove(level, dice(seed));
        const beat = 60 / bpm;
        const low = notesOf(piece).filter((n) => n.voice === 'pluck' || typeof n.midi !== 'number');
        for (const n of notesOf(piece)) {
          const half = n.at / (beat / 2);
          expect(half).toBeCloseTo(Math.round(half), 6);
          expect(n.at).toBeGreaterThanOrEqual(0);
        }
        const beats = Math.round(end / beat);
        expect(goesOn).toBe(level === 4);
        expect(beats).toBe(level === 4 ? 8 : 32);
        const struck = new Set(low.map((n) => Math.round((n.at / beat) * 2) / 2));
        if (level === 1) for (let i = 0; i < beats; i += 1) expect(struck).toContain(i);
        if (level === 3) expect([...struck].every((i) => i % 4 === 0)).toBe(true);
        expect(bpm).toBeGreaterThanOrEqual(58);
        expect(bpm).toBeLessThanOrEqual(144);
        expect(endOf(piece)).toBeLessThanOrEqual(end + 1e-6);
      }
  });

  it('changes its chords with the bar, stands on their lowest notes, and pulls against the beat at one level only', () => {
    const steady = (n: Note) => n.voice === 'pluck' || typeof n.midi !== 'number';
    /** The tune is what sounds alone and an octave above the chords. */
    const isTune = (n: Note) => typeof n.midi === 'number' && n.voice === undefined;
    const names = (all: readonly Note[]) => new Set(all.flatMap(keysOf).map((midi) => midi % 12));
    for (let level = 1; level <= GROOVES.levels; level += 1) {
      let [off, between, beats] = [0, 0, 0];
      for (let seed = 0; seed < 60; seed += 1) {
        const { bpm, piece, end } = makeGroove(level, dice(seed));
        const beat = 60 / bpm;
        const all = notesOf(piece);
        for (const midi of all.flatMap(keysOf)) {
          expect(midi).toBeGreaterThanOrEqual(43);
          expect(midi).toBeLessThanOrEqual(88);
        }
        const bars = Math.round(end / beat / 4);
        const chords: string[] = [];
        for (let bar = 0; bar < bars; bar += 1) {
          const under = all.filter(
            (n) => !isTune(n) && n.at > (bar * 4 - 0.1) * beat && n.at < (bar * 4 + 3.9) * beat,
          );
          // One chord to a bar, its lowest note one of its own.
          expect(names(under).size).toBe(3);
          chords.push([...names(under)].sort().join());
        }
        expect(new Set(chords).size).toBeGreaterThan(1);
        for (let i = 0; i < bars * 4; i += 1) {
          const isThere = all.some((n) => isTune(n) && Math.abs(n.at / beat - i) < 0.01);
          beats += 1;
          if (!isThere) off += 1;
          if (i % 4 === 0 && level > 1) expect(isThere).toBe(true);
          if (all.some((n) => isTune(n) && Math.abs(n.at / beat - i - 0.5) < 0.01)) between += 1;
          // Low and high in turn, where nothing is left out: the low note on one and three.
          const under = all.find((n) => steady(n) && Math.abs(n.at / beat - i) < 0.01);
          if (level === 2 || level === 4)
            expect(under!.voice).toBe(i % 2 === 0 ? 'pluck' : undefined);
        }
        // Neither the low notes nor the tune run into the next one: each is a single voice.
        for (const voice of [all.filter((n) => n.voice === 'pluck'), all.filter(isTune)])
          voice.slice(1).forEach((n, i) => {
            expect(voice[i]!.at + voice[i]!.dur).toBeLessThan(n.at);
          });
      }
      // At the first level there is no tune at all; at the third one note in four or five comes early.
      expect(off / beats).toBeCloseTo({ 1: 1, 2: 0, 3: 0.225, 4: 0 }[level]!, 1);
      // Four beats in ten have a second note, half a beat later. An early one takes its place.
      const later = { 1: 0, 2: 0.4, 3: 1 - 0.775 * (1 - 0.4 * 0.775), 4: 0.4 }[level]!;
      expect(Math.abs(between / beats - later)).toBeLessThan(0.06);
    }
  });

  it('comes as often slow as fast, by the ear, which counts in factors', () => {
    const speeds = Array.from({ length: 600 }, (_, i) => makeGroove(2, dice(i)).bpm);
    const middle = Math.sqrt(58 * 144);
    const slow = speeds.filter((bpm) => bpm < middle).length / speeds.length;
    expect(Math.abs(slow - 0.5)).toBeLessThan(0.06);
  });

  const tapped = (bpm: number, count = TAPS, wobble = 0) =>
    Array.from(
      { length: count },
      (_, i) => 1000 + (i * 60_000) / bpm + (i % 2 === 0 ? wobble : -wobble),
    );

  it('takes taps on every beat, on every other one and twice on each, and says which it was', () => {
    expect(judgeTaps(tapped(92), 92)).toMatchObject({ relation: 'same', isRight: true });
    expect(judgeTaps(tapped(46), 92)).toMatchObject({ relation: 'half', isRight: true });
    expect(judgeTaps(tapped(184), 92)).toMatchObject({ relation: 'double', isRight: true });
    expect(judgeTaps(tapped(138), 92)).toMatchObject({ relation: 'different', isRight: false });
  });

  it('is exact to four in a hundred, and wants the taps even', () => {
    expect(CLOSE).toBe(0.04);
    expect(judgeTaps(tapped(95), 92).isRight).toBe(true);
    expect(judgeTaps(tapped(97), 92).isRight).toBe(false);
    expect(judgeTaps(tapped(89), 92).isRight).toBe(true);
    expect(judgeTaps(tapped(87), 92).isRight).toBe(false);
    const uneven = judgeTaps(tapped(92, TAPS, 60), 92);
    expect(uneven).toMatchObject({ isEven: false, isRight: false });
    expect(judgeTaps(tapped(92, 3), 92)).toEqual({
      bpm: null,
      relation: 'different',
      isEven: false,
      isRight: false,
    });
  });
});

describe('ear games: what they say', () => {
  const game = (id: GameId) => gameFor({ game: id })!;
  const said = (id: GameId, level: number, right: string, wrong: string, seed = 1) => {
    const all = PLAYED.filter(([one]) => one === id);
    // All twelve distances, where there is a choice.
    const question = gameFor({ game: id, ...all.at(-1)![1] })!.make(level, right, dice(seed));
    return { question, words: wordsOf(WORDS[id].was(question, wrong, level)) };
  };

  it('has a line for every level, and a different word for every answer and every button that sounds', () => {
    for (const [id, more] of PLAYED) {
      const [one, words] = [gameFor({ game: id, ...more })!, WORDS[id]];
      expect(words.levels, id).toHaveLength(one.levels);
      expect(new Set(words.levels).size, id).toBe(one.levels);
      const labels = one.answers.map((answer) => words.answer(answer, one.answers));
      expect(new Set(labels).size, id).toBe(one.answers.length);
      for (const label of labels) expect(label.length, `${id}: ${label}`).toBeLessThan(12);
      everyQuestion(one, (question, level, answer) => {
        expect(words.ask(level).endsWith('?') || id === 'pace', id).toBe(true);
        const wrong = one.answers.find((x) => x !== answer)!;
        const names = question.proof(wrong).map((p) => words.proof(p.answer, question));
        expect(new Set(names).size, `${id}: ${names.join()}`).toBe(names.length);
        for (const name of names) expect(name).not.toMatch(/undefined|NaN/);
        expect(wordsOf(words.was(question, wrong, level))).not.toMatch(/undefined|NaN|\[object/);
      });
    }
  });

  it('puts the right word on every button', () => {
    const buttons = (id: GameId) => {
      const { answers } = gameFor({ game: id })!;
      return Object.fromEntries(answers.map((one) => [one, WORDS[id].answer(one, answers)]));
    };
    const order = { first: 'The first', second: 'The second' };
    expect(buttons('higher')).toEqual(order);
    expect(buttons('bright')).toEqual(order);
    expect(buttons('busy')).toEqual(order);
    expect(buttons('step-jump')).toEqual({ step: 'A step', jump: 'A jump' });
    expect(buttons('mode')).toEqual({ major: 'Major', minor: 'Minor' });
    expect(buttons('meter')).toEqual({ 3: 'Threes', 4: 'Fours' });
    expect(buttons('pace')).toEqual({ slower: 'Slower', faster: 'Faster' });
    expect(buttons('swing')).toEqual({ straight: 'Straight', swung: 'Swung' });
  });

  it('puts the right word on everything that settles a miss', () => {
    const settle = (id: GameId, right: string, wrong: string) => {
      const question = gameFor({ game: id })!.make(1, right, dice(1));
      return question.proof(wrong).map(({ answer }) => WORDS[id].proof(answer, question));
    };
    expect(settle('step-jump', 'jump', 'step')).toEqual([
      'The jump, then all on the way',
      'A step from there',
    ]);
    expect(settle('step-jump', 'step', 'jump')).toEqual(['The step', 'A jump from there']);
    expect(settle('mode', 'minor', 'major')).toEqual(['The home chord', 'The same in major']);
    expect(settle('mode', 'major', 'minor')).toEqual(['The home chord', 'The same in minor']);
    expect(settle('meter', '3', '4')).toEqual(['Threes, counted', 'Fours, to compare']);
    expect(settle('meter', '4', '3')).toEqual(['Fours, counted', 'Threes, to compare']);
    expect(settle('pace', 'slower', 'faster')).toEqual(['A hundred', 'This one']);
    expect(settle('swing', 'swung', 'straight')).toEqual([
      'Swung, as it was',
      'The same notes straight',
    ]);
    expect(settle('swing', 'straight', 'swung')).toEqual([
      'Straight, as it was',
      'The same notes swung',
    ]);
  });

  it('asks about what really sounds: two notes or a tune, a chord, chords or a tune', () => {
    everyQuestion(game('step-jump'), ({ piece }, level) => {
      const isTune = notesOf(piece).length > 2;
      expect(/last two notes of this tune/.test(WORDS['step-jump'].ask(level))).toBe(isTune);
    });
    everyQuestion(game('mode'), ({ piece }, level) => {
      const chords = notesOf(piece).filter((n) => keysOf(n).length > 1).length;
      expect(WORDS.mode.ask(level)).toContain(
        chords === 0 ? 'this tune' : chords === 1 ? 'this chord' : 'these chords',
      );
    });
    // The lines beside the levels name the distances that are asked there.
    const off = WORDS.pace.levels.map((line) => Number(/\d+(?= away)/.exec(line)?.[0]));
    const seen: number[][] = [];
    everyQuestion(game('pace'), ({ was }, level) => {
      (seen[level] ??= []).push(Math.abs(was.bpm! - PACE));
    });
    for (const level of [2, 3, 4]) {
      const all = seen[level]!;
      expect(off[level - 1]).toBeCloseTo(all.reduce((a, b) => a + b, 0) / all.length, -1);
      expect(Math.min(...all)).toBeLessThanOrEqual(off[level - 1]!);
      expect(Math.max(...all)).toBeGreaterThanOrEqual(off[level - 1]!);
    }
  });

  it('calls a third major only where it could be a minor one', () => {
    const { answer } = WORDS.interval;
    expect(['2', '4', '7', '12'].map((x) => answer(x, ['2', '4', '7', '12']))).toEqual([
      '2nd',
      '3rd',
      '5th',
      'octave',
    ]);
    expect(answer('4', ['3', '4'])).toBe('major 3rd');
    expect(answer('6', ['5', '6', '7'])).toBe('tritone');
  });

  it('says what a missed question was, in the numbers of that question', () => {
    const higher = said('higher', 1, 'second', 'first');
    const [first, second] = [higher.question.was.first!, higher.question.was.second!];
    expect(higher.words).toBe(
      `The second was higher, by ${second - first} keys. In the slide you can follow it up from one to the other.`,
    );
    expect(said('higher', 5, 'first', 'second').words).toContain(
      'The first was higher, by a quarter of a key. In the slide you can follow it down',
    );
    expect(said('interval', 1, '6', '7').words).toBe(
      'That was a tritone, 6 keys. You said a perfect fifth, 7 keys.',
    );
    expect(said('interval', 1, '12', '1').words).toBe(
      'That was an octave, 12 keys. You said a minor second, 1 key.',
    );
    expect(said('mode', 1, 'minor', 'major').words).toBe(
      'It was minor. The middle note of its home chord lies three keys above the lowest.',
    );
    // Four chords in minor hold a major one, and whoever fell for that is told so.
    expect(said('mode', 4, 'minor', 'major').words).toContain(
      'The third of these chords is a major',
    );
    expect(said('mode', 4, 'major', 'minor').words).not.toContain('The third of these chords');
    expect(said('meter', 1, '3', '4').words).toContain('They came in threes.');
    const pace = said('pace', 4, 'slower', 'faster');
    expect(pace.words).toContain(`It was ${pace.question.was.bpm}, slower.`);
    expect(said('swing', 1, 'swung', 'straight').words).toContain(
      'was twice as long as the second',
    );
    expect(said('swing', 2, 'swung', 'straight').words).toContain('was 1.5 times as long');
    expect(said('swing', 1, 'straight', 'swung').words).toContain('lay exactly in the middle');
    expect(said('bright', 1, 'second', 'first').words).toContain('The second was brighter.');
    expect(said('busy', 1, 'first', 'second').words).toBe(
      'The first had 11 notes, the second 4, in the same time.',
    );
    const jump = said('step-jump', 1, 'jump', 'step', 3);
    expect(jump.words).toMatch(new RegExp(`past ${jump.question.was.between} notes? of the scale`));
    expect(said('step-jump', 1, 'step', 'jump').words).toContain('It was a step');
  });

  it('says what a round came to and what comes next', () => {
    const lines = ['Far apart', 'Closer', 'Side by side'];
    const said = (wrong: number, level: number, next: number, isEased?: boolean) =>
      roundWords({ correct: wrong <= SLIPS, wrong, total: 6, level }, next, lines, isEased);
    expect(said(0, 1, 2)).toBe('All 6 right. Next comes level 2: closer.');
    expect(said(1, 2, 3)).toBe('5 of 6: through, with a slip. Next comes level 3: side by side.');
    // Nothing lies above the last level, and nothing is made of it.
    expect(said(0, 3, 3)).toBe('All 6 right.');
    expect(said(2, 2, 2)).toBe('4 of 6 right. This level comes round again.');
    expect(said(4, 2, 1, true)).toBe(
      '2 of 6 right. The last ones were a level easier, to end on sounds you can tell. Next time an easier one, level 1: far apart.',
    );
  });

  it('knows how far less than a key is', () => {
    expect([1, 2, 0.5, 0.25, 0.125].map(apartWords)).toEqual([
      '1 key',
      '2 keys',
      'half a key',
      'a quarter of a key',
      'an eighth of a key',
    ]);
  });

  it('asks for as much as music does, and offers more', () => {
    const steps = PLAYED.map(([id, more]) => {
      const { needed, levels } = gameFor({ game: id, ...more })!;
      return [id, needed, levels];
    });
    expect(steps).toEqual([
      ['higher', 3, 6],
      ['step-jump', 3, 4],
      ['interval', 2, 3],
      ['interval', 2, 3],
      ['mode', 4, 5],
      ['meter', 2, 3],
      ['pace', 3, 4],
      ['swing', 2, 3],
      ['bright', 2, 4],
      ['busy', 2, 4],
    ]);
    expect(GROOVES).toEqual({ levels: 4, needed: 2 });
    expect(HOMES).toEqual({ levels: 3, needed: 2, tunes: 3 });
  });

  it('is asked in every skill for the ear that picks one answer out of several', () => {
    for (const skill of EAR_SKILLS) {
      const id = skill.params?.game as GameId | undefined;
      expect(skill.drill === 'ear-choice', skill.id).toBe(id !== undefined);
      if (!id) continue;
      expect(WORDS[id], skill.id).toBeDefined();
      // How likely a round is won by guessing is worked out from the number of answers.
      expect(skill.options, skill.id).toBe(gameFor(skill.params!)!.answers.length);
    }
  });
});
