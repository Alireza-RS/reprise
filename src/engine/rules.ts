// The few numbers that decide how strictly a try is marked, and how a passage
// is taken: how close to the click counts as on it, how many slips a passage
// may hold, when a new day begins.
//
// They start at the values this app was built and tested with. The learner can
// move them in Settings; the app then puts the choice here, and everything that
// marks a try asks here. The code that does the marking knows nothing of
// settings, screens or storage.

export interface Rules {
  /** An answer at least this quick is never called slow, in milliseconds. */
  quickMs: number;
  /** Share of wrong notes or taps a run may hold and still pass. */
  slips: number;
  /** Widest distance from the click that still counts as on it, in milliseconds. For quick notes it narrows by itself. */
  hitWindowMs: number;
  /** A run whose notes scatter more than this around their own middle passes as shaky, in milliseconds. */
  evenWithinMs: number;
  /** Bars of clicks before a passage begins. */
  countInBars: number;
  /** The speed a passage is first tried at, as a share of the marked one. */
  firstTempo: number;
  /** How many speeds there are from the first to the marked one, both included. */
  tempoSteps: number;
  /** Whether two misses in a row bring the offered speed down a step. */
  easeOff: boolean;
  /** The hour at which a new practice day starts, so that a session after midnight still counts as "today". */
  dayStartsAt: number;
  /** The A above middle C, in hertz: what the app sounds and listens for. */
  a4: number;
  /** How far from a note the voice may be and still count as on it, in cents. */
  onNoteWithin: number;
}

export const STANDARD_RULES: Readonly<Rules> = {
  quickMs: 2500,
  slips: 0.15,
  hitWindowMs: 110,
  evenWithinMs: 50,
  countInBars: 1,
  firstTempo: 0.7,
  tempoSteps: 4,
  easeOff: true,
  dayStartsAt: 4,
  a4: 440,
  onNoteWithin: 50,
};

let inForce: Readonly<Rules> = STANDARD_RULES;

/** The rules as they stand now. */
export function rules(): Readonly<Rules> {
  return inForce;
}

/** Changes some of the rules. With nothing given, all go back to the standard. */
export function setRules(next: Partial<Rules> = STANDARD_RULES): void {
  inForce = { ...inForce, ...next };
}
