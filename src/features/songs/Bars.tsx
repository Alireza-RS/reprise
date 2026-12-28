// Some lines of a piece, drawn as notes. While it plays they are the bars that
// sound, turned like the pages of a book, of whoever has the tune in them. What
// sounds is lit, and above the staff stands whose notes they are.

import type { ComponentChildren } from 'preact';
import { useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { isTaken } from '../../app/along';
import { isOn, pageBarNow, silent } from '../../app/player';
import { moveTo } from '../../app/scroll';
import type { Mark } from '../../engine/player/piece';
import { charIn, writeSheet } from '../../engine/score/abc';
import { partsAmong } from '../../engine/score/names';
import { linesIn, needOfViews, settingOf } from '../../engine/score/room';
import { onlyVoices, someBars, type Sheet } from '../../engine/score/sheet';
import { playersOfSheet } from '../../engine/score/who';
import { firstView, seenOf, viewAt, whoIsSeen, type Paging } from '../../engine/songs/views';
import { Notation } from '../../ui/Notation';

/** The voices of a page whose parts have been switched off in the player. */
function voicesOff(sheet: Sheet, off: ReadonlySet<string>): number[] {
  if (off.size === 0) return [];
  const { heads, lanes } = partsAmong(sheet.voices, playersOfSheet(sheet));
  return lanes.flatMap((lane, v) => (off.has(String(heads[lane])) ? [v] : []));
}

/** How long the lines are taken to be, in the units of the drawing library, until it is known. */
const USUAL = 600;

export function Bars(props: {
  /** Everything that is played. */
  sheet: Sheet;
  /** The voices that are seen while nothing plays. */
  own: readonly number[];
  /** How many lines are seen together: as many of one staff, or half as many of two. */
  lines: number;
  /** The piece, by its name. */
  piece: string;
  /** Somebody looks at just these voices: others are only seen where they have far more to show. */
  isLookedAt?: boolean;
  label: string;
  size?: number;
  follow?: boolean;
  /** Stands where the notes end, as long as that is not the end of the piece. */
  more?: ComponentChildren;
  /** Stands over them, and says itself whose notes they are at rest. */
  choice?: ComponentChildren;
}) {
  const { sheet, own, piece, isLookedAt = false } = props;
  const plays = isOn(piece);
  const off = plays ? silent.value : null;
  const seen = useMemo(
    () => seenOf(sheet, own, { isLookedAt, silent: off ? voicesOff(sheet, off) : [] }),
    [sheet, own, isLookedAt, off],
  );
  // Nothing grows or shrinks when it begins to play, or when a page is turned.
  const { need, each } = useMemo(() => needOfViews(sheet, seen, own), [sheet, seen, own]);
  const [long, setLong] = useState(USUAL);
  const setting = useMemo(() => settingOf(need, long), [need, long]);
  // Where a line holds a single bar, one more of them is seen.
  const lines = props.lines + (setting.bars === 1 ? 1 : 0);
  const paging = useMemo<Paging>(
    () => ({
      linesFrom: (voices, from) =>
        linesIn(each.get(voices)!.slice(from), setting).map((b) => from + b),
      linesOf: (voices) => {
        const staves = new Set(voices.map((v) => sheet.voices[v]!.staff)).size;
        return Math.max(1, Math.round(lines / staves));
      },
    }),
    [sheet, each, setting, lines],
  );
  const rest = useMemo(() => firstView(sheet, own, paging), [sheet, own, paging]);

  const box = useRef<HTMLDivElement>(null);
  /** The box that the notes scroll in. */
  const inner = () => box.current!.querySelector<HTMLElement>('.notation')!;
  const last = useRef({ rest, view: rest });
  if (last.current.rest !== rest) last.current = { rest, view: rest };
  // Whoever has scrolled in it to read something does not have the page turned over.
  if (!plays) last.current.view = rest;
  else if (!box.current || !isTaken(inner()))
    last.current.view = viewAt(seen, rest, pageBarNow.value, paging);
  const { from, to, voices } = last.current.view;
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
  // A page that is turned is seen from its top.
  useLayoutEffect(() => {
    moveTo(inner(), { top: 0 }, true);
  }, [from]);

  const who = whoIsSeen(sheet, voices);
  /** Somebody else is seen for the while that the one who was chosen has next to nothing to do. */
  const rests = !!props.choice && voices !== own && whoIsSeen(sheet, own);
  return (
    <div class="bars" ref={box}>
      {props.choice}
      {who && (!props.choice || rests) && (
        <p class="whose small" data-testid="who-is-seen">
          {who}
          {rests && <span class="muted">, while there is little to play for {rests}</span>}
        </p>
      )}
      <Notation
        abc={written.abc}
        need={need}
        label={props.label}
        lit={{ piece, charOf }}
        onLong={setLong}
        {...(props.size ? { size: props.size } : {})}
        {...(props.follow ? { follow: true } : {})}
        more={rest.to < sheet.bars.length - 1 && props.more}
      />
    </div>
  );
}
