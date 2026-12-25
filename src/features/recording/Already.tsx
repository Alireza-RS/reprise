// Is the song there already? The notes or the chords of many songs were
// written down by people who listened longer and better than any program does.
// So while the app is still listening, it looks up the name of the recording.

import { useEffect, useMemo, useState } from 'preact/hooks';
import { useSettled } from '../../app/hooks';
import { href } from '../../app/router';
import { songs } from '../../app/state';
import { chartOf, type Entry } from '../../engine/charts/book';
import { tempoOf } from '../../engine/charts/chart';
import { called, searched, type Piece } from '../../engine/songs/pieces';
import type { Reading, Wishes } from '../../engine/transcribe/reading';
import { hitsCalled } from '../charts/book';
import { piecesCalled } from '../songs/libraries';

/** How long the name stands still before it is looked up. */
const AFTER = 400;
/** As many of a kind are named. */
const MOST = 3;
/** Two speeds that differ by less than this share are the same. */
const SAME = 0.04;

/** What the book knows about how a hit is counted. */
function countOf(entry: Entry): Required<Pick<Wishes, 'pace' | 'bar' | 'parts'>> | null {
  const chart = chartOf(entry);
  const pace = tempoOf(chart);
  if (!pace) return null;
  const { num, den } = chart.meter;
  const isInThrees = den === 8 && num % 3 === 0;
  return { pace, bar: isInThrees ? num / 3 : num, parts: isInThrees ? 'three' : 'two' };
}

function Hit(props: { entry: Entry; reading: Reading | null; onUse: (wishes: Wishes) => void }) {
  const { entry, reading, onUse } = props;
  const { id, title, by, year } = entry;
  const count = useMemo(() => countOf(entry), [entry]);
  const isSame =
    count !== null &&
    reading !== null &&
    Math.abs(reading.beats.bpm / count.pace - 1) < SAME &&
    reading.count.beats === count.bar;
  return (
    <li data-testid={`already-${id}`}>
      <span>
        <a href={href(`chart/${id}`)}>{title}</a>, {by}, {year}: its chords, bar by bar, as
        musicians wrote them down.
        {isSame && ' It goes as fast there as I heard it here, so the beat is probably right.'}
      </span>
      {count && reading && !isSame && (
        <button type="button" onClick={() => onUse(count)} data-testid="use-its-speed">
          Take the beat from there: {Math.round(count.pace)} a minute, {count.bar} in a bar
        </button>
      )}
    </li>
  );
}

export function Already(props: {
  name: string;
  reading: Reading | null;
  onUse: (wishes: Wishes) => void;
}) {
  const name = useSettled(props.name.trim(), AFTER);
  const [known, setKnown] = useState<{ hits: Entry[]; pieces: Piece[] } | null>(null);
  useEffect(() => {
    setKnown(null);
    if (!name) return;
    let isWanted = true;
    Promise.all([hitsCalled(name), piecesCalled(name)]).then(
      ([hits, pieces]) => isWanted && setKnown({ hits, pieces }),
      // (The web page fetches both lists from its own site. Without them nothing is missing but this help.)
      () => undefined,
    );
    return () => {
      isWanted = false;
    };
  }, [name]);
  const mine = useMemo(
    () =>
      called(
        songs.value.map((song) => searched({ ...song, by: '' }, '', 0)),
        name,
      ).slice(0, MOST),
    [songs.value, name],
  );
  const hits = known?.hits.slice(0, MOST) ?? [];
  // (A library may have many settings of one tune. The search shows them all.)
  const [piece] = known?.pieces ?? [];
  if (mine.length + hits.length === 0 && !piece) return null;
  return (
    <section class="card already" data-testid="already">
      <h2>It may be there already</h2>
      <ul>
        {mine.map((song) => (
          <li>
            <span>
              <a href={href(`song/${song.id}`)}>{song.title}</a> is in your songs.
            </span>
          </li>
        ))}
        {hits.map((entry) => (
          <Hit entry={entry} reading={props.reading} onUse={props.onUse} key={entry.id} />
        ))}
        {piece && (
          <li>
            <span>
              <a href={href(`add/${encodeURIComponent(name)}`)} data-testid="already-free">
                {piece.title}
              </a>
              : its notes, free to add, from {piece.terms.library}.
            </span>
          </li>
        )}
      </ul>
    </section>
  );
}
