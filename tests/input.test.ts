import { PitchDetector } from 'pitchy';
import { describe, expect, it } from 'vitest';
import { describeMidi, isPlayedNote, parseMidi } from '../src/engine/input/midi';
import { PitchTracker, rms, type TrackedNote } from '../src/engine/input/pitchtracker';
import { RATE, midiHz, render, type ToneSpec } from './helpers/synth';

describe('MIDI bytes', () => {
  it('reads a pressed key with its channel and velocity', () => {
    const m = parseMidi([0x90, 60, 64]);
    expect(m).toEqual({ kind: 'note-on', channel: 1, note: 60, velocity: 64 });
    expect(describeMidi(m)).toBe('Channel 1, note C4 (60), velocity 64');
    expect(isPlayedNote(m)).toBe(true);
  });
  it('treats a note-on with velocity 0 as a release', () => {
    expect(parseMidi([0x90, 60, 0]).kind).toBe('note-off');
    expect(parseMidi([0x80, 60, 40]).kind).toBe('note-off');
    expect(isPlayedNote(parseMidi([0x90, 60, 0]))).toBe(false);
  });
  it("ignores the keyboard's backing band on channels 2, 3 and 10", () => {
    for (const status of [0x91, 0x92, 0x99]) {
      const m = parseMidi([status, 60, 100]);
      expect(m.kind).toBe('note-on');
      expect(isPlayedNote(m)).toBe(false);
    }
    expect(isPlayedNote(parseMidi([0x91, 60, 100]), 2)).toBe(true);
  });
  it('ignores timing bytes such as clock and active sensing', () => {
    expect(parseMidi([0xf8]).kind).toBe('realtime');
    expect(parseMidi([0xfe]).kind).toBe('realtime');
    expect(isPlayedNote(parseMidi([0xfe]))).toBe(false);
    expect(parseMidi([0xf0, 0x43, 0xf7]).kind).toBe('system');
  });
  it('reads other channel messages without mistaking them for notes', () => {
    expect(parseMidi([0xb0, 64, 127])).toMatchObject({
      kind: 'control',
      controller: 64,
      value: 127,
    });
    expect(parseMidi([0xc0, 5]).kind).toBe('program');
    expect(parseMidi([0x40]).kind).toBe('unknown');
  });
});

/** Runs samples through the same pitch detector and tracker the microphone uses. */
function listen(samples: Float32Array, options = {}): TrackedNote[] {
  const size = 2048;
  const hop = 512;
  const detector = PitchDetector.forFloat32Array(size);
  const tracker = new PitchTracker(options);
  const notes: TrackedNote[] = [];
  for (let i = 0; i + size <= samples.length; i += hop) {
    const block = samples.subarray(i, i + size);
    const [hz, clarity] = detector.findPitch(block, RATE);
    const note = tracker.push({ t: ((i + size) / RATE) * 1000, hz, clarity, rms: rms(block) });
    if (note) notes.push(note);
  }
  return notes;
}

const piano = (midi: number, at: number, dur = 0.5): ToneSpec => ({
  hz: midiHz(midi),
  at,
  dur,
  decay: 0.25,
  gain: 0.6,
});

describe('microphone pitch tracker', () => {
  it('hears a steady C4 within a few cents', () => {
    const notes = listen(render([{ hz: 261.63, at: 0.1, dur: 1 }], 1.3));
    const starts = notes.filter((n) => n.stage === 'start');
    expect(starts.length).toBe(1);
    expect(starts[0]!.midi).toBe(60);
    expect(Math.abs(starts[0]!.cents)).toBeLessThan(10);
    expect(notes.filter((n) => n.stage === 'confirm').length).toBe(1);
  });

  it('reports how flat or sharp a note is', () => {
    const flat = listen(render([{ hz: midiHz(60) * 2 ** (-30 / 1200), at: 0.1, dur: 0.8 }], 1));
    expect(flat[0]!.midi).toBe(60);
    expect(flat[0]!.cents).toBeGreaterThan(-36);
    expect(flat[0]!.cents).toBeLessThan(-24);
  });

  it('follows a melody of decaying notes', () => {
    const tune = [60, 62, 64, 62, 60];
    const notes = listen(
      render(
        tune.map((m, i) => piano(m, 0.1 + i * 0.5)),
        3,
      ),
    ).filter((n) => n.stage === 'start');
    expect(notes.map((n) => n.midi)).toEqual(tune);
  });

  it('hears the same key struck again when the sound decays between strikes', () => {
    const notes = listen(
      render([piano(60, 0.1), piano(60, 0.6), piano(60, 1.1), piano(62, 1.6)], 2.4),
    ).filter((n) => n.stage === 'start');
    expect(notes.map((n) => n.midi)).toEqual([60, 60, 60, 62]);
  });

  it('cannot separate repeated notes on a voice that does not decay, and says nothing false', () => {
    // An organ-like tone held with no gap is one long note to any listener.
    const organ = (at: number): ToneSpec => ({ hz: midiHz(60), at, dur: 0.5, decay: 0, gain: 0.5 });
    const notes = listen(render([organ(0.1), organ(0.6), organ(1.1)], 1.8)).filter(
      (n) => n.stage === 'start',
    );
    expect(notes.length).toBeLessThan(3);
    expect(notes.every((n) => n.midi === 60)).toBe(true);
  });

  it('stays silent for noise and for sounds too short to be a note', () => {
    expect(listen(render([], 1, RATE, 0.2))).toEqual([]);
    expect(
      listen(render([{ hz: 440, at: 0.2, dur: 0.04 }], 0.6)).filter((n) => n.stage === 'start'),
    ).toEqual([]);
  });

  it('confirms a note only once it has been held', () => {
    const short = listen(render([{ hz: 440, at: 0.1, dur: 0.14 }], 0.6));
    expect(short.map((n) => n.stage)).toEqual(['start']);
    const long = listen(render([{ hz: 440, at: 0.1, dur: 0.4 }], 0.7));
    expect(long.map((n) => n.stage)).toEqual(['start', 'confirm']);
  });

  it('follows a voice with vibrato as one note', () => {
    const notes = listen(
      render(
        [
          {
            hz: 220,
            at: 0.1,
            dur: 1.2,
            vibrato: { cents: 40, hz: 5.5 },
            harmonics: [1, 0.7, 0.5, 0.3, 0.2],
          },
        ],
        1.5,
      ),
    );
    expect(notes.filter((n) => n.stage === 'start').map((n) => n.midi)).toEqual([57]);
  });
});
