import { describe, expect, it } from 'vitest';
import { excerpt, wholeTune } from '../src/engine/score/excerpt';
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
  const noteAt = (abc: string, char: number) => /^[_^=]*[A-Ga-g][,']*/.exec(abc.slice(char))?.[0];

  it('keep the header and only the lines that hold the bars', () => {
    const song = songs.find((s) => s.id === 'five-finger-walk')!;
    const cut = excerpt(song.score, 9, 10);
    expect(cut.abc).toContain('K:C');
    expect(cut.abc).not.toMatch(/^[TC]:/m);
    const again = parseScore(cut.abc);
    expect(again.barCount).toBe(4); // the whole third line
    expect(again.melody.map((n) => [n.midi, n.durTicks])).toEqual(
      song.score.melody.filter((n) => n.bar >= 9 && n.bar <= 12).map((n) => [n.midi, n.durTicks]),
    );
    expect(cut.notes.map((n) => n.midi)).toEqual([67, 65, 64, 62]);
    // Each chosen note is found at its mapped place in the shorter text.
    for (const n of cut.notes) {
      const written = noteAt(cut.abc, cut.charAt(n.startChar)!);
      expect(written).toBe(n.spelled.letter);
    }
    const outside = song.score.melody.find((n) => n.bar === 1)!;
    expect(cut.charAt(outside.startChar)).toBeNull();
  });

  it('keep the words with their line, and both staves of a two-hand tune, or only the tune', () => {
    const round = songs.find((s) => s.id === 'morning-round')!;
    expect(excerpt(round.score, 1, 2).abc).toContain('w: Morn-');
    const hands = songs.find((s) => s.id === 'two-hands')!;
    const cut = excerpt(hands.score, 1, 2);
    expect(new Set(cut.notes.map((n) => n.voice)).size).toBe(2);
    expect(parseScore(cut.abc).voices.length).toBe(2);
    const alone = excerpt(hands.score, 1, 2, { alone: true });
    expect(parseScore(alone.abc).voices.length).toBe(1);
    expect(alone.notes.every((n) => n.voice === 0)).toBe(true);
    const low = hands.score.voices[1]!.notes[0]!;
    expect(cut.charAt(low.startChar)).not.toBeNull();
    expect(alone.charAt(low.startChar)).toBeNull();
  });

  it('say the key, the time signature and the clef that hold where they begin', () => {
    const abc =
      'X:1\nM:4/4\nL:1/4\nK:C\nc d e f | g4 | f e d c | B4 | [M:3/4][K:D] f e d | ' +
      'c3 | [K:D clef=bass] D, E, F, | G,3 | A, B, C | D3 |]\n';
    const score = parseScore(abc);
    const cut = excerpt(score, 9, 10);
    expect(cut.abc).toMatch(/^M:3\/4$/m);
    expect(cut.abc).toMatch(/^K:D clef=bass$/m);
    // What is read there sounds as it does in the whole tune.
    const again = parseScore(cut.abc);
    expect(again.melody.map((n) => n.midi)).toEqual([57, 59, 61, 62]);
    expect(cut.notes.map((n) => n.midi)).toEqual([57, 59, 61, 62]);
    expect(noteAt(cut.abc, cut.charAt(cut.notes[2]!.startChar)!)).toBe('C');
  });

  it('cover a passage that runs over the end of a line', () => {
    const song = songs.find((s) => s.id === 'five-finger-walk')!;
    const cut = excerpt(song.score, 4, 5);
    expect(parseScore(cut.abc).barCount).toBe(8);
    expect(cut.notes.every((n) => cut.charAt(n.startChar) !== null)).toBe(true);
  });

  it('of the whole tune leave out its title, and find every note', () => {
    const song = songs.find((s) => s.id === 'morning-round')!;
    const whole = wholeTune(song.score);
    expect(whole.abc).not.toMatch(/^[TC]:/m);
    for (const n of song.score.notes)
      expect(noteAt(whole.abc, whole.charAt(n.startChar)!)).toBe(
        noteAt(song.score.abc, n.startChar),
      );
  });
});
