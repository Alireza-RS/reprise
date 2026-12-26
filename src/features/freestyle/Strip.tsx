// All bars of a song in rows, as the lines of a page: which of them are the
// learner's, what the song plays in each, and what was played over it. A
// finger or the mouse is drawn across the bars that are wanted. Where a gap is
// opened, its new bars stand between those of the song.

import { computed, useSignalEffect } from '@preact/signals';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { useBoxSize } from '../../app/hooks';
import { barNow, now, position } from '../../app/player';
import { chordAt } from '../../engine/freestyle/fitting';
import { barIn, lengthsOf, onStrip, type Place, type PlanBar } from '../../engine/freestyle/plan';
import { barsAt, type Played } from '../../engine/freestyle/takes';
import {
  barAt,
  blocksOf,
  HIGH,
  hillsOf,
  reachOfSpots,
  WIDE,
  type Harmony,
  type Piece,
  type Spot,
} from '../../engine/player/piece';
import { chordText } from '../charts/words';
import { change, type Desk } from './desk';
import { pageOf } from './way';
import type { Round } from './round';

/** So many rows are seen at a time. */
const ROWS = 4;
/** With so much room, in sizes of the text, eight bars stand in a row, and otherwise four. */
const WIDE_ENOUGH = 38;
/** Who taps a bar takes so many from there. */
const TAPPED = 4;
/** Between these keys the pictures reach at the least, so that what is played along has its place in them. */
const [LOW, HIGHEST] = [40, 88];

/** What the piece plays in each of its bars, as a picture. Each is drawn when it is first wanted. */
function picturesOf(piece: Piece): { of: (bar: number) => string; reach: Reach } {
  const { bars, parts } = piece;
  const long = lengthsOf(piece);
  const plain = parts.filter(({ shape, isUnheard }) => !shape && !isUnheard);
  const pitched = plain.filter(({ role, isUnpitched }) => role !== 'drums' && !isUnpitched);
  const some = pitched.length > 0 ? pitched : plain;
  const each: Spot[][] = bars.map(() => []);
  for (const { spots } of some)
    for (const spot of spots) {
      const last = barAt(bars, spot.at + spot.dur - 1e-3);
      for (let bar = barAt(bars, spot.at + 1e-3); bar <= last; bar += 1) each[bar]?.push(spot);
    }
  const { low, high } = reachOfSpots(some.flatMap(({ spots }) => spots));
  const reach =
    pitched.length > 0 ? { low: Math.min(low, LOW), high: Math.max(high, HIGHEST) } : { low, high };
  // Of recordings side by side: how loud all of them are together.
  const shapes = parts.flatMap(({ shape }) => shape ?? []);
  const every = shapes[0]?.every ?? 1;
  const loud = Array.from(
    { length: Math.max(0, ...shapes.map((one) => one.loud.length)) },
    (_, i) => Math.hypot(...shapes.map((one) => one.loud[i] ?? 0)),
  );
  const most = loud.reduce((max, one) => Math.max(max, one), 0.001);
  const all = { every, loud: loud.map((one) => one / most) };
  const drawn = new Map<number, string>();
  return {
    reach,
    of(bar) {
      let path = drawn.get(bar);
      if (path === undefined) {
        const { at } = bars[bar]!;
        const stretch = { from: at, to: at + long[bar]! };
        path =
          blocksOf(each[bar]!, stretch, reach) + (loud.length > 0 ? hillsOf(all, stretch) : '');
        drawn.set(bar, path);
      }
      return path;
    },
  };
}
type Reach = ReturnType<typeof reachOfSpots>;

/** The names of the chords that begin in a bar. The first bar of a row also has the one that still sounds. */
function chordsOf(piece: Piece, harmony: Harmony, { of, empty }: PlanBar, isFirst: boolean) {
  if (empty) return [];
  const from = piece.bars[of]!.at;
  const to = piece.bars[of + 1]?.at ?? Infinity;
  const begins = harmony.chords.filter(({ at }) => at >= from - 0.05 && at < to - 0.05);
  const before = isFirst && begins.length === 0 ? chordAt(harmony, from) : null;
  return [...(before ? [before] : []), ...begins].map(({ symbol }) => chordText(symbol || null));
}

/** What the learner plays, over the picture of one bar. `bar` is counted from the first of their bars. */
function Yours(props: {
  notes: readonly (Omit<Played, 'long'> & { long: number | null })[];
  bar: number;
  reach: Reach;
  upTo: number;
}) {
  const { notes, bar, reach, upTo } = props;
  const spots = notes.flatMap(({ at, long, key }) => {
    const end = long === null ? Math.max(at, upTo) : at + long;
    return at < bar + 1 && end > bar
      ? [{ at, dur: end - at, high: Math.min(reach.high, Math.max(reach.low, key)) }]
      : [];
  });
  if (spots.length === 0) return null;
  return (
    <path
      class="strip-yours"
      d={blocksOf(spots, { from: bar, to: bar + 1 }, reach)}
      data-testid="yours"
    />
  );
}

/** The same for the round that goes on: a note that is held grows. */
function Playing({ round, bar, reach }: { round: Round; bar: number; reach: Reach }) {
  const notes = round.playing.value;
  const isHeld = notes.some(({ long }) => long === null);
  const upTo = isHeld ? barsAt(round.plan, position.value) : 0;
  return <Yours notes={notes} bar={bar} reach={reach} upTo={upTo} />;
}

/** The line that runs over the bar that sounds. */
function Line({ round }: { round: Round }) {
  const line = useRef<HTMLElement>(null);
  useSignalEffect(() => {
    const { share } = barIn(round.plan, position.value);
    if (line.current) line.current.style.left = `${(share * 100).toFixed(1)}%`;
  });
  return <i class="strip-line" ref={line} aria-hidden="true" />;
}

export function Strip({ desk }: { desk: Desk }) {
  const base = desk.base.value;
  const bars = desk.strip.value;
  const round = desk.round.value;
  const harmony = desk.harmony.value;
  const hearing = desk.hearing.value;
  const { plan } = round;
  const box = useRef<HTMLDivElement>(null);
  const { width, unit } = useBoxSize(box);
  const per = width / unit >= WIDE_ENOUGH ? 8 : 4;
  const rows = Math.ceil(bars.length / per);
  const pictures = useMemo(() => picturesOf(base), [base]);
  const name = pageOf(desk.into.value.home);

  /** Which bar of the strip sounds. */
  const sounding = useMemo(() => {
    const places = onStrip(plan, bars);
    return computed(() => (now.value?.piece.name === name ? (places[barNow.value] ?? null) : null));
  }, [plan, bars, name]);
  const active = sounding.value;

  // The rows around the learner's bars stay in view. Where all of it is theirs the pages are turned.
  const [turned, setTurned] = useState<number | null>(null);
  const shownRows = useMemo(() => {
    const its = onStrip(plan, bars).filter((one) => one !== null);
    const [first, last] = [its[0] ?? 0, its.at(-1) ?? 0].map((one) => Math.floor(one / per));
    return { first: first!, fits: last! - first! < ROWS };
  }, [plan, bars, per]);
  const row = active === null ? null : Math.floor(active / per);
  const follows = row === null || shownRows.fits ? shownRows.first : Math.floor(row / ROWS) * ROWS;
  const top = Math.min(Math.max(0, rows - ROWS), turned ?? follows);
  useEffect(() => setTurned(null), [plan, per]);

  const mine = bars.findIndex(({ isOpen }) => isOpen);
  const [drag, setDrag] = useState<{ from: number; to: number } | null>(null);
  const cellAt = (event: PointerEvent): number | null => {
    const root = (event.currentTarget as Element).getRootNode() as Document | ShadowRoot;
    const cell = root
      .elementFromPoint(event.clientX, event.clientY)
      ?.closest<HTMLElement>('[data-bar]');
    return cell ? Number(cell.dataset.bar) : null;
  };
  const isGap = !hearing && desk.place.value !== null && desk.place.value.under !== 'song';
  const choose = ({ from, to }: { from: number; to: number }) =>
    change(desk, () => {
      const { value: before } = desk.place;
      desk.hearing.value = null;
      if (isGap) {
        const { of, isNew } = bars[to]!;
        if (!isNew) desk.place.value = { ...before!, bar: of };
        return;
      }
      const [first, last] = [Math.min(from, to), Math.max(from, to)].map((i) => bars[i]!.of);
      const next: Place = {
        bar: first!,
        bars: from === to ? TAPPED : last! - first! + 1,
        under: 'song',
      };
      desk.place.value = next;
    });
  const hasPlace = (hearing ? hearing.take.place : desk.place.value) !== null;
  const isChosen = (i: number) =>
    drag && !isGap
      ? i >= Math.min(drag.from, drag.to) && i <= Math.max(drag.from, drag.to)
      : hasPlace && bars[i]!.isOpen;

  return (
    <div class="strip-box" ref={box} data-testid="strip" data-top={top * per}>
      <div
        class={`strip-bars${isGap ? ' for-gap' : ''}`}
        style={{ gridTemplateColumns: `repeat(${per}, minmax(0, 1fr))` }}
        onPointerDown={(event) => {
          const at = event.button === 0 ? cellAt(event) : null;
          if (at === null) return;
          event.currentTarget.setPointerCapture(event.pointerId);
          setDrag({ from: at, to: at });
        }}
        onPointerMove={(event) => {
          const at = drag && cellAt(event);
          if (drag && at !== null && at !== drag.to) setDrag({ ...drag, to: at! });
        }}
        onPointerUp={() => {
          if (drag) choose(drag);
          setDrag(null);
        }}
        onPointerCancel={() => setDrag(null)}
      >
        {bars.slice(top * per, (top + ROWS) * per).map((bar, k) => {
          const i = top * per + k;
          const { number, part, of, isNew, isOpen, empty } = bar;
          const chords = chordsOf(base, harmony, bar, k % per === 0);
          const chosen = isChosen(i);
          const said = isNew ? `New bar ${i - mine + 1}` : `Bar ${number}`;
          return (
            <button
              type="button"
              key={i}
              class={`strip-bar${chosen ? ' chosen' : ''}${isNew ? ' is-new' : ''}${active === i ? ' sounds' : ''}`}
              aria-label={`${[said, part, ...chords].filter(Boolean).join(', ')}${chosen ? ', yours' : ''}`}
              data-bar={i}
              data-testid={`strip-${i}`}
              onClick={(event) => {
                // (Fingers and the mouse are dealt with above. This is somebody at the keys of a computer.)
                if (event.detail === 0) choose({ from: i, to: i });
              }}
            >
              <span class="strip-said">
                <b>{isNew ? `+${i - mine + 1}` : number || ''}</b>
                {part && <em>{part}</em>}
              </span>
              <svg viewBox={`0 0 ${WIDE} ${HIGH}`} preserveAspectRatio="none" aria-hidden="true">
                {!empty && <path class="strip-notes" d={pictures.of(of)} />}
                {hearing && (
                  <Yours
                    notes={hearing.take.notes}
                    bar={i - mine}
                    reach={pictures.reach}
                    upTo={0}
                  />
                )}
                {(isOpen || !isNew) && (
                  <Playing round={round} bar={i - mine} reach={pictures.reach} />
                )}
              </svg>
              <span class="strip-chords">{chords.join(' ')}</span>
              {active === i && <Line round={round} />}
            </button>
          );
        })}
      </div>
      {rows > ROWS && (
        <div class="row spread strip-turn">
          <button
            type="button"
            class="chip"
            disabled={top === 0}
            onClick={() => setTurned(Math.max(0, top - ROWS))}
            data-testid="strip-earlier"
          >
            Earlier bars
          </button>
          <span class="small muted">
            {bars.length} bars, {top * per + 1} to {Math.min(bars.length, (top + ROWS) * per)} are
            shown
          </span>
          <button
            type="button"
            class="chip"
            disabled={top + ROWS >= rows}
            onClick={() => setTurned(Math.min(rows - ROWS, top + ROWS))}
            data-testid="strip-later"
          >
            Later bars
          </button>
        </div>
      )}
    </div>
  );
}
