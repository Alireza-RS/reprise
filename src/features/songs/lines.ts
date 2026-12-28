// How the bars of a piece are laid on the lines that there is room for. It is
// known before anything is drawn, so that a few lines can be chosen from a long
// piece, and the ones that sound be drawn alone.

import { useEffect, useMemo, useState } from 'preact/hooks';
import { viewWindow } from '../../app/host';
import { isOn, pageBarNow } from '../../app/player';
import { sheetOf, type Stretch } from '../../engine/score/excerpt';
import { linesIn, needOfViews, settingOf } from '../../engine/score/room';
import type { Score } from '../../engine/score/score';
import type { Sheet } from '../../engine/score/sheet';
import { viewAt, type Laying } from '../../engine/songs/views';

/** How long the lines are taken to be, in the units of the drawing library, until it is known. */
const USUAL = 600;

/** The lines of a sheet of which some voices are seen in each bar, and `own` at rest. */
export function useLines(
  sheet: Sheet,
  seen: readonly (readonly number[])[],
  own: readonly number[],
) {
  // Nothing grows or shrinks when it begins to play, or when the first line goes out of sight.
  const { need, each } = useMemo(() => needOfViews(sheet, seen, own), [sheet, seen, own]);
  const [long, onLong] = useState(USUAL);
  const setting = useMemo(() => settingOf(need, long), [need, long]);
  const linesFrom = useMemo<Laying['linesFrom']>(
    () => (voices, from) => linesIn(each.get(voices)!.slice(from), setting).map((b) => from + b),
    [each, setting],
  );
  return { need, bars: setting.bars, linesFrom, onLong };
}

/** Of a long piece that is seen as a whole so many bars are drawn first, and all of it so many ms later. */
const FIRST = 80;
const SOON = 50;

/**
 * How many bars of a piece are to be drawn just now, where all of it is wanted: null for all of them. The longest
 * pieces take a second, and whoever has opened a window for them sees their beginning meanwhile.
 */
export function useFirstBars(many: number, isWanted = true): number | null {
  const [isWhole, setIsWhole] = useState(!isWanted || many <= FIRST);
  useEffect(() => {
    if (isWhole) return;
    const view = viewWindow();
    const soon = view.setTimeout(() => setIsWhole(true), SOON);
    return () => view.clearTimeout(soon);
  }, []);
  return isWhole ? null : Math.min(many, FIRST);
}

/** Notes that stand in a text of their own. */
export interface Text {
  score: Score;
  /** Which of its voices are seen. */
  voices: readonly number[];
  /** How many bars of the piece have been played when its first one begins. */
  before: number;
}

/**
 * A few lines of a text: the bars `rest` for as long as the piece is silent, and while it plays as many
 * lines, the first of them the one that sounds. Null, and then `at` as well, where all of it is seen.
 */
export function useFewLines({ score, voices, before }: Text, rest: Stretch | null, piece: string) {
  const sheet = sheetOf(score);
  const seen = useMemo(() => sheet.bars.map(() => voices), [sheet, voices]);
  const { need, linesFrom, onLong } = useLines(sheet, seen, voices);
  const plays = rest !== null && isOn(piece);
  if (!plays) return { at: rest, plays, isLater: false, need, onLong };
  const many = linesFrom(voices, rest.from).filter((start) => start <= rest.to).length;
  const bar = Math.max(0, Math.min(sheet.bars.length - 1, pageBarNow.value - before));
  const at: Stretch = viewAt(seen, { ...rest, voices }, bar, { linesFrom, linesOf: () => many });
  /** Whether its time signature stood at the head of an earlier line. */
  const isLater = at.from > rest.from && !sheet.bars[at.from]!.meter;
  return { at, plays, isLater, need, onLong };
}
