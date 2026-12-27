import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { listenToKeys, momentOf } from '../app/host';
import type { Prefs } from '../app/prefs';
import { prefs } from '../app/state';
import { playNote } from '../audio/engine';
import type { Fit } from '../engine/freestyle/fitting';
import { isNatural, noteName } from '../engine/music/notes';
import { pitchClass } from '../engine/music/pitch';
import { lifts, notes } from '../input/hub';
import { rem } from './rem';

export interface KeyboardProps {
  /** Lowest and highest MIDI notes to show. Widened to whole white keys. */
  low: number;
  high: number;
  /** Print every key's note name, because this is a place where the names are taught. */
  labels?: boolean;
  /** The learner's own choice of names, where names do not give an answer away. */
  names?: Prefs['keyNames'];
  /** Show which computer key plays each key. */
  hints?: boolean;
  /** Keys to show as right, and one to show as wrong. */
  marked?: readonly number[];
  missed?: number | null;
  /** Let the computer keyboard play these keys. Default true. */
  computerKeys?: boolean;
  /** Make a sound when a key is pressed. Default true, unless the learner wants the keys silent. */
  sound?: boolean;
  /** Only to show what the keys look like: they sound, but nothing is told that they were played. */
  forShow?: boolean;
  /** Keys that sound at this moment, whoever plays them. */
  sounding?: readonly number[];
  /** Says how well each key fits what is played just now: the best ones carry a full dot, those that do no harm a hollow one. */
  fit?: (midi: number) => Fit;
  /** Says which keys lie beyond what can be played here: they are shown faint. */
  beyond?: (midi: number) => boolean;
  /** A finger slides on a key that it holds: by how much of the keys' length it has gone up from where it came down. */
  onSlide?: (midi: number, up: number) => void;
}

const WHITE_ROW = ['a', 's', 'd', 'f', 'g', 'h', 'j', 'k', 'l', ';', "'"];
/** What lies between them, one row up. Where two white keys have no black one between them, its letter plays nothing. */
const BLACK_ROW = ['w', 'e', 'r', 't', 'y', 'u', 'i', 'o', 'p', '[', ']'];

/** Which computer key plays which note, starting from the white key at or below `low`. */
export function computerKeyMap(low: number, high: number): Map<string, number> {
  const map = new Map<string, number>();
  let midi = low;
  while (!isNatural(midi)) midi -= 1;
  let white = 0;
  for (; midi <= high && white < WHITE_ROW.length; midi += 1) {
    if (isNatural(midi)) {
      map.set(WHITE_ROW[white]!, midi);
      white += 1;
    } else if (white > 0 && BLACK_ROW[white - 1]) {
      map.set(BLACK_ROW[white - 1]!, midi);
    }
  }
  return map;
}

/**
 * The keys to show for these notes: no more than they need, so that a finger finds them on a phone,
 * and an octave at the least. They begin with a C or an F, by which a learner finds their way.
 */
export function keysFor(midis: readonly number[]): { low: number; high: number } {
  let low = Math.min(...midis);
  if (!Number.isFinite(low)) return { low: 60, high: 72 };
  while (pitchClass(low) !== 0 && pitchClass(low) !== 5) low -= 1;
  return { low, high: Math.max(low + 12, ...midis) };
}

/** Piano keys on the screen. They also answer to the computer keyboard: A S D F G ... for white keys, W E T Y U for black. */
export function Keyboard(props: KeyboardProps) {
  let low = props.low;
  let high = props.high;
  while (!isNatural(low)) low -= 1;
  while (!isNatural(high)) high += 1;
  const sound = props.sound !== false && prefs.value.keySound;
  const press = (midi: number, source: 'screen' | 'keys', t: number) => {
    if (sound) playNote(midi, { dur: 0.5 });
    if (!props.forShow) notes.emit({ midi, t, source, velocity: 80 });
  };
  // The keys a finger or the mouse holds down, and where it came down: only these are let go by it.
  const fingers = useRef(new Map<number, number>());
  const lift = (midi: number, source: 'screen' | 'keys', t: number) => {
    if (!props.forShow) lifts.emit({ midi, t, source });
  };
  const named = (midi: number) =>
    props.labels || props.names === 'all' || (props.names === 'c' && pitchClass(midi) === 0);
  const [down, setDown] = useState<number | null>(null);
  const keyMap = computerKeyMap(low, high);
  const hintFor = new Map([...keyMap].map(([key, midi]) => [midi, key.toUpperCase()]));

  useLayoutEffect(() => {
    if (props.computerKeys === false) return;
    // What still waits for a key of the computer to come up again.
    const waiting = new Set<() => void>();
    const stop = listenToKeys((event) => {
      if (event.repeat) return;
      const midi = keyMap.get(event.key.toLowerCase());
      if (midi === undefined) return;
      event.preventDefault();
      setDown(midi);
      window.setTimeout(() => setDown((d) => (d === midi ? null : d)), 150);
      press(midi, 'keys', momentOf(event));
      // The same key of the computer, whatever it would type by then (Shift may have come or gone).
      const view = event.view ?? window;
      const up = (after: KeyboardEvent) => {
        if (after.code !== event.code) return;
        forget();
        lift(midi, 'keys', momentOf(after));
      };
      const forget = () => {
        view.removeEventListener('keyup', up);
        waiting.delete(forget);
      };
      view.addEventListener('keyup', up);
      waiting.add(forget);
    });
    return () => {
      stop();
      for (const forget of [...waiting]) forget();
    };
  }, [low, high, props.computerKeys, sound]);

  const whites: number[] = [];
  for (let m = low; m <= high; m += 1) if (isNatural(m)) whites.push(m);
  const width = 100 / whites.length;
  const blacks: { midi: number; left: number }[] = [];
  whites.forEach((m, i) => {
    if (i < whites.length - 1 && !isNatural(m + 1))
      blacks.push({ midi: m + 1, left: (i + 1) * width - width * 0.3 });
  });
  const fitOf = (midi: number) => {
    const fit = props.fit?.(midi);
    return fit ? ` fits ${fit}` : '';
  };
  const classes = (midi: number, base: string) =>
    `${base}${fitOf(midi)}${down === midi ? ' down' : ''}${props.marked?.includes(midi) ? ' mark' : ''}${props.missed === midi ? ' miss' : ''}${props.sounding?.includes(midi) ? ' sounds' : ''}${props.beyond?.(midi) ? ' beyond' : ''}`;
  const letGo = (midi: number, event: PointerEvent) => {
    setDown((d) => (d === midi ? null : d));
    if (fingers.current.delete(midi)) lift(midi, 'screen', momentOf(event));
  };
  const handlers = (midi: number) => ({
    onPointerDown: (event: PointerEvent) => {
      event.preventDefault();
      setDown(midi);
      fingers.current.set(midi, event.clientY);
      // Where sliding does something, the note stays with the finger beyond the edge of its key.
      if (props.onSlide) (event.currentTarget as Element).setPointerCapture(event.pointerId);
      press(midi, 'screen', momentOf(event));
    },
    onPointerMove: (event: PointerEvent) => {
      const from = fingers.current.get(midi);
      if (from === undefined || !props.onSlide) return;
      const { height } = (event.currentTarget as Element).parentElement!.getBoundingClientRect();
      props.onSlide(midi, (from - event.clientY) / height);
    },
    onPointerUp: (event: PointerEvent) => letGo(midi, event),
    onPointerLeave: (event: PointerEvent) => letGo(midi, event),
    onPointerCancel: (event: PointerEvent) => letGo(midi, event),
  });

  return (
    <div
      class="keys"
      style={{ width: `min(100%, ${rem(whites.length * 3.6)})` }}
      data-testid="keys"
    >
      {whites.map((midi) => (
        <button
          type="button"
          class={classes(midi, 'white')}
          data-testid={`key-${midi}`}
          aria-label={`Key ${noteName(midi)}`}
          {...handlers(midi)}
        >
          {named(midi) && <span>{noteName(midi, { octave: false })}</span>}
          {props.hints && hintFor.has(midi) && <span class="hint">{hintFor.get(midi)}</span>}
        </button>
      ))}
      {blacks.map(({ midi, left }) => (
        <button
          type="button"
          class={classes(midi, 'black')}
          style={{ left: `${left}%`, width: `${width * 0.6}%` }}
          data-testid={`key-${midi}`}
          aria-label={`Key ${noteName(midi)}`}
          {...handlers(midi)}
        >
          {props.hints && hintFor.has(midi) && <span class="hint">{hintFor.get(midi)}</span>}
        </button>
      ))}
    </div>
  );
}
