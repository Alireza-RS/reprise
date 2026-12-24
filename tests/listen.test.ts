import { describe, expect, it } from 'vitest';
import type { PitchFrame } from '../src/engine/input/pitchtracker';
import { midiToHz } from '../src/engine/music/pitch';
import {
  MIN_TAPS,
  currentTaps,
  median,
  paceWord,
  tapTempo,
  tempoRelation,
} from '../src/engine/listen/tempo';
import { homeName, keyLabel, keyRelation, parseKey, steadyPitch } from '../src/engine/listen/tonic';
import {
  CSV_COLUMNS,
  emptyListening,
  summarise,
  verdictOf,
  verdictsCsv,
  type TrackVerdicts,
} from '../src/engine/listen/verdicts';
import { sound } from './helpers/listener';

const every = (gap: number, n: number, from = 1000) =>
  Array.from({ length: n }, (_, i) => from + i * gap);

describe('tempo from taps', () => {
  it('needs four taps before it gives a number', () => {
    expect(tapTempo(every(500, MIN_TAPS - 1))).toBeNull();
    expect(tapTempo(every(500, MIN_TAPS))!.bpm).toBeCloseTo(120, 6);
  });

  it('is sixty seconds divided by the gap between taps', () => {
    expect(tapTempo(every(1000, 6))!.bpm).toBeCloseTo(60, 6);
    expect(tapTempo(every(60_000 / 116, 9))!.bpm).toBeCloseTo(116, 6);
  });

  it('shrugs off one missed tap, because it uses the median gap', () => {
    const taps = every(500, 10);
    taps.splice(4, 1); // one tap left out: one gap of a whole second
    const reading = tapTempo(taps)!;
    expect(reading.bpm).toBeCloseTo(120, 6);
    // The plain average would have said about 107.
    const gaps = taps.slice(1).map((t, i) => t - taps[i]!);
    expect(60_000 / (gaps.reduce((a, b) => a + b, 0) / gaps.length)).toBeLessThan(110);
  });

  it('reports how even the taps were', () => {
    const even = tapTempo(every(500, 8))!;
    expect(even.wobbleMs).toBe(0);
    expect(even.steady).toBe(true);
    const ragged = tapTempo([0, 380, 1010, 1400, 2090, 2400, 3120])!;
    expect(ragged.wobbleMs).toBeGreaterThan(60);
    expect(ragged.steady).toBe(false);
  });

  it('starts a new count after a pause of three seconds', () => {
    const taps = [...every(500, 6), ...every(750, 5, 20_000)];
    expect(currentTaps(taps)).toEqual(every(750, 5, 20_000));
    expect(tapTempo(taps)!.bpm).toBeCloseTo(80, 6);
    expect(tapTempo([...every(500, 6), 20_000])).toBeNull();
  });

  it('follows a change of beat by keeping only the latest gaps', () => {
    const taps = [...every(500, 10), ...every(250, 30, 5250)];
    expect(tapTempo(taps)!.bpm).toBeCloseTo(240, 6);
  });

  it('tells the same pulse from one counted at double or half speed', () => {
    expect(tempoRelation(70, 71)).toBe('same');
    expect(tempoRelation(70, 140)).toBe('double');
    expect(tempoRelation(140, 69)).toBe('half');
    expect(tempoRelation(100, 133)).toBe('different');
    expect(tempoRelation(0, 100)).toBe('different');
  });

  it('has a word for a pace', () => {
    expect(paceWord(60)).toBe('very slow');
    expect(paceWord(70)).toBe('a slow stroll');
    expect(paceWord(116)).toContain('march');
    expect(paceWord(180)).toBe('fast');
  });

  it('takes a median', () => {
    expect(median([3, 1, 2])).toBe(2);
    expect(median([4, 1, 3, 2])).toBe(2.5);
    expect(Number.isNaN(median([]))).toBe(true);
  });
});

/** Pitch readings every 10 ms. */
function hum(
  parts: { hz: number; ms: number; clarity?: number; rms?: number }[],
  from = 0,
): PitchFrame[] {
  const out: PitchFrame[] = [];
  let t = from;
  for (const p of parts) {
    for (let i = 0; i < p.ms / 10; i += 1) {
      out.push({ t, hz: p.hz, clarity: p.clarity ?? 0.97, rms: p.rms ?? 0.1 });
      t += 10;
    }
  }
  return out;
}

describe('the resting note from a hum', () => {
  it('reads a steady hum and names its note whatever the octave', () => {
    const low = steadyPitch(hum([{ hz: midiToHz(45), ms: 1200 }]))!; // A2
    const high = steadyPitch(hum([{ hz: midiToHz(69), ms: 1200 }]))!; // A4
    expect(low.pc).toBe(9);
    expect(high.pc).toBe(9);
    expect(low.midi).toBe(45);
    expect(Math.abs(low.cents)).toBeLessThan(1);
    expect(high.hz).toBeCloseTo(440, 3);
  });

  it('keeps the distance from the key in cents', () => {
    const flat = steadyPitch(hum([{ hz: midiToHz(60 - 0.3), ms: 1000 }]))!;
    expect(flat.midi).toBe(60);
    expect(flat.cents).toBeCloseTo(-30, 3);
  });

  it('ignores the slide up to the note and reads the longest steady stretch', () => {
    const frames = hum([
      { hz: midiToHz(55), ms: 150 },
      { hz: midiToHz(57), ms: 150 },
      { hz: midiToHz(59), ms: 150 },
      { hz: midiToHz(60), ms: 1500 },
    ]);
    const reading = steadyPitch(frames)!;
    expect(reading.midi).toBe(60);
    expect(reading.ms).toBeGreaterThanOrEqual(1400);
  });

  it('gives nothing for breath, silence or a note too short to trust', () => {
    expect(steadyPitch(hum([{ hz: 200, ms: 2000, clarity: 0.5 }]))).toBeNull();
    expect(steadyPitch(hum([{ hz: 200, ms: 2000, rms: 0.001 }]))).toBeNull();
    expect(steadyPitch(hum([{ hz: 200, ms: 400 }]))).toBeNull();
    expect(steadyPitch([])).toBeNull();
  });

  it('does not join two notes across a silence', () => {
    const frames = [...hum([{ hz: 220, ms: 500 }]), ...hum([{ hz: 220, ms: 500 }], 2000)];
    expect(steadyPitch(frames)).toBeNull();
  });
});

describe('key names', () => {
  it('uses the usual spelling for a home note', () => {
    expect(homeName(1, 'major')).toBe('D♭');
    expect(homeName(1, 'minor')).toBe('C♯');
    expect(keyLabel(9, 'minor')).toBe('A minor');
    expect(keyLabel(-2, 'major')).toBe('B♭ major');
  });

  it('reads keys as apps and people write them', () => {
    expect(parseKey('A minor')).toEqual({ pc: 9, mode: 'minor' });
    expect(parseKey('Am')).toEqual({ pc: 9, mode: 'minor' });
    expect(parseKey('C')).toEqual({ pc: 0, mode: 'major' });
    expect(parseKey('f# Major')).toEqual({ pc: 6, mode: 'major' });
    expect(parseKey('B♭ min')).toEqual({ pc: 10, mode: 'minor' });
    expect(parseKey('Cb')).toEqual({ pc: 11, mode: 'major' });
    expect(parseKey('E flat major')).toEqual({ pc: 3, mode: 'major' });
    expect(parseKey('H minor')).toBeNull();
    expect(parseKey('C lydian')).toBeNull();
    expect(parseKey('')).toBeNull();
  });

  it('knows which keys share their notes', () => {
    const c = { pc: 0, mode: 'major' as const };
    expect(keyRelation(c, { pc: 0, mode: 'major' })).toBe('same');
    expect(keyRelation(c, { pc: 9, mode: 'minor' })).toBe('relative');
    expect(keyRelation({ pc: 9, mode: 'minor' }, c)).toBe('relative');
    expect(keyRelation(c, { pc: 0, mode: 'minor' })).toBe('parallel');
    expect(keyRelation(c, { pc: 7, mode: 'major' })).toBe('different');
    expect(keyRelation(c, { pc: 4, mode: 'minor' })).toBe('different');
  });
});

function track(key: string, parts: Partial<ReturnType<typeof emptyListening>>[]): TrackVerdicts {
  return {
    key,
    title: `Pretend Track ${key}`,
    artist: 'No One',
    source: 'vinyl',
    record: 7,
    side: 'B',
    track: Number(key.slice(-1)),
    listenings: parts.map((p, i) => ({ ...emptyListening(Date.UTC(2026, 11, 19, 12, i)), ...p })),
  };
}

describe('verdicts', () => {
  const tracks = [
    track('7B1', [{ gut: 'like', sureness: 5, final: 'liked' }]),
    track('7B2', [{ gut: 'like', sureness: 2, final: 'not_liked' }]),
    track('7B3', [
      { gut: 'not', sureness: 4, final: 'not_liked' },
      { gut: 'like', sureness: 5, final: 'liked' },
    ]),
    track('7B4', [{ gut: 'not', sureness: 1, final: null }]),
    track('7B5', [
      { gut: null, final: null },
      { gut: 'not', sureness: 3, final: 'liked' },
    ]),
  ];

  it('counts the first complete listening as the verdict', () => {
    expect(verdictOf(tracks[2]!)!.final).toBe('not_liked');
    expect(verdictOf(tracks[3]!)).toBeNull();
    expect(verdictOf(tracks[4]!)!.gut).toBe('not');
  });

  it('counts how often the fifteen-second verdict matched the final one', () => {
    expect(summarise(tracks)).toEqual({
      judged: 4,
      liked: 2,
      gutMatched: 2,
      sure: { matched: 2, of: 2 },
      unsure: { matched: 0, of: 2 },
    });
    expect(summarise([])).toEqual({
      judged: 0,
      liked: 0,
      gutMatched: 0,
      sure: { matched: 0, of: 0 },
      unsure: { matched: 0, of: 0 },
    });
  });

  it('writes every listening as one line of a spreadsheet file', () => {
    const csv = verdictsCsv([
      track('8A2', [
        {
          gut: 'like',
          sureness: 4,
          gutAtSeconds: 16.42,
          final: 'liked',
          finalAtSeconds: 181.07,
          tempo: { bpm: 96.44, gaps: 12, wobbleMs: 14.4 },
          tonic: { pc: 1, cents: -12.3, hz: 138, by: 'hum' },
          mode: 'minor',
          instruments: ['strings', 'piano'],
          voiceAtSeconds: 9.96,
          service: { bpm: 192, key: 'C#m' },
          note: 'slow, "big" ending',
        },
      ]),
      track('7B1', [{ gut: 'not', sureness: 2, final: 'not_liked' }]),
    ]);
    const lines = csv.trimEnd().split('\r\n');
    expect(lines[0]).toBe(CSV_COLUMNS.join(','));
    expect(lines.length).toBe(3);
    // Sorted by place in the box.
    expect(
      lines[1]!.startsWith(
        '7B1,7,B,1,Pretend Track 7B1,No One,1,2026-12-19T12:00:00.000Z,not,2,,not_liked,',
      ),
    ).toBe(true);
    expect(lines[2]).toContain(
      'like,4,16.4,liked,181.1,96.4,14,C♯,-12,hum,minor,strings; piano,10,192,C#m,"slow, ""big"" ending"',
    );
    // Every line has the same number of columns once quoted cells are taken into account.
    const columns = (line: string) => line.replace(/"([^"]|"")*"/g, '').split(',').length;
    expect(columns(lines[2]!)).toBe(CSV_COLUMNS.length);
  });

  it('writes what the app itself heard into columns of their own', () => {
    const heard = {
      by: 'mic',
      opening: sound({ bpm: 81.04, starts: 2.345, brightness: 744.6, range: 6.04 }),
      whole: sound({
        seconds: 183.4,
        bpm: 80.52,
        plain: 0.4321,
        starts: 2.518,
        between: 0.6649,
        brightness: 801.2,
        range: 9.96,
        key: { pc: 3, mode: 'minor', ahead: 0.1234, cents: 4 },
      }),
    } as const;
    const [head, one, two] = verdictsCsv([
      track('1A1', [{ heard }, { heard: { by: 'file', opening: null, whole: null } }]),
    ])
      .trimEnd()
      .split('\r\n')
      .map((line) => line.split(','));
    const cells = (line: string[]) =>
      Object.fromEntries(
        head!.map((name, i) => [name, line[i]]).filter(([name]) => name!.startsWith('app_')),
      ) as unknown;
    expect(cells(one!)).toEqual({
      app_heard_by: 'mic',
      app_seconds: '183',
      app_bpm: '80.5',
      app_beat_plainness: '0.43',
      app_starts_per_second: '2.52',
      app_between_beats: '0.66',
      app_brightness_hz: '801',
      app_loudness_swing_db: '10',
      app_key: 'E♭ minor',
      app_key_ahead: '0.12',
      app_opening_bpm: '81',
      app_opening_starts_per_second: '2.35',
      app_opening_brightness_hz: '745',
      app_opening_loudness_swing_db: '6',
      app_opening_key: 'C major',
    });
    // Nothing heard is an empty cell, not a nought.
    const { app_heard_by: by, ...rest } = cells(two!) as Record<string, string>;
    expect(by).toBe('file');
    expect(new Set(Object.values(rest))).toEqual(new Set(['']));
  });
});
