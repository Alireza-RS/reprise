// Laying a verse on its slots however long it is.
//
// Over a few bars the music keeps to one straight line: the first beat, and the
// same step again and again (see snap). Over a whole song it does not. A band
// gets a little faster, a turntable is never quite the same, and even where the
// speed is steady, eight taps do not say it so exactly that the two hundredth
// beat could be foretold. So a verse is laid down piece by piece. The first bars
// are laid by the beat that was tapped. From then on the syllables that have found
// their slots say where the next ones are, as if the beat had been tapped all
// along.
//
// What can go wrong are the joints. Between the taps on the beat and the first
// syllable, or over a break in which nobody raps, the line runs on alone, and may
// end up a slot too early or too late. Taps on the beat that come later show it,
// and then everything behind the weakest joint is moved.

import { errorAt, fasterBeat, fitBeat, momentOf, type Beat } from './beat';
import { CLEARLY, FOLLOWS, shareOut, snap, SURELY, type Cut, type Hand } from './snap';

/** The first piece, and each one after it, in beats. */
const FIRST = 16;
const NEXT = 8;
/** How far back a line looks, in beats: what is further away than this counts little. Either as far as it can, or a few bars. */
const FAR = 400;
const NEAR = 12;
/** Next to the syllables before them the ones that follow lie this near to where they are expected, in milliseconds. */
const SAME = 10;
/** Music that nobody holds still changes its speed by about this share while a beat goes by, and by twice as much in four. */
const WANDERS = 0.0005;
/** So much likelier than one slot earlier or later a piece has to be, as a logarithm, before a joint in the middle of a verse counts as sure. */
const FIRMLY = 3;
/** And so much likelier than any other what taps on the beat say about the joints before them. */
const SETTLED = 1.5;
/** That the music stands still for a moment before it goes on is this unlikely, as a logarithm: it is taken to happen in one break out of twenty. */
const STOPS = 3;
/** So many taps on the beat after a syllable say where the beat is, and with so many of them it is known from there on. */
const SOME = 8;
/**
 * And after so many of them in a row it can be told whether the music still has the beat it had. It has
 * another one where theirs is off by more than so many times what is uncertain about it.
 */
const ANEW = 6;
const APART = 3;
/** A hand on the beat scatters this much, in milliseconds. A tap three times as far off is none. */
const ON_BEAT = 30;
/** And as a share of a beat: one that is this far from it says nothing about where it is. */
const STRAY = 0.2;
/** What a hand usually scatters around a line, in milliseconds, and for how many taps' worth of evidence that counts. */
const USUAL = { spread: 28, worth: 4 } as const;
/** A beat that is known this well a thousand beats on, in milliseconds, is one that the app keeps itself. */
const EXACT = 3;

/** Something that was tapped: a syllable, or the beat once more after the verse had begun. */
export interface Tapped {
  t: number;
  isStroke: boolean;
}

/** Where it lies, in slots from the first beat that was tapped, and by which line. */
interface Placed extends Tapped {
  place: number;
  line: Line;
}
interface Line {
  first: number;
  /** The length of a slot, in milliseconds. */
  ms: number;
}

/** Where the line has run on alone into the next piece. */
interface Joint {
  /** The first tap behind it. */
  from: number;
  /** How far the piece lay from where it was expected, and how far it might have, in milliseconds. */
  by: number;
  doubt: number;
  isSure: boolean;
}

/** A place from which on everything may lie too early or too late, and by how many slots: one, or a whole beat. */
interface Open {
  /** The first tap behind it. */
  from: number;
  by: number;
}

/** How far a verse has been laid down. */
export interface Trail {
  cut: Cut;
  points: readonly Placed[];
  /** The joints that no later tap on the beat has confirmed. */
  joints: readonly Joint[];
  /** The taps on the beat that came after them, and what they say. Nothing is moved before that is certain, or before a syllable comes. */
  heard: readonly number[];
  guess: Guess | null;
  /** What will stay in doubt: the beat was tapped after it, and did not settle it. */
  open: readonly Open[];
  /** How well it fits so far, as a logarithm. */
  fit: number;
  /** The first tap since the music has had the beat it has now: a song may change to another one half way. */
  since: number;
  /** For how long the music has stood still in its breaks until now, in milliseconds. Every tap is taken to have come that much sooner. */
  stood: number;
  /** How far it had been laid down when the last syllable came, before any tap on the beat had a say in it. */
  spoken: Pick<Trail, 'points' | 'joints' | 'open'>;
  /** Where the beat goes from here, and what is known of the hand. */
  line: Beat;
  hand: Hand;
  /** How much later than usual this hand is on syllables than on beats, in milliseconds. */
  lag: number;
}

export interface Followed {
  /** The slot of each syllable, counted from the first beat that was tapped, and how far behind it it was, in milliseconds. */
  slots: number[];
  off: number[];
  /** How long a slot is on average, in milliseconds. */
  ms: number;
  /** The syllables from which on everything may lie too early or too late, and by how many slots. */
  unsure: { at: number; by: number }[];
  /** How well all of it fits. The higher of two fits to the same taps is the better one, by its logarithm. */
  fit: number;
}

/** The line through what has been laid down, as a beat that was tapped. */
function lineThrough(points: readonly Placed[], cut: Cut, reach: number): Beat {
  const last = points.at(-1)!.place / cut;
  const at = points.flatMap(({ t, place, isStroke }) => {
    const k = isStroke ? Math.round(place / cut) : Math.round(place) / cut;
    const isStray = isStroke && Math.abs(place / cut - k) > STRAY;
    return isStray ? [] : [{ t, k, weight: Math.exp((k - last) / reach) }];
  });
  const sum = (of: (one: (typeof at)[number]) => number) =>
    at.reduce((all, one) => all + one.weight * of(one), 0);
  const taps = sum(() => 1);
  const middle = sum(({ k }) => k) / taps;
  const moment = sum(({ t }) => t) / taps;
  const width = sum(({ k }) => (k - middle) ** 2);
  const ms = sum(({ k, t }) => (k - middle) * (t - moment)) / width;
  const first = moment - middle * ms;
  const off = sum(({ k, t }) => (t - first - k * ms) ** 2);
  const { spread, worth } = USUAL;
  return {
    first,
    ms,
    spread: Math.sqrt((worth * spread ** 2 + off) / (worth + Math.max(0, taps - 2))),
    taps,
    last,
    middle,
    width,
  };
}

/** How far the length of a beat is uncertain, in milliseconds. */
const slopeError = (line: Beat) => errorAt({ ...line, taps: Infinity }, line.middle + 1);

/**
 * Where the music goes from here. Where all that lies behind keeps to one line,
 * it is that line. Where the speed has changed on the way only the last few bars
 * count, and it is taken to go on changing as much as it has.
 */
function goesOn(points: readonly Placed[], cut: Cut): Beat {
  const [all, near] = [lineThrough(points, cut, FAR), lineThrough(points, cut, NEAR)];
  const { last } = near;
  const [apart, turned] = [momentOf(all, last) - momentOf(near, last), all.ms - near.ms];
  const wander = WANDERS * near.ms;
  if (Math.abs(apart) <= errorAt(near, last) && Math.abs(turned) <= slopeError(near))
    return { ...all, wander };
  const behind = Math.min(FAR, last - points[0]!.place / cut);
  return { ...near, wander: Math.max(wander, Math.abs(turned) / Math.sqrt(behind / 3)) };
}

/**
 * How well some taps on the beat go with one, as a logarithm, by how far each
 * lies from it in milliseconds. The same hand may be early or late on all of
 * them, so that many together say hardly more about that than a few.
 */
function goesWith(off: readonly number[]): number {
  const middle = off.reduce((sum, d) => sum + d, 0) / off.length;
  const apart = off.reduce((sum, d) => sum + Math.min(9, ((d - middle) / ON_BEAT) ** 2), 0);
  return -(middle ** 2 / (ON_BEAT ** 2 / off.length + FOLLOWS.spread ** 2) + apart) / 2;
}

/** How far some places lie from whole beats, in beats, and what all of them have in common: the music may have stopped for so long. */
const besideBeats = (places: readonly number[], by: number, cut: Cut) =>
  places.map((place) => (place + by) / cut - Math.round((place + by) / cut));
function inCommon(beside: readonly number[]): number {
  const turn = beside.map((d) => 2 * Math.PI * d);
  const sum = (of: (angle: number) => number) => turn.reduce((all, angle) => all + of(angle), 0);
  return Math.atan2(sum(Math.sin), sum(Math.cos)) / (2 * Math.PI);
}

/** What taps on the beat say about all that lies before them. */
interface Guess {
  /** Behind which joint everything has slipped, and by how many slots. Less than nothing where none has. */
  joint: number;
  by: number;
  /** Or for how long the music stopped before it went on, in milliseconds. */
  stop: number;
  isSure: boolean;
  /** What else might be. */
  open: Open[];
}

/**
 * What taps on the beat say about the joints before them: by how many slots everything behind one of
 * them has slipped. Which of the beats it is they cannot say, as one of them sounds like the next.
 * Where that is open, it is the joint behind which everything may lie a whole beat too early or too late.
 */
function guessFrom(joints: readonly Joint[], places: readonly number[], cut: Cut, ms: number) {
  // Moved by so many slots, their places have to come out as whole beats.
  const heard = (by: number) =>
    goesWith(besideBeats(places, by, cut).map((beside) => beside * cut * ms));
  const found = [{ joint: -1, by: 0, stop: 0, fit: heard(0) }];
  for (let by = -cut; by <= cut; by += 1)
    if (by !== 0)
      joints.forEach((one, joint) => {
        const unlikely = ((one.by - by * ms) ** 2 - one.by ** 2) / (2 * one.doubt ** 2);
        found.push({ joint, by, stop: 0, fit: heard(by) - unlikely });
      });
  // Or nothing has slipped, and the music stood still for a moment before it went on.
  const stop = inCommon(besideBeats(places, 0, cut)) * cut;
  found.push({ joint: -1, by: 0, stop: stop * ms, fit: heard(-stop) - STOPS });
  const best = found.reduce((one, other) => (other.fit > one.fit ? other : one));
  const others = found.filter((one) => one !== best && best.fit - one.fit <= SETTLED);
  const isByBeat = ({ joint, by, stop }: (typeof found)[number]) =>
    stop === best.stop &&
    (by - best.by) % cut === 0 &&
    (joint === best.joint || Math.min(joint, best.joint) < 0);
  const open = others.flatMap((one): Open[] => {
    const joint = joints[Math.max(one.joint, best.joint)];
    return joint ? [{ from: joint.from, by: isByBeat(one) ? cut : 1 }] : [];
  });
  const { joint, by } = best;
  return { joint, by, stop: best.stop, isSure: others.every(isByBeat), open: open.slice(0, 1) };
}

/** Joints in the middle of which nothing settled where the slots lie. */
const unsettled = (joints: readonly Joint[]): Open[] =>
  joints.filter(({ isSure }) => !isSure).map(({ from }) => ({ from, by: 1 }));

/**
 * Taps on the beat after a verse, laid down by a beat of their own where they do not keep to the one
 * there was: the music has another speed now. Null where they do.
 */
function laidAnew(old: Beat, run: readonly Tapped[], cut: Cut): Placed[] | null {
  const tapped = run.length < ANEW ? null : fitBeat(run.map(({ t }) => t));
  if (!tapped) return null;
  // Tapped on every other beat, or twice on each, it is the same beat still.
  const own = fasterBeat(tapped, 2 ** Math.round(Math.log2(tapped.ms / old.ms)));
  const beat = Math.round((own.first - old.first) / old.ms);
  const apart = Math.hypot(
    slopeError(own),
    slopeError(old),
    (old.wander ?? 0) * Math.sqrt(own.last),
  );
  if (Math.abs(own.ms - old.ms) <= APART * apart) return null;
  const now = { first: own.first - beat * own.ms, ms: own.ms / cut };
  return run.map((one) => ({ ...one, place: (one.t - now.first) / now.ms, line: now }));
}

export const setOut = (beat: Beat, cut: Cut, hand: Hand = FOLLOWS): Trail => ({
  cut,
  points: [],
  joints: [],
  heard: [],
  guess: null,
  open: [],
  fit: 0,
  since: 0,
  stood: 0,
  spoken: { points: [], joints: [], open: [] },
  line: beat,
  hand,
  lag: 0,
});

/** Up to which moment the taps belong to the piece that begins with this one. */
export const pieceEnd = ({ line, points }: Trail, begin: number): number =>
  begin + (points.length === 0 ? FIRST : NEXT) * line.ms;

/** The number of the last syllable among some taps. */
const lastSyllable = (points: readonly Tapped[]) =>
  points.findLastIndex(({ isStroke }) => !isStroke);

/** A beat that the app keeps itself stays where it is: only the hand can be found out. */
const isExact = (line: Beat) => errorAt(line, line.middle + 1000) < EXACT;

/**
 * What the taps on the beat make likeliest is taken as given from here on: what has slipped is moved,
 * and a stop of the music is taken out. What else it might have been stays in doubt.
 */
function decided(trail: Trail): Trail {
  const { cut, guess, joints, since } = trail;
  if (!guess) return trail;
  const { joint, by } = guess;
  const stop = isExact(trail.line) ? 0 : guess.stop;
  const from = joints[joint]?.from ?? Infinity;
  const lastOne = lastSyllable(trail.points);
  const points = trail.points.map((one, i) => {
    const { first, ms } = one.line;
    const moved =
      i < from ? one : { ...one, place: one.place + by, line: { first: first - by * ms, ms } };
    return i <= lastOne ? moved : { ...moved, t: one.t - stop, place: moved.place - stop / ms };
  });
  return {
    ...trail,
    points,
    joints: [],
    heard: [],
    guess: null,
    open: [...trail.open, ...(guess.isSure ? [] : unsettled(joints)), ...guess.open],
    stood: trail.stood + stop,
    line: isExact(trail.line) ? trail.line : goesOn(points.slice(since), cut),
  };
}

/** Lays down one more piece. */
export function goOn(trail: Trail, tapped: readonly Tapped[]): Trail {
  // Taps on the beat before the first syllable say how the beat went on until then, and nothing
  // about where the syllables lie on it.
  const begins = tapped.findIndex(({ isStroke }) => !isStroke);
  if (begins > 0) return goOn(goOn(trail, tapped.slice(0, begins)), tapped.slice(begins));
  const at = begins < 0 ? trail : decided(trail);
  const { cut, line, hand, points, stood } = at;
  const syllables = tapped.filter(({ isStroke }) => !isStroke).map(({ t }) => t - stood);
  let { lag, fit, since, spoken } = at;
  const joints = [...at.joints];
  let late = hand.late;
  let laid: Line = { first: line.first + late, ms: line.ms / cut };
  if (syllables.length > 0) {
    const found = snap(line, syllables, cut, hand);
    joints.push({
      from: points.length,
      by: found.late - late,
      doubt: found.doubt,
      isSure: found.margin > (points.length > 0 ? FIRMLY : SURELY),
    });
    laid = { first: found.first, ms: found.ms };
    late = found.late;
    fit += found.fit;
    // The beat was tapped and then the first syllables: how far they lie apart is what this hand does.
    // The part of it that the uncertain beat does not explain.
    if (points.length === 0) lag = (hand.spread / found.doubt) ** 2 * (late - hand.late);
  }
  const its = tapped.map((one) => ({ ...one, t: one.t - stood + (one.isStroke ? lag : 0) }));
  const placed: Placed[] = [
    ...points,
    ...its.map((one) => ({ ...one, place: (one.t - laid.first) / laid.ms, line: laid })),
  ];
  const lastOne = lastSyllable(placed);
  if (syllables.length > 0)
    spoken = { points: placed.slice(0, lastOne + 1), joints, open: at.open };
  const next = {
    ...at,
    points: placed,
    joints,
    fit,
    spoken,
    hand: { late: isExact(line) ? late : 0, spread: SAME },
    lag,
  };
  const goes = (all: readonly Placed[]) => (isExact(line) ? line : goesOn(all.slice(since), cut));

  const [before, run] = [spoken.points.slice(since), placed.slice(lastOne + 1)];
  const anew =
    isExact(line) || before.length === 0 ? null : laidAnew(goes(spoken.points), run, cut);
  if (anew) {
    // Taps on another beat say nothing about the verse before them: it stays as it was.
    since = lastOne + 1;
    return {
      ...next,
      points: [...spoken.points, ...anew],
      joints: [],
      heard: [],
      guess: null,
      open: [...spoken.open, ...unsettled(spoken.joints)],
      since,
      line: goes([...spoken.points, ...anew]),
    };
  }
  // The first few after a syllable show where the beat is. The line then goes on through them, and those
  // that follow would only say the same as it does. With no joint before them they settle nothing.
  if (run.length === 0 || joints.length === 0)
    return { ...next, heard: [], guess: null, line: goes(placed) };
  const heard = run.slice(0, SOME).map((_, i) => lastOne + 1 + i);
  const guess = guessFrom(
    joints,
    heard.map((i) => placed[i]!.place),
    cut,
    laid.ms,
  );
  const waits = { ...next, heard, guess, line: goes(spoken.points) };
  return guess.isSure || run.length >= SOME ? decided(waits) : waits;
}

/**
 * Lays a verse on its slots. `strokes` are taps on the beat that came after the
 * verse had begun: in its breaks, or once more after its end.
 */
export function follow(
  beat: Beat,
  taps: readonly number[],
  cut: Cut,
  hand: Hand = FOLLOWS,
  strokes: readonly number[] = [],
): Followed {
  const all: Tapped[] = [
    ...taps.map((t) => ({ t, isStroke: false })),
    // A syllable is tapped a little later than a beat. With that added all of them lie on one line.
    ...strokes.map((t) => ({ t: t + hand.late, isStroke: true })),
  ].sort((a, b) => a.t - b.t);
  let trail = setOut(beat, cut, hand);
  for (let from = 0; from < all.length;) {
    const end = pieceEnd(trail, all[from]!.t);
    let to = from + 1;
    while (to < all.length && all[to]!.t < end) to += 1;
    trail = goOn(trail, all.slice(from, to));
    from = to;
  }
  trail = decided(trail);
  const syllables = trail.points.filter(({ isStroke }) => !isStroke);
  const slots = shareOut(syllables.map(({ place }) => place));
  const off = syllables.map(({ t, line }, i) => t - line.first - slots[i]! * line.ms);

  const span = slots.at(-1)! - slots[0]!;
  const whole = syllables.at(-1)!.t - off.at(-1)! - (syllables[0]!.t - off[0]!);
  return {
    slots,
    off,
    ms: span > 0 ? whole / span : syllables[0]!.line.ms,
    unsure: [...trail.open, ...unsettled(trail.joints)].map(({ from, by }) => ({
      at: trail.points.slice(0, from).filter(({ isStroke }) => !isStroke).length,
      by,
    })),
    fit: trail.fit,
  };
}

/** Laid with four slots to a beat, unless three fit clearly better. */
export function followAny(
  beat: Beat,
  taps: readonly number[],
  hand?: Hand,
  strokes?: readonly number[],
): Followed & { cut: Cut } {
  const [three, four] = ([3, 4] as const).map((cut) => ({
    ...follow(beat, taps, cut, hand, strokes),
    cut,
  }));
  return three!.fit - four!.fit > CLEARLY ? three! : four!;
}
