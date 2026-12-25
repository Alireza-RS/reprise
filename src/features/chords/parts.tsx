// The pieces the pages about chords are put together from.

import { numeral, type Degree } from '../../engine/music/degrees';
import type { Key } from '../../engine/music/scales';
import { symbolOf } from './words';

/** A chord with both of its names: its number in the key, and what a songbook prints. */
export function ChordName({ degree, inKey }: { degree: Degree; inKey: Key }) {
  return (
    <>
      <b>{numeral(degree, inKey.mode)}</b>
      <span class="chord-letters">{symbolOf(degree, inKey)}</span>
    </>
  );
}

/** The same, for a screen reader: "vi, Am". */
export const spoken = (degree: Degree, key: Key): string =>
  `${numeral(degree, key.mode)}, ${symbolOf(degree, key)}`;

/** Chords to choose from, each with how often it is what comes next. */
export function NextRows(props: {
  rows: readonly { degree: Degree; share: number; says: string }[];
  inKey: Key;
  onAdd: ((degree: Degree) => void) | null;
  testId: string;
}) {
  return (
    <ul class="next-chords" data-testid={props.testId}>
      {props.rows.map(({ degree, share, says }) => (
        <li key={`${degree.at} ${degree.kind}`}>
          <button
            type="button"
            class="chord"
            disabled={!props.onAdd}
            onClick={() => props.onAdd?.(degree)}
            aria-label={`Go on with ${spoken(degree, props.inKey)}`}
            data-chord={numeral(degree, props.inKey.mode)}
          >
            <ChordName degree={degree} inKey={props.inKey} />
          </button>
          <span class="meter" aria-hidden="true">
            <span style={{ width: `${Math.round(100 * Math.min(1, share))}%` }} />
          </span>
          <span class="small">{says}</span>
        </li>
      ))}
    </ul>
  );
}
