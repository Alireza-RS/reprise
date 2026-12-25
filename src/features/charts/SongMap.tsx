// Where a song goes, as a map: all chords stand on a circle in steps of a
// fifth, major outside and minor inside, with the home chord at the top. The
// chords of one key lie side by side there, so a song that stays in its key
// draws a small figure, and one that goes for a walk draws a large one.

import { useComputed } from '@preact/signals';
import type { Degree } from '../../engine/music/degrees';
import type { Going, Stay, Used } from '../../engine/charts/journey';
import type { Mode } from '../../engine/music/scales';
import { prettyChord } from '../../engine/music/chords';
import type { Placed } from './Landscape';
import type { Runner } from './running';
import { JOBS } from './words';

const SIZE = 320;
const MIDDLE = SIZE / 2;
const RINGS = { major: 124, minor: 78, dim: 40, aug: 124 } as const;

const mod12 = (n: number) => ((n % 12) + 12) % 12;

/** How many fifths a chord is away from C, or from A minor, if its root is so many half steps above it. */
const fifths = ({ at, kind }: Degree) =>
  mod12((kind === 'minor' ? at + 3 : kind === 'dim' ? at + 8 : at) * 7);

/** Where a chord stands, seen from the home chord at the top. */
export function spotOf(degree: Degree, mode: Mode): { x: number; y: number } {
  const turn = mod12(fifths(degree) - fifths({ at: 0, kind: mode }));
  const angle = ((turn * 30 - 90) * Math.PI) / 180;
  const ring = RINGS[degree.kind];
  return { x: MIDDLE + ring * Math.cos(angle), y: MIDDLE + ring * Math.sin(angle) };
}

const TWELVE = Array.from({ length: 12 }, (_, at) => at);

export function SongMap(props: {
  used: readonly Used[];
  goings: readonly Going[];
  mode: Mode;
  bars: readonly Placed[];
  runner: Runner;
  label: string;
}) {
  const { used, goings, mode, bars, runner, label } = props;
  const now = useComputed((): Stay | null => {
    const place = runner.place.value;
    return place ? (bars[place.bar]?.stays[place.chord] ?? null) : null;
  });
  const most = Math.max(1, ...goings.map(({ times }) => times));
  const does = now.value?.does;
  const light = does ? spotOf(does.degree, mode) : null;
  return (
    <svg
      class="song-map"
      viewBox={`0 0 ${SIZE} ${SIZE}`}
      role="img"
      aria-label={label}
      data-testid="song-map"
    >
      {(['major', 'minor'] as const).map((kind) => (
        <>
          <circle class="map-ring" cx={MIDDLE} cy={MIDDLE} r={RINGS[kind]} />
          {TWELVE.map((at) => {
            const { x, y } = spotOf({ at, kind }, mode);
            return <circle class="map-spot" cx={x} cy={y} r={2.5} />;
          })}
        </>
      ))}
      {[...goings].reverse().map(({ from, to, times }) => {
        const [a, b] = [spotOf(from, mode), spotOf(to, mode)];
        // Bent a little to the right of its way, so that there and back are two lines.
        const bend = 0.16;
        const [mx, my] = [
          (a.x + b.x) / 2 - (b.y - a.y) * bend,
          (a.y + b.y) / 2 + (b.x - a.x) * bend,
        ];
        return (
          <path
            class="map-way"
            d={`M${a.x.toFixed(1)} ${a.y.toFixed(1)}Q${mx.toFixed(1)} ${my.toFixed(1)} ${b.x.toFixed(1)} ${b.y.toFixed(1)}`}
            stroke-width={(1 + 7 * (times / most)).toFixed(1)}
          />
        );
      })}
      {used.map(({ degree, symbol, share, job, numeral }) => {
        const { x, y } = spotOf(degree, mode);
        const r = 13 + 15 * Math.sqrt(share);
        return (
          <g class={`map-chord ${JOBS[job].look}`} data-chord={numeral}>
            <circle cx={x} cy={y} r={r} />
            <text x={x} y={y} class="map-name">
              {prettyChord(symbol).replace(/^([A-G][♯♭]?m?)(.*)$/, '$1')}
            </text>
          </g>
        );
      })}
      {light && <circle class="map-light" cx={light.x} cy={light.y} r={30} />}
    </svg>
  );
}
