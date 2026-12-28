// Where the signs at the notes stand: trills, fermatas, the fingers. The
// drawing library puts each one right over its own note and knows nothing of
// what else is there. So where two voices share a staff, the signs of the lower
// one lay on the notes of the upper one. Here they stand under the staff, as in
// print, and so do the fingers of a left hand. Then every sign moves away from
// the staff until it lies on nothing.
//
// Heights are counted as the library counts them, in steps of the scale: the
// lines of the staff are at 2, 4, 6, 8 and 10.

/** What is drawn at a note, piece by piece: heads, a stem, an accidental, a sign. */
interface Part {
  x: number;
  dx: number;
  w: number;
  realWidth?: number;
  /** Its middle, and how far it reaches. What has a place of its own above or below all notes has none yet. */
  pitch?: number;
  top?: number;
  bottom?: number;
  type: string;
  /** The name of its shape, or a text. */
  c: string | null;
  klass?: string;
  position?: string;
  scalex: number;
  scaley: number;
}
/** A note, a rest, a bar line, a clef. */
interface Item {
  type: string;
  top?: number;
  bottom?: number;
  children: Part[];
}
interface Beam {
  stemsUp: boolean;
  beams: { startX: number; endX: number; startY: number; endY: number }[];
}
/** The curve of a tie or a slur. It knows how to find its ends. */
interface Curve {
  type: 'TieElem';
  anchor1?: { pitch: number };
  anchor2?: { pitch: number };
  internalNotes: readonly unknown[];
  isTie?: boolean;
  above: boolean;
  startX: number;
  endX: number;
  startY: number;
  endY: number;
  top?: number;
  bottom?: number;
  calcTieDirection(): void;
  calcSlurDirection(): void;
  calcX(from: number, to: number): void;
  calcTieY(): void;
  calcSlurY(): void;
  avoidCollisionAbove(): void;
}
interface Triplet {
  type: 'TripletElem';
  hasBeam: boolean;
  /** Without a beam: whether its bracket stands over the notes. */
  up?: boolean;
  xTextPos: number;
  yTextPos: number;
  startNote: number;
  endNote: number;
  anchor1?: { x: number; parent: { beam?: Beam } };
  anchor2?: { x: number; w: number };
  top?: number;
  bottom?: number;
}
/** The letters for loud and soft at a note, over the staff or under it. */
interface Letters {
  type: 'DynamicDecoration';
  dec: string;
  anchor: { x: number };
  volumeHeightAbove?: number;
  top?: undefined;
  bottom?: undefined;
}
interface Voice {
  /** Its place on its own staff, from 0. */
  voicenumber: number;
  startx: number;
  w: number;
  top: number;
  bottom: number;
  staff: Staff;
  children: Item[];
  beams: readonly (Beam | string)[];
  otherchildren: readonly (
    Curve | Triplet | Letters | { type: string; top?: number; bottom?: number } | string
  )[];
}
interface Staff {
  top: number;
  bottom: number;
  voices: readonly number[];
  /** Into how many rows the words over it go, and how much room those under it take that are sung. */
  specialY: { chordLines: { above: number }; lyricHeightBelow: number };
}
/** A word over the staff, or the name of a chord. */
interface Said extends Part {
  /** Its row, counted from the top. */
  lane?: number;
  /** How high a row is. */
  height: number;
  chordHeightAbove: number;
  dim: { font: { size: number } };
  getChordDim(): { left: number; right: number };
}
/** A syllable under the staff, or one for each verse. */
interface Sung extends Part {
  lyricHeightBelow: number;
  voiceNumber: number;
  /** How far under the words of the first voice it stands. */
  under?: number;
}
/** A line of music: all its staves, one under the other. */
export interface Lines {
  voices: Voice[];
  staffs: Staff[];
  brace?: readonly { startVoice?: Voice; endVoice?: Voice }[];
}

const STAFF = [2, 10] as const;
/** So many pixels of the drawing are one step of the scale. */
const STEP = 3.875;
/** Air around a sign, up and down and to both sides. */
const AIR = 0.7;
const BESIDE = 1;
/** And between two words of a row. */
const BETWEEN = 4;
/** The fingers are the figures of a time signature, but smaller: how wide those are, how high, and how much smaller. */
const FIGURES = [10.8, 8.9, 10.8, 9.7, 11.8, 10.2];
const FIGURE_HEIGHT = 15 / STEP;
const SMALLER = 0.68;
/** How wide the letters for loud and soft are, and the room between two that stand side by side. */
const LETTERS: Readonly<Record<string, number>> = { p: 14.7, m: 16.7, f: 16.2, s: 6.7, z: 8.6 };
const APART = 3;
/** What is drawn higher up or further down than the library reckons with, and by how much. */
const REACH: Readonly<Record<string, readonly [up: number, down: number]>> = {
  'rests.16th': [-1.2, 1.2],
  'rests.64th': [-1.2, 1.2],
  'scripts.sforzato': [1, 1],
};
/** What hangs over the staff is turned round under it. */
const TURNED: Readonly<Record<string, string>> = {
  'scripts.ufermata': 'scripts.dfermata',
  'scripts.umarcato': 'scripts.dmarcato',
};

const isSign = ({ klass, c }: Part): boolean => klass === 'ornament' && c !== 'scripts.arpeggio';
const isFinger = ({ type, c }: Part): boolean => type === 'decoration' && /^[0-5]$/.test(c ?? '');
/** (These go for all voices.) */
const isForAll = ({ c }: Part): boolean => /^scripts\.(segno|coda)$/.test(c ?? '');

/** Whether a staff is the lowest of several that are held together by a brace: there the left hand plays. */
const isLeft = ({ brace }: Lines, staff: Staff): boolean =>
  brace?.some(
    ({ startVoice, endVoice }) => endVoice?.staff === staff && startVoice?.staff !== staff,
  ) ?? false;

const hasNotes = ({ children }: Voice): boolean => children.some(({ type }) => type === 'note');

/** Before anything is laid out: says of each sign on which side of the staff it stands, and makes figures of the fingers. */
export function sideSigns(line: Lines): void {
  for (const voice of line.voices) {
    const isLow = voice.voicenumber > 0;
    const others = voice.staff.voices.map((v) => line.voices[v]!).filter((one) => one !== voice);
    const isUnder = isLow || (isLeft(line, voice.staff) && !others.some(hasNotes));
    for (const item of voice.children) {
      for (const part of item.children) {
        const [up, down] = REACH[part.c ?? ''] ?? [];
        if (!up || !down || !isFixed(part)) continue;
        part.top += up;
        part.bottom -= down;
        item.top = Math.max(item.top ?? part.top, part.top);
        item.bottom = Math.min(item.bottom ?? part.bottom, part.bottom);
      }
      const signs = item.children.filter(isSign);
      if (signs.length === 0) continue;
      const fingers = signs.filter(isFinger);
      for (const sign of signs) {
        const isOne = fingers.includes(sign);
        if (item.type !== 'bar' && !isForAll(sign) && (isOne ? isUnder : isLow)) {
          sign.position = 'below';
          sign.c = TURNED[sign.c ?? ''] ?? sign.c;
        }
        if (!isOne) continue;
        const width = FIGURES[Number(sign.c)]! * SMALLER;
        Object.assign(sign, { type: 'symbol', scalex: SMALLER, scaley: SMALLER, w: width });
        sign.dx -= width / 2;
        const half = (FIGURE_HEIGHT * SMALLER) / 2;
        [sign.bottom, sign.top] = [sign.pitch! - half, sign.pitch! + half];
      }
      // Under the staff the lowest key of a chord has the lowest finger as well.
      if (isUnder && fingers.length > 1) {
        const others = [...fingers].reverse();
        item.children = item.children.map((part) =>
          fingers.includes(part) ? others.shift()! : part,
        );
      }
      stack(item);
    }
  }
}

const isLow = ({ position }: Part): boolean => position === 'below';
/** What is fixed at a note. Words, letters and syllables have rows of their own, above or below everything. */
const isFixed = (part: Part): part is Part & { top: number; bottom: number } =>
  !isSign(part) && part.top !== undefined && part.bottom !== undefined;

/** How far the fixed parts of a note reach. (A sharp or a flat stands beside it.) */
function reachOf({ children }: Item): [bottom: number, top: number] {
  const fixed = children.filter(isFixed).filter(({ c }) => !c?.startsWith('accidentals.'));
  return [
    Math.min(STAFF[0] - 1 + AIR, ...fixed.map(({ bottom }) => bottom)),
    Math.max(STAFF[1] + 1 - AIR, ...fixed.map(({ top }) => top)),
  ];
}

/** Moves a sign so that the side which looks to the staff comes to a height. */
function moveTo(sign: Part, near: number): void {
  const by = near - (isLow(sign) ? sign.top! : sign.bottom!);
  sign.pitch! += by;
  sign.top! += by;
  sign.bottom! += by;
}

/** Puts the signs of a note one behind the other, away from the staff. `clear` finds the next free place. */
function stack(item: Item, clear = (_: Part, near: number): number => near): void {
  const near = reachOf(item);
  for (const sign of item.children.filter(isSign)) {
    const side = isLow(sign) ? 0 : 1;
    const way = side ? 1 : -1;
    moveTo(sign, clear(sign, near[side] + way * AIR));
    near[side] = side ? sign.top! : sign.bottom!;
  }
  // (With some air, or they would touch those of the next staff.)
  const all = item.children.filter(({ top }) => top !== undefined);
  item.top = Math.max(...all.map((part) => part.top! + (isSign(part) ? AIR : 0)));
  item.bottom = Math.min(...all.map((part) => part.bottom! - (isSign(part) ? AIR : 0)));
}

/** Something that is in the way, from left to right: how low and how high it reaches at each of some places. */
type Bar = readonly (readonly [x: number, low: number, high: number])[];

/** The lowest and the highest place that something takes up between two others. */
function between(bar: Bar, left: number, right: number): [low: number, high: number] | null {
  const [first, last] = [bar[0]!, bar.at(-1)!];
  if (last[0] < left || first[0] > right) return null;
  const at = (x: number) => {
    const i = Math.max(
      1,
      bar.findIndex((one) => one[0] >= x),
    );
    const [a, b] = [bar[i - 1]!, bar[i]!];
    const share = b[0] > a[0] ? (x - a[0]) / (b[0] - a[0]) : 0;
    return [a[1] + share * (b[1] - a[1]), a[2] + share * (b[2] - a[2])] as const;
  };
  const ends = [Math.max(left, first[0]), Math.min(right, last[0])].map(at);
  const inside = bar.flatMap(([x, low, high]) => (x > left && x < right ? [[low, high]] : []));
  const all = [...ends, ...inside];
  return [Math.min(...all.map(([low]) => low!)), Math.max(...all.map(([, high]) => high!))];
}

/** From where to where a part is drawn. A text without a width stands in the middle of its place. */
function widthOf({ x, w, realWidth, type, c }: Part): [left: number, right: number] {
  if (type !== 'decoration') return [x, x + Math.max(w, realWidth ?? 0, 1)];
  const half = 3.5 * (c?.length ?? 1);
  return [x - half, x + half];
}

/** The curve of a slur, as the library will draw it, in a few places from its beginning to its end. */
function curveOf(slur: Curve, from: number, to: number): Bar {
  const { anchor1, anchor2, internalNotes } = slur;
  slur.isTie =
    !anchor1 || !anchor2 || (anchor1.pitch === anchor2.pitch && internalNotes.length === 0);
  if (slur.isTie) slur.calcTieDirection();
  else slur.calcSlurDirection();
  slur.calcX(from, to);
  if (slur.isTie) slur.calcTieY();
  else slur.calcSlurY();
  slur.avoidCollisionAbove();
  const way = slur.above ? 1 : -1;
  const away = way * (slur.isTie ? 1.2 : 1.5);
  const [x1, x2] = [slur.startX + 6, slur.endX + 4];
  const [y1, y2] = [STEP * (slur.startY + away), STEP * (slur.endY + away)];
  const length = Math.hypot(x2 - x1, y2 - y1) || 1;
  const [ux, uy] = [(x2 - x1) / length, (y2 - y1) / length];
  const flat = length / 3.5;
  const high = way * Math.min(slur.isTie ? 10 : 25, Math.max(4, flat));
  const xs = [x1, x1 + flat * ux - high * uy, x2 - flat * ux - high * uy, x2];
  const ys = [y1, y1 + flat * uy + high * ux, y2 - flat * uy + high * ux, y2];
  const bend = (at: readonly number[], t: number) =>
    (1 - t) ** 3 * at[0]! +
    3 * (1 - t) ** 2 * t * at[1]! +
    3 * (1 - t) * t ** 2 * at[2]! +
    t ** 3 * at[3]!;
  return Array.from({ length: 13 }, (_, i) => {
    const y = bend(ys, i / 12) / STEP;
    return [bend(xs, i / 12), y - 0.3, y + 0.3] as const;
  }).sort((a, b) => a[0] - b[0]);
}

/** The number of a triplet, and its bracket, whose ends point to the notes. */
function tripletOf(one: Triplet): Bar[] {
  const { xTextPos: x, yTextPos: y, hasBeam, up, anchor1, anchor2 } = one;
  if (!anchor1 || !anchor2 || !Number.isFinite(x) || !Number.isFinite(y)) return [];
  const number: Bar = [
    [x - 4, y - 1.1, y + 1.6],
    [x + 4, y - 1.1, y + 1.6],
  ];
  if (hasBeam) return [number];
  const [a, b] = [one.startNote, one.endNote];
  const [under, over] = up ? [1.3, 0.2] : [0.2, 1.3];
  const bracket: Bar = [
    [anchor1.x, a - under, a + over],
    [anchor2.x + anchor2.w, b - under, b + over],
  ];
  return [number, bracket];
}

/** Moves the number of a triplet, and its bracket, away from its notes until it lies on nothing. */
function standTriplet(one: Triplet, bars: readonly Bar[]): void {
  const isUp = one.hasBeam ? one.anchor1?.parent.beam?.stemsUp : one.up;
  for (;;) {
    const hits = tripletOf(one).flatMap((mine) =>
      bars.flatMap((bar) => {
        const [left, right] = [
          Math.max(mine[0]![0], bar[0]![0]),
          Math.min(mine[1]![0], bar.at(-1)![0]),
        ];
        if (left > right) return [];
        const [[low, high], [under, over]] = [
          between(mine, left, right)!,
          between(bar, left, right)!,
        ];
        if (low > over + AIR - 1e-6 || high < under - AIR + 1e-6) return [];
        return [isUp ? over + AIR - low : under - AIR - high];
      }),
    );
    if (hits.length === 0) return;
    const by = isUp ? Math.max(...hits) : Math.min(...hits);
    one.yTextPos += by;
    one.startNote += by;
    one.endNote += by;
    one.top = one.yTextPos + 1.6;
    one.bottom = one.yTextPos - 2;
  }
}

/**
 * Two letters at one place, such as sfz and p, stand side by side. What two voices of a staff say alike
 * is said once.
 */
function setLetters(voices: readonly Voice[]): void {
  const all = voices.flatMap((voice) =>
    voice.otherchildren.flatMap((one) =>
      typeof one !== 'string' && one.type === 'DynamicDecoration'
        ? [{ voice, one: one as Letters }]
        : [],
    ),
  );
  const wideOf = ({ dec }: Letters) =>
    [...dec].reduce((sum, letter) => sum + (LETTERS[letter] ?? 0), 0);
  for (const isOver of [true, false]) {
    const row: Letters[] = [];
    const these = all.filter(({ one }) => !!one.volumeHeightAbove === isOver);
    for (const { voice, one } of these.sort((a, b) => a.one.anchor.x - b.one.anchor.x)) {
      const last = row.at(-1);
      const end = last ? last.anchor.x + wideOf(last) + APART : -Infinity;
      if (one.anchor.x < end && one.dec === last?.dec) {
        voice.otherchildren = voice.otherchildren.filter((other) => other !== one);
        continue;
      }
      if (one.anchor.x < end) one.anchor = { x: end };
      row.push(one);
    }
    // (At the end of a line there may be no room to the right.)
    let edge = Math.max(...voices.map(({ w }) => w));
    for (const one of row.reverse()) {
      const x = edge - wideOf(one);
      if (one.anchor.x <= x) break;
      one.anchor = { x };
      edge = x - APART;
    }
  }
}

const isSung = (part: Part): part is Sung => !!(part as Sung).lyricHeightBelow;

/**
 * What is sung stands under the staff, that of each voice in rows of its own. The library keeps no room
 * for those of the lower voices: the letters for loud and soft stood in the middle of them.
 */
function setVerses(staff: Staff, voices: readonly Voice[]): void {
  let under = 0;
  for (const { children } of voices) {
    const words = children.flatMap((item) => item.children.filter(isSung));
    for (const one of words) Object.assign(one, { voiceNumber: 0, under });
    under += Math.max(0, ...words.map(({ lyricHeightBelow }) => lyricHeightBelow));
  }
  if (under > 0) staff.specialY.lyricHeightBelow = under;
}

/** (Which row that is, counts only once the library has said where the first one is.) */
export function lowerVerses({ voices }: Lines): void {
  for (const { children } of voices)
    for (const item of children)
      for (const one of item.children) if (isSung(one)) one.pitch! -= one.under ?? 0;
}

const isSaid = (part: Part): part is Said => !!(part as Said).chordHeightAbove;

/**
 * Puts the words over a staff into rows, so that none lies on another, and the names of chords nearest to
 * the notes. (The library does so voice by voice, and keeps room for the rows of the last voice only.)
 */
function setRows(staff: Staff, voices: readonly Voice[]): void {
  const said = voices.flatMap(({ children }) =>
    children.flatMap((item) => item.children.filter(isSaid)),
  );
  const rows: Said[][] = [];
  const rowOf = new Map<Said, number>();
  const lies = (one: Said, other: Said) => {
    const [a, b] = [one.getChordDim(), other.getChordDim()];
    return a.left < b.right + BETWEEN && b.left < a.right + BETWEEN;
  };
  const names = (one: Said) => (one.type === 'chord' ? 0 : 1);
  for (const one of said.sort((a, b) => names(a) - names(b) || a.x - b.x)) {
    const free = rows.findIndex((row) => !row.some((other) => lies(one, other)));
    const row = free < 0 ? rows.push([]) - 1 : free;
    rows[row]!.push(one);
    rowOf.set(one, row);
  }
  for (const [one, row] of rowOf) one.lane = rows.length - 1 - row;
  // (From row to row it is a quarter more than the size of the letters, and the library keeps room by their height.)
  const [first] = said;
  const more = first ? (1.25 * first.dim.font.size) / STEP / first.height : 1;
  staff.specialY.chordLines.above = 1 + Math.max(0, rows.length - 1) * Math.max(1, more);
}

const isPlayed = ({ type }: Item): boolean => type === 'note' || type === 'rest';

/** What the notes of a voice and their beams take up. */
function barsOf({ beams }: Voice, items: readonly Item[]): Bar[] {
  const bars = items.flatMap(({ children }) =>
    children.filter(isFixed).map((part): Bar => {
      const [left, right] = widthOf(part);
      const [low, high] = [Math.min(part.bottom, part.top), Math.max(part.bottom, part.top)];
      const thin = Math.max(0, 0.5 - (high - low) / 2);
      return [
        [left, low - thin, high + thin],
        [right, low - thin, high + thin],
      ];
    }),
  );
  for (const beam of beams)
    if (typeof beam !== 'string')
      for (const { startX, endX, startY, endY } of beam.beams) {
        const [under, over] = beam.stemsUp ? [1, 0] : [0, 1];
        bars.push([
          [startX, startY - under, startY + over],
          [endX, endY - under, endY + over],
        ]);
      }
  return bars;
}

/**
 * Moves the rests of a voice out of the way of what the other voices of its staff play: those of the
 * first voice up, all others down, from line to line. (The library did so when it was too late: neither
 * the staff nor what stands under it was told.)
 */
function standRests({ voicenumber, children }: Voice, others: readonly Bar[]): void {
  const by = voicenumber > 0 ? -2 : 2;
  for (const item of children) {
    const rest = item.children.filter(isFixed).find(({ c }) => c?.startsWith('rests.'));
    if (!rest) continue;
    const [left, right] = widthOf(rest);
    const inTheWay = others.flatMap((bar) => {
      const one = between(bar, left - BESIDE, right + BESIDE);
      return one ? [one] : [];
    });
    while (inTheWay.some(([low, high]) => low < rest.top + AIR && high > rest.bottom - AIR))
      for (const part of item.children) {
        if (!isFixed(part) || (part !== rest && part.c !== 'dots.dot')) continue;
        part.pitch! += by;
        part.top += by;
        part.bottom += by;
      }
    item.top = Math.max(...item.children.filter(isFixed).map(({ top }) => top));
    item.bottom = Math.min(...item.children.filter(isFixed).map(({ bottom }) => bottom));
  }
}

/** Once the notes of a line and their beams have their places: moves each sign to where it lies on nothing. */
export function standSigns(line: Lines): void {
  for (const staff of line.staffs) {
    const voices = staff.voices.map((v) => line.voices[v]!);
    setRows(staff, voices);
    setLetters(voices);
    setVerses(staff, voices);
    for (const voice of voices)
      standRests(
        voice,
        voices
          .filter((one) => one !== voice)
          .flatMap((one) => barsOf(one, one.children.filter(isPlayed))),
      );
    const bars: Bar[] = [];
    const curves: Bar[] = [];
    const triplets: Triplet[] = [];
    for (const voice of voices) {
      const { children, otherchildren, startx, w } = voice;
      bars.push(...barsOf(voice, children));
      for (const other of otherchildren) {
        if (typeof other === 'string') continue;
        if (other.type === 'TripletElem') triplets.push(other as Triplet);
        if (other.type !== 'TieElem') continue;
        const curve = curveOf(other as Curve, startx + 10, w - 1);
        if (!curve.every((place) => place.every(Number.isFinite))) continue;
        curves.push(curve);
        other.top = Math.max(...curve.map(([, , high]) => high));
        other.bottom = Math.min(...curve.map(([, low]) => low));
      }
    }
    for (const one of triplets) {
      standTriplet(one, [...bars, ...curves]);
      bars.push(...tripletOf(one));
    }
    bars.push(...curves);
    for (const { children } of voices)
      for (const item of children) {
        if (!item.children.some(isSign)) continue;
        stack(item, (sign, wished) => {
          const [left, right] = widthOf(sign);
          const height = sign.top! - sign.bottom!;
          const isUnder = isLow(sign);
          let near = wished;
          for (;;) {
            const [low, high] = isUnder ? [near - height, near] : [near, near + height];
            const hit = bars
              .map((bar) => between(bar, left - BESIDE, right + BESIDE))
              .find((one) => one && one[0] < high + AIR - 1e-6 && one[1] > low - AIR + 1e-6);
            if (!hit) break;
            near = isUnder ? hit[0] - AIR : hit[1] + AIR;
          }
          bars.push([
            [left, isUnder ? near - height : near, isUnder ? near : near + height],
            [right, isUnder ? near - height : near, isUnder ? near : near + height],
          ]);
          return near;
        });
      }
    measure(staff, voices);
  }
}

/** How high and how low the voices of a staff reach, now that everything stands where it stands. */
function measure(staff: Staff, voices: readonly Voice[]): void {
  [staff.bottom, staff.top] = STAFF;
  for (const voice of voices) {
    const all = [...voice.children, ...voice.otherchildren].flatMap((one) =>
      typeof one === 'string' ? [] : [one],
    );
    voice.top = Math.max(7, ...all.flatMap(({ top }) => (Number.isFinite(top) ? [top!] : [])));
    voice.bottom = Math.min(
      7,
      ...all.flatMap(({ bottom }) => (Number.isFinite(bottom) ? [bottom!] : [])),
    );
    staff.top = Math.max(staff.top, voice.top);
    staff.bottom = Math.min(staff.bottom, voice.bottom);
  }
}
