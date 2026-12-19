import { useLayoutEffect, useState } from 'preact/hooks';
import { playNote } from '../audio/engine';
import { isNatural, noteName } from '../engine/music/notes';
import { notes } from '../input/hub';

export interface KeyboardProps {
  /** Lowest and highest MIDI notes to show. Widened to whole white keys. */
  low: number;
  high: number;
  /** Print each key's note name. Off in drills, where the name is the answer. */
  labels?: boolean;
  /** Show which computer key plays each key. */
  hints?: boolean;
  /** Keys to show as right, and one to show as wrong. */
  marked?: readonly number[];
  missed?: number | null;
  /** Let the computer keyboard play these keys. Default true. */
  computerKeys?: boolean;
  /** Make a sound when a key is pressed. Default true. */
  sound?: boolean;
}

const WHITE_ROW = ['a', 's', 'd', 'f', 'g', 'h', 'j', 'k', 'l', ';', "'"];
const BLACK_ROW = ['w', 'e', '', 't', 'y', 'u', '', 'o', 'p', '', ']'];

/** Which computer key plays which note, starting from the C at or below `low`. */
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

function press(midi: number, source: 'screen' | 'keys', t: number, sound: boolean): void {
  if (sound) playNote(midi, { dur: 0.5 });
  notes.emit({ midi, t, source, velocity: 80 });
}

/** Piano keys on the screen. They also answer to the computer keyboard: A S D F G ... for white keys, W E T Y U for black. */
export function Keyboard(props: KeyboardProps) {
  let low = props.low;
  let high = props.high;
  while (!isNatural(low)) low -= 1;
  while (!isNatural(high)) high += 1;
  const sound = props.sound !== false;
  const [down, setDown] = useState<number | null>(null);
  const keyMap = computerKeyMap(low, high);
  const hintFor = new Map([...keyMap].map(([key, midi]) => [midi, key.toUpperCase()]));

  useLayoutEffect(() => {
    if (props.computerKeys === false) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      if (target && /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)) return;
      const midi = keyMap.get(event.key.toLowerCase());
      if (midi === undefined) return;
      event.preventDefault();
      setDown(midi);
      window.setTimeout(() => setDown((d) => (d === midi ? null : d)), 150);
      press(midi, 'keys', event.timeStamp || performance.now(), sound);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [low, high, props.computerKeys, sound]);

  const whites: number[] = [];
  for (let m = low; m <= high; m += 1) if (isNatural(m)) whites.push(m);
  const width = 100 / whites.length;
  const blacks: { midi: number; left: number }[] = [];
  whites.forEach((m, i) => {
    if (i < whites.length - 1 && !isNatural(m + 1))
      blacks.push({ midi: m + 1, left: (i + 1) * width - width * 0.3 });
  });
  const classes = (midi: number, base: string) =>
    `${base}${down === midi ? ' down' : ''}${props.marked?.includes(midi) ? ' mark' : ''}${props.missed === midi ? ' miss' : ''}`;
  const handlers = (midi: number) => ({
    onPointerDown: (event: PointerEvent) => {
      event.preventDefault();
      setDown(midi);
      press(midi, 'screen', event.timeStamp || performance.now(), sound);
    },
    onPointerUp: () => setDown(null),
    onPointerLeave: () => setDown((d) => (d === midi ? null : d)),
  });

  return (
    <div class="keys" style={{ width: `min(100%, ${whites.length * 3.6}rem)` }} data-testid="keys">
      {whites.map((midi) => (
        <button
          type="button"
          class={classes(midi, 'white')}
          data-testid={`key-${midi}`}
          aria-label={`Key ${noteName(midi)}`}
          {...handlers(midi)}
        >
          {props.labels && <span>{noteName(midi, { octave: false })}</span>}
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
