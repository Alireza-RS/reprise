// One stream of played notes, whatever they came from: the cable, the
// microphone, the on-screen keys or the computer keyboard.

export interface NoteEvent {
  midi: number;
  /** When it happened, in milliseconds on the page's clock (performance.now). */
  t: number;
  source: 'midi' | 'mic' | 'screen' | 'keys';
  velocity?: number;
  /** Distance from the key in cents, for the microphone. */
  cents?: number;
  /** Microphone only: true for the follow-up that says the note was really held. */
  confirm?: boolean;
}

type Listener<T> = (event: T) => void;

function makeHub<T>() {
  const listeners = new Set<Listener<T>>();
  return {
    emit(event: T): void {
      for (const listener of [...listeners]) listener(event);
    },
    subscribe(listener: Listener<T>): () => void {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

/** Every note the learner plays. */
export const notes = makeHub<NoteEvent>();

export interface TapEvent {
  t: number;
  source: 'midi' | 'mic' | 'screen' | 'keys';
}

/** Every moment the learner marks: a key, a tap on the screen, a played note, a strum. */
export const taps = makeHub<TapEvent>();

// A played note is also a tap, except the microphone's "held" follow-up.
notes.subscribe((e) => {
  if (!e.confirm) taps.emit({ t: e.t, source: e.source });
});
