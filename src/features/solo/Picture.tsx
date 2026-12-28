// A phrase as a picture: the singer's line on the singer's own rungs, and the
// learner's laid over it. There are no piano keys in it, and no numbers. The
// lines across are the heights at which this singer holds notes. Only the one
// of the home note has its name on it.

import { useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { useBoxSize } from '../../app/hooks';
import { viewWindow } from '../../app/host';
import type { Met } from '../../engine/solo/answer';
import type { Rung } from '../../engine/solo/heights';
import { BREATH } from '../../engine/solo/phrases';
import type { Phrase } from '../../engine/solo/solo';
import type { VoicePoint } from '../../engine/voice/line';
import { useFarsi, useSpoken } from '../../ui/farsi';
import { SIGN } from '../voice/Graph';
import { PictureKey, type Drawn } from './Key';
import { useScrub } from './scrub';
import { aboutPicture, leapsIn, secondOf, shortOf } from './words';

/** A gap longer than this breaks a line, in ms. */
const BREAK = 60;
/** The learner's line is stretched where the singer took longer, and must not fall apart there. */
const STRETCHED = 105;
/** So many letters wide is a second at the least, or a flip could not be seen. */
const SECOND = 5;
/** And so many where a whole breath is to be seen at once, if there is room for it. */
const SMALL_SECOND = 2.6;
/** Where the mark for now stands in a picture that is wider than the page, as a share of the page. */
const NOW_AT = 0.4;
/** An arrow key goes so far, in ms. */
const BY_KEY = 500;
/** Every so many of the points one is drawn. */
const EVERY = 2;
/**
 * What is drawn now is seen a little later: the picture is put together, and then the screen shows it with
 * its next beat but one. So the mark is drawn where the sound will be by then. A beat of the screen is
 * measured, and lies between these two, in ms.
 */
const BEATS_AHEAD = 2;
const BEAT = [4, 25] as const;

/** Draws with every beat of the screen, and says at which moment of the page's clock that will be seen. Gives back what ends it. */
export function withEveryBeat(draw: (seen: number) => void): () => void {
  const shown = viewWindow();
  let frame = 0;
  let last = 0;
  const step = (time: number) => {
    const beat = Math.min(BEAT[1], Math.max(BEAT[0], time - last));
    last = time;
    // (A window of its own has a clock of its own, and the sound does not go by that one.)
    draw(performance.now() + BEATS_AHEAD * beat);
    frame = shown.requestAnimationFrame(step);
  };
  frame = shown.requestAnimationFrame(step);
  return () => shown.cancelAnimationFrame(frame);
}

/** A line as the path of a pen. */
export function pathOf(
  points: readonly VoicePoint[],
  x: (ms: number) => number,
  y: (midi: number) => number,
  every = EVERY,
  most = BREAK,
): string {
  let d = '';
  let last = -Infinity;
  for (let i = 0; i < points.length; i += 1) {
    const { ms, midi } = points[i]!;
    const isNew = ms - last > most;
    last = ms;
    // (The first point after a silence is always drawn, and the smallest of strokes makes a dot of it.)
    if (!isNew && i % every !== 0) continue;
    const at = `${x(ms).toFixed(1)} ${y(midi).toFixed(1)}`;
    d += isNew ? `M${at}h.01` : `L${at}`;
  }
  return d;
}

/** A stretch of a picture in which there is no line, in ms: something is said there that has no note, or a breath is taken. */
export interface Hole {
  from: number;
  to: number;
  isBreath: boolean;
}

/** So long a mouth takes to shut or to open at the most, in ms. */
const SHUTTING = 40;
/** While it does, the voice slides off its note: so many semitones from one moment to the next. */
const SLIDES = 0.19;

/**
 * Where the line is broken. A consonant like “sh” or “p” has no height that could be drawn. Neither has the
 * instant in which the mouth shuts for it, or opens again: that belongs to the consonant, and not to the note.
 */
export function holesOf(points: readonly VoicePoint[]): Hole[] {
  /** How far in a stretch begins that is sung, from this end of the line in this direction. */
  const sungFrom = (at: number, way: 1 | -1): number => {
    let sung = at;
    for (let i = at; ; i += way) {
      const [one, next] = [points[i]!, points[i + way]];
      if (!next || Math.abs(next.ms - points[at]!.ms) > SHUTTING) return points[sung]!.ms;
      if (Math.abs(next.ms - one.ms) > BREAK) return points[at]!.ms;
      if (Math.abs(next.midi - one.midi) > SLIDES) sung = i + way;
    }
  };
  return points.flatMap((point, i): Hole[] => {
    const last = points[i - 1];
    const long = last ? point.ms - last.ms : 0;
    if (long <= BREAK) return [];
    if (long >= BREATH) return [{ from: last!.ms, to: point.ms, isBreath: true }];
    return [{ from: sungFrom(i - 1, -1), to: sungFrom(i, 1), isBreath: false }];
  });
}

/** What of a line is drawn. */
const besides = (holes: readonly Hole[], points: readonly VoicePoint[]) =>
  points.filter(({ ms }) => holes.every(({ from, to }) => ms <= from || ms >= to));

/** Bands from the top to the bottom of a picture that is so high. */
const bandsOf = (holes: readonly Hole[], x: (ms: number) => number, height: number): string =>
  holes
    .map(({ from, to }) => `M${x(from).toFixed(1)} 0V${height.toFixed(1)}H${x(to).toFixed(1)}V0Z`)
    .join('');

/** What is said between two moments of a phrase, in ms: a consonant that has no note, or whatever comes between those. */
export interface Said {
  text: string;
  from: number;
  to: number;
  isAir?: boolean;
}

const OUTCOME = { met: 'right', low: 'low', high: 'high', missing: 'missing' } as const;

export function PhrasePicture(props: {
  phrase: Phrase;
  rungs: readonly Rung[];
  home: number;
  /** The learner's line at the singer's times and heights: all of it once it was judged, or as it grows. */
  mine: () => readonly VoicePoint[];
  marks?: readonly Met[] | undefined;
  /** How far the sound will have come at a moment of the page's clock, in ms of the phrase. */
  at: (when: number) => number | null;
  /** It sounds, or somebody sings: the picture goes along. */
  isRunning: boolean;
  /** It was halted, and the mark waits where it is. */
  isHalted?: boolean;
  /** The voice is to be heard from this moment on, in ms of the phrase. `isHeld`: the finger is still on it. */
  onHear?: ((ms: number, isHeld: boolean) => void) | undefined;
  /** The learner's voice is in it too. */
  isYours?: boolean;
  /** Its words, each piece where it is sung. */
  said?: readonly Said[] | undefined;
  /** It is there to be looked at as a whole, and not to be sung after note by note. */
  isWhole?: boolean;
}) {
  const { phrase, rungs, home, marks, isRunning, isHalted = false, onHear } = props;
  const { isYours = false, isWhole = false, said = [] } = props;
  const isFarsi = useFarsi();
  const spoken = useSpoken();
  const [lit, light] = useState<Drawn | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const voice = useRef<SVGPathElement>(null);
  const mark = useRef<SVGLineElement>(null);
  const latest = useRef(props);
  latest.current = props;
  const { width, unit } = useBoxSize(box);

  const { line, notes, flips, seconds } = phrase;
  const { at } = props;
  const tops = flips.map(({ ms, up }) => {
    const under = notes.find(({ from, to }) => ms >= from && ms <= to) ?? notes[0];
    return (under?.midi ?? home) + up;
  });
  const sorted = line.map(({ midi }) => midi).sort((a, b) => a - b);
  const share = (part: number) => sorted[Math.floor(part * (sorted.length - 1))] ?? home;
  const low = Math.min(share(0.02), ...notes.map(({ midi }) => midi)) - 1.2;
  const high = Math.max(share(0.98), ...notes.map(({ midi }) => midi), ...tops) + 1.2;
  const row = Math.max(0.55 * unit, Math.min(1.3 * unit, (17 * unit) / (high - low)));
  const top = 1.1 * unit;
  const under = top + (high - low) * row + 0.5 * unit;
  const height = under + (said.length > 0 ? 1.7 * unit : 0);
  /** (What goes out of the picture is drawn at its edge.) */
  const y = (midi: number) => top + (high - Math.min(high, Math.max(low, midi))) * row;
  const isHomeIn = home > low && home < high;
  const names = isHomeIn ? 3.6 * unit : 0;
  const room = Math.max(0, width - names);
  const least = isWhole ? SMALL_SECOND : SECOND;
  const perMs = Math.max(room / (seconds * 1000), (least * unit) / 1000);
  const full = seconds * 1000 * perMs;
  const x = (ms: number) => ms * perMs;
  const across = rungs.filter(({ midi }) => midi > low && midi < high);
  const lines = across.some(({ midi }) => Math.abs(midi - home) < 0.05)
    ? across
    : isHomeIn
      ? [...across, { midi: home }]
      : across;

  const long = seconds * 1000;
  const scrub = useScrub((share, isHeld) => onHear?.(share * long, isHeld));
  const byKey = (event: KeyboardEvent) => {
    const by = { ArrowLeft: -BY_KEY, ArrowRight: BY_KEY }[event.key];
    if (by === undefined && event.key !== 'Home') return;
    event.preventDefault();
    const now = latest.current.at(performance.now()) ?? 0;
    onHear?.(by === undefined ? 0 : Math.min(long, Math.max(0, now + by)), false);
  };
  const { drawn, gaps, breaths } = useMemo(() => {
    const holes = holesOf(line);
    return {
      drawn: besides(holes, line),
      gaps: holes.filter(({ isBreath }) => !isBreath),
      breaths: holes.filter(({ isBreath }) => isBreath),
    };
  }, [line]);
  const has: Drawn[] = [
    'line',
    ...(isYours ? (['you'] as const) : []),
    ...(gaps.length > 0 ? (['gap'] as const) : []),
    ...(breaths.length > 0 ? (['breath'] as const) : []),
    ...(notes.length > 0 ? (['held'] as const) : []),
    ...(isHomeIn ? (['home'] as const) : []),
    ...(lines.length > (isHomeIn ? 1 : 0) ? (['rung'] as const) : []),
  ];

  useLayoutEffect(() => {
    if (width === 0) return;
    const draw = (seen: number) => {
      const { mine, at } = latest.current;
      const points = mine();
      voice.current?.setAttribute('d', pathOf(points, x, y, 1, STRETCHED));
      const now = at(seen);
      const place = now === null ? null : x(Math.min(seconds * 1000, Math.max(0, now)));
      mark.current?.setAttribute('visibility', place === null ? 'hidden' : 'visible');
      if (place !== null) {
        mark.current?.setAttribute('x1', place.toFixed(1));
        mark.current?.setAttribute('x2', place.toFixed(1));
      }
      // Where nothing sounds, the learner's own line is what is watched.
      if (isRunning) show(place ?? x(points.at(-1)?.ms ?? 0));
    };
    const show = (place: number) => {
      if (scroller.current && full > room) scroller.current.scrollLeft = place - room * NOW_AT;
    };
    draw(performance.now());
    // Of a try the first note that was not met is what matters.
    const wrong = marks?.findIndex(({ outcome }) => outcome !== 'met') ?? -1;
    if (marks) show(wrong < 0 ? 0 : x(notes[wrong]!.from));
    if (isRunning || isHalted) return withEveryBeat(draw);
  }, [isRunning, isHalted, width, unit, phrase, marks]);

  const now = Math.max(0, Math.min(long, at(performance.now()) ?? 0)) / 1000;
  const graph = (
    <div
      class="voice-graph solo-graph"
      ref={box}
      {...(onHear
        ? {
            role: 'slider' as const,
            tabIndex: 0,
            onKeyDown: byKey,
            'aria-valuemin': 0,
            'aria-valuemax': Number(seconds.toFixed(1)),
            'aria-valuenow': Number(now.toFixed(1)),
            'aria-valuetext': spoken(secondOf(now, seconds)),
          }
        : { role: 'img' as const })}
      aria-label={spoken(
        aboutPicture(notes.length, isFarsi && leapsIn(flips) > 0, seconds, !!marks),
      )}
      data-lit={lit ?? undefined}
      data-testid="solo-graph"
      data-notes={notes.length}
      data-flips={flips.length}
    >
      {width > 0 && (
        <>
          {isHomeIn && (
            <svg class="solo-names" width={names} height={height}>
              <text x={names - 0.35 * unit} y={y(home) + 0.28 * unit}>
                {shortOf(0, isFarsi)}
              </text>
            </svg>
          )}
          <div class="voice-scroll" ref={scroller}>
            <svg
              width={full}
              height={height}
              {...(onHear ? scrub : {})}
              class={onHear ? (full > room + 1 ? 'is-pressed' : 'is-pressed is-drawn') : ''}
            >
              {lines.map(({ midi }) => (
                <line
                  class={Math.abs(midi - home) < 0.05 ? 'sg-home' : 'sg-rung'}
                  x1={0}
                  x2={full}
                  y1={y(midi)}
                  y2={y(midi)}
                />
              ))}
              {notes.map(({ from, to, midi }, i) => {
                const done = marks?.[i];
                const wide = Math.max(3, x(to) - x(from));
                return (
                  <g
                    class={`sg-note ${done ? OUTCOME[done.outcome] : ''}`}
                    data-outcome={done?.outcome ?? ''}
                  >
                    <rect
                      x={x(from)}
                      width={wide}
                      y={y(midi) - 0.32 * unit}
                      height={0.64 * unit}
                      rx={0.32 * unit}
                    />
                    {done && (
                      <text
                        class="vg-sign"
                        x={x(from) + wide / 2}
                        y={y(midi) + (done.outcome === 'high' ? 1.35 : -0.55) * unit}
                      >
                        {SIGN[OUTCOME[done.outcome]]}
                      </text>
                    )}
                  </g>
                );
              })}
              <path class="sg-gap" d={bandsOf(gaps, x, under)} />
              <path class="sg-breath" d={bandsOf(breaths, x, under)} />
              <path class="sg-line" d={pathOf(drawn, x, y)} />
              <path class="vg-voice" ref={voice} />
              {said.map(({ text, from, to, isAir }) => (
                <text
                  key={from}
                  class={isAir ? 'sg-said is-air' : 'sg-said'}
                  // (Two letters are about as wide as they are high. None of them is cut off at the edge.)
                  x={Math.max(0.25 * unit * text.length, x((from + to) / 2))}
                  y={under + 1.05 * unit}
                >
                  {text}
                </text>
              ))}
              <line class="vg-now" ref={mark} visibility="hidden" y1={0} y2={height} />
            </svg>
          </div>
        </>
      )}
    </div>
  );
  return (
    <>
      {graph}
      <PictureKey of={has} lit={lit} onPick={light} />
    </>
  );
}

/** One phrase as a small line in a list of them, on the same scale as all the others. */
export function SmallLine(props: {
  points: readonly VoicePoint[];
  seconds: number;
  /** The longest of the phrases, in seconds, and the lowest and the highest place of the whole solo. */
  longest: number;
  low: number;
  high: number;
  /** The home note, where its line is to be drawn. */
  home?: number;
}) {
  const { points, seconds, longest, low, high, home } = props;
  const [wide, tall] = [300, 40];
  const y = (midi: number) =>
    3 + ((high - Math.min(high, Math.max(low, midi))) / (high - low)) * (tall - 6);
  const x = (ms: number) => (ms / 1000 / longest) * wide;
  const holes = holesOf(points);
  return (
    <svg
      class="solo-small"
      viewBox={`0 0 ${wide} ${tall}`}
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      {home !== undefined && (
        <line
          class="sg-home"
          x2={wide}
          y1={y(home)}
          y2={y(home)}
          style={{ vectorEffect: 'non-scaling-stroke' }}
        />
      )}
      <path
        class="sg-gap"
        d={bandsOf(
          holes.filter(({ isBreath }) => !isBreath),
          x,
          tall,
        )}
      />
      <path
        d={pathOf(besides(holes, points), x, y, 3)}
        style={{ vectorEffect: 'non-scaling-stroke' }}
        data-seconds={seconds.toFixed(1)}
      />
    </svg>
  );
}
