// Under the search box: how many free pieces the app knows by heart, of which
// day their list is, and a button that looks for a newer one.

import { useEffect, useState } from 'preact/hooks';
import { href } from '../../app/router';
import { prefs } from '../../app/state';
import type { ListFacts } from '../../engine/songs/freshlist';
import type { Looked } from '../../engine/songs/looking';
import { freeList, listChanged, lookForNewList } from './fresh';

/**
 * The day a list is of, written out. It is the day the list itself names,
 * wherever the reader lives: a list of the 24th is not one of the 23rd in
 * California.
 */
export const dayOf = (list: ListFacts) =>
  new Date(list.madeAt).toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });

/** So many of the new pieces are named. The rest are counted. */
const NAMED = 6;

/** What a look found, in words. A piece that is new can be looked up with one press. */
function Said({ looked }: { looked: Looked }) {
  if (looked.found === 'nothing') return <>Nothing new: this is the newest list.</>;
  if (looked.found === 'no list') return <>What came was not the list, so it stays as it is.</>;
  if (looked.found === 'no answer')
    return (
      <>
        {looked.why === 'offline'
          ? 'There is no connection, so the list stays as it is.'
          : 'The list could not be reached, so it stays as it is.'}
      </>
    );
  const { added } = looked;
  if (added.length === 0) return <>A newer list has come. No piece in it is new.</>;
  const rest = added.length - Math.min(added.length, NAMED);
  return (
    <>
      {added.length === 1 ? 'One new piece has come:' : `${added.length} new pieces have come:`}{' '}
      {added.slice(0, NAMED).map(({ title, by }) => (
        <a class="chip" href={href(`add/${encodeURIComponent(title)}`)} data-testid="list-new">
          {by ? `${title} (${by})` : title}
        </a>
      ))}
      {rest > 0 && ` and ${rest} more.`}
    </>
  );
}

export function ListLine() {
  // (Read here, so that the line is drawn again when another list is in use.)
  const changed = listChanged.value;
  const [list, setList] = useState<ListFacts | null>(null);
  const [looked, setLooked] = useState<Looked | null>(null);
  const [isLooking, setIsLooking] = useState(false);

  useEffect(() => {
    let isWanted = true;
    void freeList().then(
      ({ facts }) => isWanted && setList(facts),
      () => undefined,
    );
    return () => {
      isWanted = false;
    };
  }, [changed]);

  const look = (isAsked: boolean) => {
    if (isAsked) setIsLooking(true);
    void lookForNewList(isAsked)
      // (A store that cannot be read, or a list that cannot be unpacked: nothing was reached.)
      .catch((): Looked => ({ found: 'no answer', why: 'refused' }))
      .then((found) => {
        // Unasked, only new pieces are worth a word: a library often changes without gaining one.
        if (found && (isAsked || (found.found === 'newer' && found.added.length > 0)))
          setLooked(found);
        if (isAsked) setIsLooking(false);
      });
  };
  const looksByItself = prefs.value.newPieces;
  useEffect(() => {
    if (looksByItself) look(false);
    // Once, when the page is opened.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!list) return null;
  return (
    <div class="list-line small muted" data-testid="list-line" data-made={list.made}>
      <p class="row">
        <span data-testid="list-facts">
          The list on this device has {list.pieces.toLocaleString()} free pieces, as their libraries
          stood on {dayOf(list)}.
        </span>
        <button
          type="button"
          class="quiet"
          onClick={() => look(true)}
          disabled={isLooking}
          data-testid="list-look"
        >
          {isLooking ? 'Looking…' : 'Look for new ones'}
        </button>
      </p>
      {looked && (
        <p class="row" role="status" data-testid="list-said" data-found={looked.found}>
          <Said looked={looked} />
        </p>
      )}
    </div>
  );
}
