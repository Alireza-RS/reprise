// The songs that the learner has made from chord sheets, each with its hills.

import { useMemo } from 'preact/hooks';
import { href } from '../../app/router';
import { prefs } from '../../app/state';
import { asksOf, lacks } from '../../engine/charts/able';
import { openSheet, type OwnSheet } from '../../engine/charts/own';
import { SKY, songHills } from './hills';
import { toneOf } from './Landscape';
import { useSheets } from './own';
import { toLearn } from './words';

/** All of them, or nothing where there are none yet. */
export function OwnSongs() {
  const sheets = useSheets();
  if (!sheets || sheets.length === 0) return null;
  return (
    <ul class="hit-list" data-testid="own-songs">
      {sheets.map(({ id, own }) => (
        <Row id={id} own={own} key={id} />
      ))}
    </ul>
  );
}

function Row({ id, own }: { id: string; own: OwnSheet }) {
  const text = JSON.stringify(own);
  const chart = useMemo(() => openSheet(id, own).chart, [id, text]);
  const parts = useMemo(() => songHills(chart), [chart]);
  const known = prefs.value.knownChords;
  const { chords } = useMemo(() => lacks(asksOf(chart), new Set(known)), [chart, known]);
  const last = parts.at(-1);
  return (
    <li>
      <a href={href(`chart/${id}`)} data-testid={id}>
        {own.title}
      </a>
      <span class="small muted">{own.by || 'Your own'}</span>
      {last && (
        <svg
          class="hit-strip"
          viewBox={`0 0 ${last.from + last.long} ${SKY}`}
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          {parts.map(({ letter, from, long, hills }) => (
            <g class={toneOf(letter)} transform={`translate(${from} 0)`}>
              <rect width={long} height={SKY} />
              <path d={hills} />
            </g>
          ))}
        </svg>
      )}
      {chords.length > 0 && <span class="small">{toLearn(chords)}</span>}
    </li>
  );
}
