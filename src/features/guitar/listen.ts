// The guitar through the microphone, for the pages and the drills: strums as
// they come, and the tuner's needle.

import { useEffect, useRef, useState } from 'preact/hooks';
import { prefs, savePrefs } from '../../app/state';
import { soundingOwn } from '../../audio/engine';
import { holdNotes, micSampleRate, micState, onMicFrame } from '../../audio/mic';
import { LongEar, StrumEar, Tuning, type Strum, type TunerState } from '../../engine/guitar/hear';

/** The microphone has heard the guitar: from now on sessions on this device may ask for it. */
function hasWorked(): void {
  if (!prefs.value.micOk) void savePrefs({ micOk: true });
}

export interface StrumHandlers {
  /** A strum has begun, at a moment on the page's clock: for keeping time by. */
  onStart?: (t: number) => void;
  /** A third of a second later: what it sounded. */
  onStrum?: (strum: Strum) => void;
}

/**
 * Listens for strums for as long as `isOn` holds and the microphone is on. Meanwhile nothing the
 * microphone hears counts as a single note played: six strings at once are not one.
 */
export function useStrums(handlers: StrumHandlers, isOn = true): void {
  const latest = useRef(handlers);
  latest.current = handlers;
  const mic = micState.value;
  useEffect(() => {
    if (!isOn || mic !== 'on') return;
    const ear = new StrumEar(micSampleRate(), prefs.value.a4);
    const letGo = holdNotes();
    const off = onMicFrame((frame) => {
      const { starts, strums } = ear.push(frame.samples, frame.t);
      // The app's own chord, out of the speakers and back in, is not the learner's.
      if (soundingOwn(frame.audioTime)) return;
      for (const t of starts) latest.current.onStart?.(t);
      for (const strum of strums) {
        if (strum.notes) hasWorked();
        latest.current.onStrum?.(strum);
      }
    });
    return () => {
      off();
      letGo();
    };
  }, [isOn, mic]);
}

/**
 * The tuner: which string is sounding, how far it is from its note, and which strings have been
 * brought into tune. `only` is the string that the learner says is being tuned.
 */
export function useTuner(only: number | null): {
  state: TunerState | null;
  done: readonly number[];
} {
  const [state, setState] = useState<TunerState | null>(null);
  const [done, setDone] = useState<readonly number[]>([]);
  const tuning = useRef<Tuning | null>(null);
  tuning.current ??= new Tuning();
  const chosen = useRef(only);
  chosen.current = only;
  const mic = micState.value;
  useEffect(() => {
    if (mic !== 'on') return;
    const ear = new LongEar(micSampleRate());
    const letGo = holdNotes();
    const off = onMicFrame((frame) => {
      const reading = ear.push(frame.samples);
      if (!reading) return;
      // A note that the app plays for comparison is not the string.
      const next = soundingOwn(frame.audioTime)
        ? null
        : tuning.current!.take(reading, frame.t, chosen.current ?? undefined, prefs.value.a4);
      if (next) hasWorked();
      setState((was) => (was === null && next === null ? was : next));
      if (next?.isNew) setDone([...tuning.current!.done]);
    });
    return () => {
      off();
      letGo();
    };
  }, [mic]);
  return { state, done };
}
