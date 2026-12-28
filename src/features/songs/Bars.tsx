// Some lines of a piece, drawn as notes. While it plays they go along with it,
// the line that sounds always the first, and are those of whoever has the tune.
// What sounds is lit, and above the staff stands whose notes they are.

import { useMemo, useRef } from 'preact/hooks';
import { isTaken } from '../../app/along';
import { isOn, pageBarNow, silent } from '../../app/player';
import type { Mark } from '../../engine/player/piece';
import { charIn, writeSheet } from '../../engine/score/abc';
import { partsAmong } from '../../engine/score/names';
import { onlyVoices, someBars, type Sheet } from '../../engine/score/sheet';
import { playersOfSheet } from '../../engine/score/who';
import { firstView, seenOf, viewAt, whoIsSeen, type Laying } from '../../engine/songs/views';
import { Notation } from '../../ui/Notation';
import { useLines } from './lines';

/** The voices of a page whose parts have been switched off in the player. */
function voicesOff(sheet: Sheet, off: ReadonlySet<string>): number[] {
  if (off.size === 0) return [];
  const { heads, lanes } = partsAmong(sheet.voices, playersOfSheet(sheet));
  return lanes.flatMap((lane, v) => (off.has(String(heads[lane])) ? [v] : []));
}

export function Bars(props: {
  /** Everything that is played. */
  sheet: Sheet;
  /** The voices that are seen while nothing plays. */
  own: readonly number[];
  /** How many lines are seen together: as many of one staff, or half as many of two. */
  lines: number;
  /** The piece, by its name. */
  piece: string;
  label: string;
  size?: number;
}) {
  const { sheet, own, piece } = props;
  const plays = isOn(piece);
  const off = plays ? silent.value : null;
  const seen = useMemo(
    () => seenOf(sheet, own, off ? voicesOff(sheet, off) : []),
    [sheet, own, off],
  );
  const { need, bars, linesFrom, onLong } = useLines(sheet, seen, own);
  // Where a line holds a single bar, one more of them is seen.
  const lines = props.lines + (bars === 1 ? 1 : 0);
  const laying = useMemo<Laying>(
    () => ({
      linesFrom,
      linesOf: (voices) => {
        const staves = new Set(voices.map((v) => sheet.voices[v]!.staff)).size;
        return Math.max(1, Math.round(lines / staves));
      },
    }),
    [sheet, linesFrom, lines],
  );
  const rest = useMemo(() => firstView(sheet, own, laying), [sheet, own, laying]);

  const box = useRef<HTMLDivElement>(null);
  const last = useRef({ rest, view: rest });
  if (last.current.rest !== rest) last.current = { rest, view: rest };
  // (On a narrow page a bar may be wider than the screen. Whoever has moved it aside is reading it.)
  if (!plays) last.current.view = rest;
  else if (!isTaken(box.current?.querySelector('.notation') ?? null))
    last.current.view = viewAt(seen, rest, pageBarNow.value, laying);
  const { from, to, voices } = last.current.view;
  const written = useMemo(() => {
    // (How fast it goes stands at its beginning, and not over every line that is the first for a while.)
    const { tempo, ...some } = onlyVoices(someBars(sheet, from, to), voices);
    return writeSheet(from === rest.from && tempo ? { ...some, tempo } : some, {
      bare: true,
      goesOn: to < sheet.bars.length - 1,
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
        onLong={onLong}
        isLater={from > rest.from && !sheet.bars[from]!.meter}
        {...(props.size ? { size: props.size } : {})}
      />
    </div>
  );
}
