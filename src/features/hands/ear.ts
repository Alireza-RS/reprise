// The microphone as the input of a drill in which several keys go down at
// once. The learner switches it on, and from then on it comes by itself.

import { useEffect, useRef, useState } from 'preact/hooks';
import { prefs, savePrefs } from '../../app/state';
import { listen, type Hearing } from '../../audio/listen';
import type { Moment, Passage } from '../../engine/hands/meet';
import { strictOf, struckIn, type Struck } from '../../engine/listen/follow';
import { windowFor } from '../../engine/time/match';
import { columnAt, KEYS, type Activity } from '../../engine/transcribe/net';
import { midiInputs } from '../../midi/midi';
import { storedOffsets } from '../time/run';

/** After so many minutes in one go it is switched off: nobody plays a few bars for that long, and the picture grows. */
const LONGEST = 15;
/** What lasts this many columns is shown, a tenth of a second, so that the bars do not flicker. */
const SHOWN = 9;

export interface KeyEar {
  state: 'off' | 'starting' | 'on';
  /** Why it does not listen, in words. */
  trouble: string;
  /** How strongly each of the 88 keys sounds at the moment, from 0 to 1. */
  heard: readonly number[];
  start(): void;
  /** The learner does not want it any more. */
  stop(): void;
  hearing(): Hearing | null;
}

const SILENCE: readonly number[] = Array.from({ length: KEYS }, () => 0);

/** How strongly each key has sounded in the last moments of a picture. */
function newest({ columns, sounds }: Activity): number[] {
  const out = [...SILENCE];
  for (let column = Math.max(0, columns - SHOWN); column < columns; column += 1)
    for (let key = 0; key < KEYS; key += 1)
      out[key] = Math.max(out[key]!, sounds[column * KEYS + key]!);
  return out;
}

export function useKeyEar(onMore?: (hearing: Hearing) => void): KeyEar {
  const [state, setState] = useState<KeyEar['state']>('off');
  const [trouble, setTrouble] = useState('');
  const [heard, setHeard] = useState(SILENCE);
  const now = useRef<Hearing | null>(null);
  const latest = useRef(onMore);
  latest.current = onMore;

  const end = (why = '') => {
    now.current?.end();
    now.current = null;
    setState('off');
    setHeard(SILENCE);
    setTrouble(why);
  };
  const start = async () => {
    if (now.current) return;
    setTrouble('');
    setState('starting');
    const one = listen(
      {
        onMore() {
          setHeard(newest(one.picture));
          latest.current?.(one);
          if (one.picture.columns > columnAt(LONGEST * 60))
            end(`It has listened for ${LONGEST} minutes and was switched off. Press to go on.`);
        },
        onOver: (why) => end(why ?? 'The microphone is gone. Is it still plugged in?'),
      },
      { hasClicks: true },
    );
    now.current = one;
    const why = await one.begun;
    if (now.current !== one) return;
    if (why !== null) return end(why);
    setState('on');
    await savePrefs({ micKeys: true, micOk: true });
  };
  useEffect(() => {
    if (prefs.value.micKeys && prefs.value.micOk && midiInputs.value.length === 0) void start();
    return () => {
      now.current?.end();
      now.current = null;
    };
  }, []);
  return {
    state,
    trouble,
    heard,
    start: () => void start(),
    stop() {
      end();
      void savePrefs({ micKeys: false });
    },
    hearing: () => now.current,
  };
}

/** What is looked at of a run, in seconds before its first bar line and after its last note. */
const BEFORE = 0.3;
const AFTER = 0.6;

/** The keys that were struck in a run, once the picture of it is complete. */
export async function struckInRun(
  hearing: Hearing,
  moments: readonly Moment[],
  { lengthMs }: Passage['timeline'],
  /** When its first bar line was, in seconds on the clock of the sound card. */
  origin: number,
): Promise<Struck[]> {
  const end = origin + lengthMs / 1000 + AFTER;
  await hearing.reaches(end);
  const { picture } = hearing;
  const columnOf = (time: number) =>
    Math.max(0, Math.min(picture.columns, columnAt(time - hearing.timeOf(0))));
  const [first, last] = [columnOf(origin - BEFORE), columnOf(end)];
  const run: Activity = {
    columns: last - first,
    sounds: picture.sounds.subarray(first * KEYS, last * KEYS),
    begins: picture.begins.subarray(first * KEYS, last * KEYS),
  };
  return struckIn(
    run,
    moments.flatMap(({ ms, notes }) => {
      const strict = strictOf(notes);
      return notes.map(({ midi }) => ({ ms, midi, isStrict: strict.includes(midi) }));
    }),
    windowFor(moments),
    (column) => (hearing.timeOf(first + column) - origin) * 1000,
    storedOffsets().mic,
  ).struck;
}
