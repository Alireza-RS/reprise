import { useLayoutEffect, useState } from 'preact/hooks';
import { listenToKeys, momentOf } from '../app/host';
import type { Prefs } from '../app/prefs';
import { prefs } from '../app/state';
import { playNote } from '../audio/engine';
import { isNatural, noteName } from '../engine/music/notes';
import { pitchClass } from '../engine/music/pitch';
import { notes } from '../input/hub';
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
  const named = (midi: number) =>
    props.labels || props.names === 'all' || (props.names === 'c' && pitchClass(midi) === 0);
  const [down, setDown] = useState<number | null>(null);
  const keyMap = computerKeyMap(low, high);
  const hintFor = new Map([...keyMap].map(([key, midi]) => [midi, key.toUpperCase()]));

  useLayoutEffect(() => {
    if (props.computerKeys === false) return;
    return listenToKeys((event) => {
      if (event.repeat) return;
      const midi = keyMap.get(event.key.toLowerCase());
      if (midi === undefined) return;
      event.preventDefault();
      setDown(midi);
      window.setTimeout(() => setDown((d) => (d === midi ? null : d)), 150);
      press(midi, 'keys', momentOf(event));
    });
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
      press(midi, 'screen', momentOf(event));
    },
    onPointerUp: () => setDown(null),
    onPointerLeave: () => setDown((d) => (d === midi ? null : d)),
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
