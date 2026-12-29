// The stage from above, with whoever listens in front of it. Everybody who
// plays has their seat there, on the side on which they are heard, and lights
// up as they sound. Whoever is dragged to another seat is heard from there at
// once, and that is kept. Whoever is only pressed is switched off, or on again.
// Arrow keys and Enter do the same.

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import {
  hearFrom,
  isOn,
  keepSeated,
  lightOf,
  now,
  setSilent,
  silent,
  useLights,
  wait,
} from '../app/player';
import { buildHall } from '../audio/stage';
import type { Piece, Seats, Shift } from '../engine/player/piece';
import {
  movedAmong,
  namesOn,
  onStage,
  planOf,
  saidOf,
  shiftOf,
  wayOf,
  whoIsAt,
  type Chair,
  type Name,
  type OnStage,
  type Place,
  type Plan,
} from '../engine/player/stage';

/** The letters are so large against those of the page, and never smaller than so many pixels. */
const LETTERS = 0.74;
const READABLE = 11.5;
/** In front of the stage there is room for whoever listens, and the edge of the stage goes so far round them. Against the letters of the page. */
const BELOW = 2.9;
const LIP = 0.5;
const YOU = 1.95;
/** How near to somebody a finger has to come, or a mouse, in pixels. */
const FINGER = 24;
const MOUSE = 8;
/** Somebody who has been dragged no farther than this has only been pressed, in pixels. */
const STILL = 5;
/** Whoever is put down no farther than so many chairs from their own seat sits down there. */
const AT_HOME = 1.6;
/** So far somebody goes with every press of an arrow key, in steps of `pans`. */
const ONE_PRESS = 0.05;
/** The hall takes a moment to be built. That is over before anybody has been dragged to the back of it. */
const BUILD_AFTER = 400;

const HERE: Place = { x: 0, y: 0 };
const by = ({ x, y }: Place) => ({ transform: `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)` });

/** How large the box is that the stage hangs in, and the letters there, in pixels. */
interface Size {
  width: number;
  height: number;
  unit: number;
}

/** A line about some chairs, as a rubber band would lie about them. */
function around(chairs: readonly Place[]): string {
  const cross = (o: Place, a: Place, b: Place) =>
    (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
  const half = (all: readonly Place[]) => {
    const out: Place[] = [];
    for (const one of all) {
      while (out.length > 1 && cross(out.at(-2)!, out.at(-1)!, one) <= 0) out.pop();
      out.push(one);
    }
    return out.length > 1 ? out.slice(0, -1) : out;
  };
  const sorted = [...chairs].sort((a, b) => a.x - b.x || a.y - b.y);
  const line = [...half(sorted), ...half(sorted.toReversed())];
  return `M${line.map(({ x, y }) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L')}Z`;
}

/** The floor with its steps, and its edge towards whoever listens. */
function Floor({ plan, unit }: { plan: Plan; unit: number }) {
  const { middle, front, back, half, bend } = plan;
  const lip = LIP * unit;
  /** How much nearer to the front a line is at the sides of the stage than in its middle. */
  const bent = bend * (half / plan.unit / 0.5) ** 2;
  /** A line across the stage that bends as the rows do, no farther to the sides than it is on the stage. */
  const across = (y: number) => {
    const far = Math.min(1, Math.sqrt(Math.max(0, front + lip - y) / (bent + lip)));
    const [to, low] = [far * half, y + far ** 2 * bent];
    return { from: `${middle - to} ${low}`, to: `Q${middle} ${2 * y - low} ${middle + to} ${low}` };
  };
  const wall = across(back);
  const edge = `Q${middle} ${front + 2 * lip}`;
  return (
    <>
      <path
        class="stage-floor"
        d={`M${middle - half} ${front}L${wall.from}${wall.to}L${middle + half} ${front}${edge} ${middle - half} ${front}Z`}
      />
      {plan.steps.map((y) => {
        const { from, to } = across(y);
        return <path class="stage-step" d={`M${from}${to}`} />;
      })}
      <path class="stage-edge" d={`M${middle - half} ${front}${edge} ${middle + half} ${front}`} />
      <g
        class="stage-you"
        transform={`translate(${middle} ${front + YOU * unit}) scale(${unit / 16})`}
      >
        <path d="M-2.6 -8.6L0 -12.4L2.6 -8.6" />
        <circle r="8.6" />
        <path d="M-8.4 -2.6C-11.6 -3.2 -11.6 3.2 -8.4 2.6M8.4 -2.6C11.6 -3.2 11.6 3.2 8.4 2.6" />
      </g>
      <text
        class="stage-you"
        x={middle + 1.15 * unit}
        y={front + YOU * unit + plan.letters * 0.35}
        font-size={plan.letters}
      >
        You
      </text>
    </>
  );
}

/** What sounds of somebody just now, in all of their parts. */
const litOf = ({ parts }: OnStage) => parts.flatMap((part) => lightOf(part).value);

interface Seated {
  player: OnStage;
  chairs: readonly Chair[];
  /** Whoever plays has a light of their own each time a piece is begun. */
  live: object | null;
  isOff: boolean;
  /** How far they are from their own seat. */
  x: number;
  y: number;
  isHeld: boolean;
}
const classOf = (name: string, { isOff, isHeld }: Seated, isLit = false) =>
  [name, isLit && 'is-lit', isOff && 'is-off', isHeld && 'is-held'].filter(Boolean).join(' ');

/** The floor under those who play as one. */
function Ground(props: Seated & { chair: number }) {
  const { player, chairs } = props;
  const isLit = litOf(player).length > 0;
  const line = useMemo(() => around(chairs), [chairs]);
  return (
    <path
      class={classOf('player-ground', props, isLit)}
      style={by(props)}
      d={line}
      stroke-width={2 * props.chair + 9}
    />
  );
}

/** The chairs of a player, which are what is pressed and dragged. */
function Player(
  props: Seated & { plan: Plan; said: string; onPress: () => void; onStep: (by: Place) => void },
) {
  const { player, chairs, plan, isOff, x, y } = props;
  const { chair } = plan;
  const lit = litOf(player);
  /** One of them plays, and the others rest: the one in front. */
  const isAlone = lit.every((spot) => spot.isAlone);
  const lead = Math.max(
    0,
    chairs.findIndex(({ isLead }) => isLead),
  );
  const [round, wide] = [chair + 2.4, 1.05];
  const [c, s] = [round * Math.cos(wide), round * Math.sin(wide)].map((one) => one.toFixed(1));
  const keys: Readonly<Record<string, Place>> = {
    ArrowLeft: { x: -1, y: 0 },
    ArrowRight: { x: 1, y: 0 },
    ArrowUp: { x: 0, y: -1 },
    ArrowDown: { x: 0, y: 1 },
  };
  return (
    <g
      class={classOf('player', props, lit.length > 0)}
      style={by(props)}
      role="button"
      tabindex={0}
      aria-pressed={!isOff}
      aria-label={`${player.name}, ${props.said}`}
      onKeyDown={(event) => {
        const step = keys[event.key];
        if (!step && event.key !== 'Enter') return;
        event.preventDefault();
        event.stopPropagation();
        if (step) props.onStep(step);
        else props.onPress();
      }}
      // (A press with a mouse or a finger is seen by the picture. This one comes from a program that reads the page aloud.)
      onClick={({ detail }) => {
        if (detail === 0) props.onPress();
      }}
      data-player={player.parts[0]}
      data-testid={`seat-${player.parts[0]}`}
    >
      {chairs.map((one, i) => {
        const isLit = lit.length > 0 && (!isAlone || i === lead);
        // They look at whoever listens, from wherever they sit.
        const turned = Math.atan2(one.y + y - plan.front - 10, one.x + x - plan.middle);
        return (
          <g
            class={`chair${isLit ? ' is-lit' : ''}`}
            transform={`translate(${one.x.toFixed(1)} ${one.y.toFixed(1)})`}
          >
            {isLit && <circle class="chair-glow" r={chair + 4.5} />}
            <path
              class="chair-back"
              style={{ transform: `rotate(${turned.toFixed(3)}rad)` }}
              d={`M${c} -${s}A${round} ${round} 0 0 1 ${c} ${s}`}
            />
            <circle class="chair-seat" r={isLit ? chair + 0.6 : chair - 0.6} />
          </g>
        );
      })}
    </g>
  );
}

/** The name of somebody, or of several who share one: then each number lights up by itself. */
function NameOf(props: {
  name: Name;
  players: readonly OnStage[];
  letters: number;
  width: number;
  live: object | null;
  off: ReadonlySet<number>;
  x: number;
  y: number;
  isHeld: boolean;
}) {
  const { name, players, letters, width, off } = props;
  const lit = name.of.map((i) => litOf(players[i]!).length > 0);
  const kindOf = (isLit: boolean, isOff: boolean) => (isOff ? 'is-off' : isLit ? 'is-lit' : '');
  const kind = kindOf(
    lit.includes(true),
    name.of.every((i) => off.has(i)),
  );
  const { numbers, text } = name;
  const half = 0.3 * text.length * letters + 2;
  const x = Math.min(width - half, Math.max(half, name.x + props.x));
  return (
    <text
      class={`player-name${props.isHeld ? ' is-held' : ''}`}
      style={by({ x, y: name.y + props.y })}
      font-size={letters}
      aria-hidden="true"
    >
      {numbers.length === 0 ? (
        <tspan class={kind}>{text}</tspan>
      ) : (
        <>
          <tspan class={kind}>{text.slice(0, text.indexOf(` ${numbers[0]}`))}</tspan>
          {numbers.map((number, i) => (
            <tspan class={kindOf(lit[i]!, off.has(name.of[i]!))}>
              {i > 0 ? ', ' : ' '}
              {number}
            </tspan>
          ))}
        </>
      )}
    </text>
  );
}

const NOBODY: Seats = new Map();
/** Who has another seat than their own in a piece. */
export const seatsOf = (piece: Piece): Seats => piece.seats?.() ?? NOBODY;
/** Lets everybody go back to their own seat. */
export function putAllBack(piece: Piece): void {
  for (const part of seatsOf(piece).keys()) hearFrom(piece, part, null);
  keepSeated(piece, NOBODY);
}

/** Whoever is on the way to another seat just now. */
interface Held {
  player: number;
  way: Place;
}

export function StagePicture({ piece, players }: { piece: Piece; players: readonly OnStage[] }) {
  useLights();
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<Size | null>(null);
  useLayoutEffect(() => {
    const host = box.current!;
    const measure = () => {
      const [width, height] = [host.clientWidth, host.clientHeight];
      const unit = parseFloat(getComputedStyle(host).fontSize) || 16;
      setSize(width > 0 && height > 0 ? { width, height, unit } : null);
    };
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(host);
    return () => watch.disconnect();
  }, []);
  useEffect(() => {
    const later = setTimeout(buildHall, BUILD_AFTER);
    return () => clearTimeout(later);
  }, []);
  const plan = useMemo(() => {
    if (!size) return null;
    const { width, height, unit } = size;
    const letters = Math.max(READABLE, LETTERS * unit);
    return planOf(players, { width, height, letters, below: BELOW * unit });
  }, [players, size]);

  const [held, setHeld] = useState<Held | null>(null);
  const seats = seatsOf(piece);
  const live = isOn(piece.name) ? now.value : null;
  const quiet: ReadonlySet<string> = live ? silent.value : new Set(piece.silent?.() ?? []);
  const isOff = ({ parts }: OnStage) => parts.every((part) => quiet.has(part));

  /** Lets somebody be heard from a seat, and keeps it when they have sat down there. */
  const seat = (player: OnStage, shift: Shift | null, isKept: boolean) => {
    for (const part of player.parts) hearFrom(piece, part, shift);
    if (!isKept) return;
    const next = new Map(seatsOf(piece));
    for (const part of player.parts)
      if (shift) next.set(part, shift);
      else next.delete(part);
    keepSeated(piece, next);
  };
  const press = (player: OnStage) => {
    // (Nobody can be switched in a piece that is not in the player, unless it is one that remembers it.)
    if (!isOn(piece.name) && (!now.peek() || !piece.onSwitch)) wait(piece);
    const isLive = isOn(piece.name);
    const all = new Set(isLive ? silent.peek() : (piece.silent?.() ?? []));
    const wasOff = player.parts.every((part) => all.has(part));
    for (const part of player.parts)
      if (wasOff) all.delete(part);
      else all.add(part);
    if (isLive) setSilent(all);
    else piece.onSwitch!([...all]);
  };

  const ways = new Map<number, Place>();
  if (plan)
    for (const [i, shift] of movedAmong(players, seats))
      ways.set(i, onStage(plan, i, wayOf(plan, shift)));
  if (held) ways.set(held.player, held.way);
  const names = plan && size ? namesOn(plan, players, [...ways.keys()], size.width) : [];
  const off = new Set(players.flatMap((player, i) => (isOff(player) ? [i] : [])));

  /** What is needed of the picture while a finger is on it: it is drawn anew at every step. */
  const latest = useRef({ plan, names, ways, seat, press });
  latest.current = { plan, names, ways, seat, press };
  const picture = useRef<SVGSVGElement>(null);
  useEffect(() => {
    const svg = picture.current;
    if (!svg) return;
    const view = svg.ownerDocument.defaultView!;
    /** The finger that holds somebody, and where it was put down. */
    let grip: { id: number; from: Place; was: Place; held: Held; isMoved: boolean } | null = null;
    let next = 0;
    const show = () => {
      next = 0;
      const { plan, seat } = latest.current;
      if (!grip?.isMoved || !plan) return;
      setHeld(grip.held);
      seat(players[grip.held.player]!, shiftOf(plan, grip.held.way), false);
    };
    const grab = (event: PointerEvent) => {
      const { plan, names, ways } = latest.current;
      if (grip || !plan || event.button > 0) return;
      const { left, top } = svg.getBoundingClientRect();
      const from = { x: event.clientX, y: event.clientY };
      const near = event.pointerType === 'mouse' ? MOUSE : FINGER;
      const player = whoIsAt(plan, names, ways, { x: from.x - left, y: from.y - top }, near);
      if (player === null) return;
      event.preventDefault();
      svg.setPointerCapture(event.pointerId);
      const was = ways.get(player) ?? HERE;
      grip = { id: event.pointerId, from, was, held: { player, way: was }, isMoved: false };
    };
    const drag = (event: PointerEvent) => {
      const { plan } = latest.current;
      if (grip?.id !== event.pointerId || !plan) return;
      const { from, was, held } = grip;
      const [x, y] = [event.clientX - from.x, event.clientY - from.y];
      if (!grip.isMoved && Math.hypot(x, y) < STILL) return;
      grip.isMoved = true;
      grip.held = { ...held, way: onStage(plan, held.player, { x: was.x + x, y: was.y + y }) };
      // (Once for every picture that the screen draws is often enough.)
      if (!next) next = view.requestAnimationFrame(show);
    };
    const letGo = (event: PointerEvent) => {
      if (grip?.id !== event.pointerId) return;
      const { plan, seat, press } = latest.current;
      const { held, was, isMoved } = grip;
      const player = players[held.player]!;
      grip = null;
      view.cancelAnimationFrame(next);
      next = 0;
      setHeld(null);
      if (!plan) return;
      if (!isMoved) {
        if (event.type === 'pointerup') press(player);
        return;
      }
      // (A phone may take the finger away for something else. Then nothing has happened.)
      const way = event.type === 'pointerup' ? held.way : was;
      const isHome = Math.hypot(way.x, way.y) < AT_HOME * 2 * plan.chair;
      seat(player, isHome ? null : shiftOf(plan, way), true);
    };
    svg.addEventListener('pointerdown', grab);
    svg.addEventListener('pointermove', drag);
    svg.addEventListener('pointerup', letGo);
    svg.addEventListener('pointercancel', letGo);
    return () => {
      view.cancelAnimationFrame(next);
      svg.removeEventListener('pointerdown', grab);
      svg.removeEventListener('pointermove', drag);
      svg.removeEventListener('pointerup', letGo);
      svg.removeEventListener('pointercancel', letGo);
    };
  }, [plan === null, players]);

  const step = (i: number, { x, y }: Place) => {
    const one = ONE_PRESS * plan!.unit;
    const was = ways.get(i) ?? HERE;
    const way = onStage(plan!, i, { x: was.x + x * one, y: was.y + y * one });
    seat(players[i]!, Math.hypot(way.x, way.y) < one / 2 ? null : shiftOf(plan!, way), true);
  };

  return (
    <div
      class="stage-picture"
      ref={box}
      role="group"
      aria-label="The stage from above, and you in front of it"
      data-testid="stage-picture"
    >
      {plan && size && (
        <svg ref={picture} width={size.width} height={size.height}>
          <Floor plan={plan} unit={size.unit} />
          {[...ways.keys()].flatMap((i) =>
            plan.chairs[i]!.map(({ x, y }) => (
              <circle class="chair-was" cx={x} cy={y} r={plan.chair} />
            )),
          )}
          {players.map((player, i) => {
            const chairs = plan.chairs[i]!;
            if (chairs.length < 2) return null;
            const { x, y } = ways.get(i) ?? HERE;
            return (
              <Ground
                key={`${i}`}
                {...{ player, chairs, live, x, y, chair: plan.chair }}
                isOff={off.has(i)}
                isHeld={held?.player === i}
              />
            );
          })}
          {players.map((player, i) => {
            const way = ways.get(i) ?? HERE;
            return (
              <Player
                key={`${i}`}
                {...{ player, plan, live, x: way.x, y: way.y }}
                chairs={plan.chairs[i]!}
                isOff={off.has(i)}
                isHeld={held?.player === i}
                said={saidOf(plan, i, way)}
                onPress={() => press(player)}
                onStep={(by) => step(i, by)}
              />
            );
          })}
          {names.map((name) => {
            const [first, another] = name.of;
            const way = (another === undefined && ways.get(first!)) || HERE;
            return (
              <NameOf
                key={name.of.join()}
                {...{ name, players, live, off, x: way.x, y: way.y }}
                letters={plan.letters}
                width={size.width}
                isHeld={another === undefined && held?.player === first}
              />
            );
          })}
        </svg>
      )}
    </div>
  );
}
