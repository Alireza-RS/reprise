// One stream of played notes, whatever they came from: the cable, the
// microphone, the on-screen keys or the computer keyboard. And beside it,
// one stream of taps: moments the learner marks, with or without a pitch.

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
  /**
   * Microphone only: when the sound itself began. A pitch can only be read
   * once a few vibrations have gone by, so `t` runs a few hundredths of a
   * second behind the moment the key was struck. Timing is judged from this.
   */
  onset?: number;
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

export interface LiftEvent {
  midi: number;
  t: number;
  source: 'midi' | 'screen' | 'keys';
}

/**
 * Every key that is let go again. Drills only ask which key went down and
 * when. Where a note lasts for as long as its key is held, as on the page of
 * the instruments, this says when it ends.
 */
export const lifts = makeHub<LiftEvent>();

/** The pedal that holds notes, where the keyboard at the cable has one: true while it is down. */
export const pedal = makeHub<boolean>();

export interface TapEvent {
  t: number;
  /** pad is the tap button on the screen; mic is a clap, a tap on the table or a struck note heard by the microphone. */
  source: 'midi' | 'mic' | 'screen' | 'keys' | 'pad';
  /** The key, when the tap was a played key. */
  midi?: number;
}

/** Every moment the learner marks: a key, a tap on the screen, the space bar, a clap. */
export const taps = makeHub<TapEvent>();

// A key pressed on the cable, the screen or the computer keyboard is also a
// tap. The microphone's taps do not come from its notes (those are found
// late, once the pitch is certain) but from the sound getting suddenly
// louder; see audio/mic.
notes.subscribe((e) => {
  if (!e.confirm && e.source !== 'mic') taps.emit({ t: e.t, source: e.source, midi: e.midi });
});

export interface MidiKeyEvent {
  midi: number;
  /** MIDI channel, 1 to 16. */
  channel: number;
  velocity: number;
  /** When it arrived, in milliseconds on the page's clock. */
  t: number;
}

/**
 * Every key that comes down the cable, on every channel: the learner's own
 * keys and whatever the keyboard's backing band plays. Chord drills read
 * this; everything else reads `notes`, which carries the learner's channel only.
 */
export const midiKeys = makeHub<MidiKeyEvent>();
