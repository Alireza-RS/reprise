// Some bars of a piece, drawn as notes. While it plays they are the bars that
// sound, turned like the pages of a book, of whoever has the tune in them. What
// sounds is lit, and above the staff stands whose notes they are.

import { useLayoutEffect, useMemo, useRef } from 'preact/hooks';
import { isOn, pageBarNow, silent } from '../../app/player';
import type { Mark } from '../../engine/player/piece';
import { charIn, writeSheet } from '../../engine/score/abc';
import { partsAmong } from '../../engine/score/names';
import { needOfViews } from '../../engine/score/room';
import { onlyVoices, someBars, type Sheet } from '../../engine/score/sheet';
import { playersOfSheet } from '../../engine/score/who';
import { seenOf, viewAt, whoIsSeen, type View } from '../../engine/songs/views';
import { Notation } from '../../ui/Notation';

/** The voices of a page whose parts have been switched off in the player. */
function voicesOff(sheet: Sheet, off: ReadonlySet<string>): number[] {
  if (off.size === 0) return [];
  const { heads, lanes } = partsAmong(sheet.voices, playersOfSheet(sheet));
  return lanes.flatMap((lane, v) => (off.has(String(heads[lane])) ? [v] : []));
}

export function Bars(props: {
  /** Everything that is played. */
  sheet: Sheet;
  /** What is seen of it while nothing plays. */
  rest: View;
  /** How many bars are seen together once the piece has come beyond those. */
  turns: number;
  /** The piece, by its name. */
  piece: string;
  /** Somebody looks at just these voices: others are only seen where they have far more to show. */
  isLookedAt?: boolean;
  label: string;
  size?: number;
  follow?: boolean;
}) {
  const { sheet, rest, turns, piece, isLookedAt = false } = props;
  const plays = isOn(piece);
  const off = plays ? silent.value : null;
  const seen = useMemo(
    () => seenOf(sheet, rest, { isLookedAt, silent: off ? voicesOff(sheet, off) : [] }),
    [sheet, rest, isLookedAt, off],
  );
  // Nothing grows or shrinks when it begins to play, or when a page is turned.
  const need = useMemo(() => needOfViews(sheet, seen), [sheet, seen]);
  const { from, to, voices } = plays ? viewAt(seen, rest, pageBarNow.value, turns) : rest;
  const written = useMemo(() => {
    // (How fast it goes stands at its beginning, and not on every page that is turned.)
    const { tempo, ...some } = onlyVoices(someBars(sheet, from, to), voices);
    return writeSheet(from === rest.from && tempo ? { ...some, tempo } : some, {
      bare: true,
      open: to < sheet.bars.length - 1,
    });
  }, [sheet, rest, from, to, voices]);
  const charOf = useMemo(() => {
    const char = charIn(written);
    return (mark: Mark) => {
      if (typeof mark === 'number') return null;
      const voice = voices.indexOf(mark.voice);
      return voice < 0 ? null : char({ voice, bar: mark.bar - from, event: mark.event });
    };
  }, [written, voices, from]);
  // The next bars may need less room than these. What stands below is not to jump up and down for that.
  const box = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const { style, offsetHeight } = box.current!;
    style.minHeight = plays ? `${offsetHeight}px` : '';
  }, [plays, written]);
  // A page that is turned is seen from its top.
  useLayoutEffect(() => {
    box.current!.querySelector('.follow')?.scrollTo({ top: 0, behavior: 'instant' });
  }, [from]);
  const who = whoIsSeen(sheet, voices);
  return (
    <div class="bars" ref={box}>
      {who && (
        <p class="whose small" data-testid="who-is-seen">
          {who}
        </p>
      )}
      <Notation
        abc={written.abc}
        need={need}
        label={props.label}
        lit={{ piece, charOf }}
        {...(props.size ? { size: props.size } : {})}
        {...(props.follow ? { follow: true } : {})}
      />
    </div>
  );
}
