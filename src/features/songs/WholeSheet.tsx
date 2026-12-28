// All of a piece as it is written for somebody in it, to be scrolled in the
// window that it fills. What sounds is lit, and as long as the reader has not
// gone elsewhere the line that sounds is the first.

import type { ComponentChildren } from 'preact';
import { useMemo } from 'preact/hooks';
import { prefs } from '../../app/state';
import type { Mark } from '../../engine/player/piece';
import { charIn, writeSheet } from '../../engine/score/abc';
import { needOfViews } from '../../engine/score/room';
import { onlyVoices, someBars, type Sheet } from '../../engine/score/sheet';
import { Notation } from '../../ui/Notation';
import { useFirstBars } from './lines';

/** So large are its notes against the usual ones: as in the list that the window is opened from. More of them are seen together. */
const SIZE = 0.8;

export function WholeSheet(props: {
  /** Everything that is played. */
  sheet: Sheet;
  /** The voices that are seen. */
  own: readonly number[];
  /** The piece, by its name. */
  piece: string;
  label: string;
  saidIn?: (said: ComponentChildren) => void;
}) {
  const { sheet, own, piece } = props;
  const first = useFirstBars(sheet.bars.length);
  const { need } = useMemo(() => {
    const seen = sheet.bars.map(() => own);
    return needOfViews(sheet, seen, own);
  }, [sheet, own]);
  const written = useMemo(() => {
    const some = first === null ? sheet : someBars(sheet, 0, first - 1);
    return writeSheet(onlyVoices(some, own), { bare: true, goesOn: first !== null });
  }, [sheet, own, first]);
  const lit = useMemo(() => {
    const char = charIn(written);
    const charOf = (mark: Mark) => {
      if (typeof mark === 'number') return null;
      const voice = own.indexOf(mark.voice);
      return voice < 0 ? null : char({ ...mark, voice });
    };
    return { piece, charOf, charOfBar: (bar: number) => char({ voice: 0, bar, event: 0 }) };
  }, [written, own, piece]);
  return (
    <Notation
      fills
      abc={written.abc}
      need={need}
      size={(SIZE * prefs.value.notationSize) / 100}
      label={props.label}
      lit={lit}
      {...(props.saidIn ? { saidIn: props.saidIn } : {})}
    />
  );
}
