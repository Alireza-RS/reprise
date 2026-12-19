import { describe, expect, it } from 'vitest';
import { excerpt } from '../src/engine/score/excerpt';
import { parseScore } from '../src/engine/score/score';
import { WaitRun } from '../src/engine/session/waitrun';
import { builtInSongs } from '../src/engine/songs/library';

const songs = builtInSongs();
const notes = (...midis: number[]) => midis.map((midi) => ({ midi }));

describe('wait mode', () => {
  it('moves on only for the right note and counts the wrong ones', () => {
    const run = new WaitRun(notes(60, 62, 64));
    expect(run.press({ midi: 62, t: 0, source: 'screen' })).toEqual({
      kind: 'wrong',
      index: 0,
      expected: 60,
      got: 62,
    });
    expect(run.index).toBe(0);
    expect(run.press({ midi: 60, t: 10, source: 'screen' })).toEqual({
      kind: 'right',
      index: 0,
      done: false,
    });
    expect(run.press({ midi: 62, t: 20, source: 'keys' }).kind).toBe('right');
    expect(run.press({ midi: 64, t: 30, source: 'keys' })).toEqual({
      kind: 'right',
      index: 2,
      done: true,
    });
    expect(run.press({ midi: 64, t: 40, source: 'keys' }).kind).toBe('ignored');
    expect(run.result()).toEqual({ correct: false, grade: 1, wrong: 1, total: 3 });
    expect(run.hardest()).toBe(60);
  });

  it('needs a fresh press for each repeated note', () => {
    const run = new WaitRun(notes(60, 60, 60));
    run.press({ midi: 60, t: 0, source: 'screen' });
    expect(run.index).toBe(1);
    run.press({ midi: 60, t: 300, source: 'screen' });
    run.press({ midi: 60, t: 600, source: 'screen' });
    expect(run.done).toBe(true);
    expect(run.result().grade).toBe(3);
  });

  it('passes a long run with a slip or two as "hard"', () => {
    const run = new WaitRun(notes(...Array(14).fill(60)));
    run.press({ midi: 61, t: 0, source: 'screen' });
    run.press({ midi: 61, t: 1, source: 'screen' });
    for (let i = 0; i < 14; i += 1) run.press({ midi: 60, t: 10 + i, source: 'screen' });
    expect(run.result()).toEqual({ correct: true, grade: 2, wrong: 2, total: 14 });
  });

  it('through the microphone, counts a wrong note only once it has been held', () => {
    const run = new WaitRun(notes(60, 62));
    expect(run.press({ midi: 61, t: 0, source: 'mic' }).kind).toBe('ignored'); // a flicker
    expect(run.wrong.length).toBe(0);
    expect(run.press({ midi: 61, t: 150, source: 'mic', confirm: true }).kind).toBe('wrong');
    expect(run.press({ midi: 60, t: 400, source: 'mic' }).kind).toBe('right');
    // The same note's "held" follow-up must not count again or count as wrong.
    expect(run.press({ midi: 60, t: 470, source: 'mic', confirm: true }).kind).toBe('ignored');
    expect(run.press({ midi: 62, t: 900, source: 'mic' }).kind).toBe('right');
    expect(run.wrong.length).toBe(1);
  });

  it('through the cable, forgives extra harmony notes that arrive with the right one', () => {
    const run = new WaitRun(notes(60, 62));
    // The harmony note arrives first, the played note 10 ms later.
    expect(run.press({ midi: 64, t: 0, source: 'midi' }).kind).toBe('ignored');
    expect(run.press({ midi: 60, t: 10, source: 'midi' }).kind).toBe('right');
    expect(run.press({ midi: 67, t: 20, source: 'midi' }).kind).toBe('ignored');
    expect(run.wrong.length).toBe(0);
    // A lone wrong note is counted once the window has passed.
    expect(run.press({ midi: 65, t: 500, source: 'midi' }).kind).toBe('ignored');
    expect(run.flush(520).kind).toBe('ignored');
    expect(run.flush(560)).toEqual({ kind: 'wrong', index: 1, expected: 62, got: 65 });
    expect(run.press({ midi: 62, t: 700, source: 'midi' }).kind).toBe('right');
    expect(run.wrong.length).toBe(1);
  });
});

describe('excerpts', () => {
  it('keeps the header and only the lines that hold the bars', () => {
    const song = songs.find((s) => s.id === 'five-finger-walk')!;
    const cut = excerpt(song.score, 9, 10);
    expect(cut.abc).toContain('K:C');
    expect(cut.abc).toContain('"G"G2 F2');
    expect(cut.abc).not.toContain('"C"C4 |]');
    const again = parseScore(cut.abc);
    expect(again.barCount).toBe(4); // the whole third line
    expect(cut.notes.map((n) => n.midi)).toEqual([67, 65, 64, 62]);
    // Each chosen note is found at its mapped place in the shorter text.
    for (const n of cut.notes) {
      const at = cut.charAt(n.startChar)!;
      expect(cut.abc.slice(at, at + (n.endChar - n.startChar))).toBe(
        song.score.abc.slice(n.startChar, n.endChar),
      );
    }
    const outside = song.score.melody.find((n) => n.bar === 1)!;
    expect(cut.charAt(outside.startChar)).toBeNull();
  });

  it('keeps the words with their line, and both staves of a two-hand tune', () => {
    const round = songs.find((s) => s.id === 'morning-round')!;
    expect(excerpt(round.score, 1, 2).abc).toContain('w: Morn-ing');
    const hands = songs.find((s) => s.id === 'two-hands')!;
    const cut = excerpt(hands.score, 1, 2);
    expect(cut.abc).toContain('[V:1]');
    expect(cut.abc).toContain('[V:2]');
    expect(new Set(cut.notes.map((n) => n.voice)).size).toBe(2);
    expect(parseScore(cut.abc).voices.length).toBe(2);
  });
});
