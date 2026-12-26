// Some bars of a page, drawn as notes. While the piece plays that they belong
// to, they are the bars that sound, turned like the pages of a book, and what
// sounds in them is lit.

import { useLayoutEffect, useMemo, useRef } from 'preact/hooks';
import { barNow, isOn } from '../../app/player';
import type { Mark } from '../../engine/player/piece';
import { charIn, writeSheet } from '../../engine/score/abc';
import { onlyVoices, someBars, type Sheet } from '../../engine/score/sheet';
import { barsAround, type Few, type Finder } from '../../engine/songs/offer';
import { Notation } from '../../ui/Notation';

export function Bars(props: {
  page: Sheet;
  /** The bars that are seen while nothing plays. */
  first: Few;
  /** How many are seen together once the piece has come beyond those. */
  turns: number;
  /** The piece, by its name, and where a place of it stands on this page. */
  piece: string;
  find: Finder;
  /** Only the tune is drawn. */
  isTune?: boolean;
  label: string;
  size?: number;
  follow?: boolean;
}) {
  const { page, first, turns, piece, find, isTune = false } = props;
  const plays = isOn(piece);
  const bar = plays ? find({ voice: 0, bar: barNow.value, event: 0 })?.bar : undefined;
  const [from, to] = bar === undefined ? first : barsAround(page, first, bar, turns);
  const written = useMemo(() => {
    const seen = isTune ? onlyVoices(page, [0]) : page;
    return writeSheet(someBars(seen, from, to), { bare: true, open: to < page.bars.length - 1 });
  }, [page, isTune, from, to]);
  const charOf = useMemo(() => {
    const char = charIn(written);
    return (mark: Mark) => {
      const at = typeof mark === 'number' ? null : find(mark);
      return at && char({ ...at, bar: at.bar - from });
    };
  }, [written, find, from]);
  // The next bars may need less room than these. What stands below is not to jump up and down for that.
  const box = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const { style, offsetHeight } = box.current!;
    style.minHeight = plays ? `${offsetHeight}px` : '';
  }, [plays, written]);
  return (
    <div ref={box}>
      <Notation
        abc={written.abc}
        label={props.label}
        lit={{ piece, charOf }}
        {...(props.size ? { size: props.size } : {})}
        {...(props.follow ? { follow: true } : {})}
      />
    </div>
  );
}
