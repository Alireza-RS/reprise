// The page as text, for whoever would sooner type. What is typed is drawn as it
// is typed, with a mark at the note the cursor stands behind, and what is wrong
// with it is said at once. The page itself is left alone until the learner puts
// the text on it.

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { writeSheet } from '../../engine/score/abc';
import { hasNotes } from '../../engine/score/pen';
import type { Sheet } from '../../engine/score/sheet';
import { Fold } from '../../ui/Fold';
import { Notation } from '../../ui/Notation';
import { eventAt, LINES, readTyped, SIGNS } from './typed';

/** How long after the last key the text is read, in milliseconds. */
const PAUSE = 250;
/** How many faults are listed at once. */
const FEW = 5;

/** The page as it is now. Of an empty one there is only its beginning: the notes are typed behind that. */
function textOf(sheet: Sheet): string {
  const { abc } = writeSheet(sheet);
  return hasNotes(sheet) ? abc : abc.replace(/^ *\|\]\n/m, '');
}

export function AsText({ sheet, onRead }: { sheet: Sheet; onRead: (sheet: Sheet) => void }) {
  const text = useMemo(() => textOf(sheet), [sheet]);
  const [typed, setTyped] = useState<string | null>(null);
  // (Before anything can be typed: a moment later it could be somebody's first letters that go.)
  useLayoutEffect(() => setTyped(null), [text]);
  const now = typed ?? text;
  const isChanged = now !== text;

  /** The text as it was when it was read last. */
  const [seen, setSeen] = useState(now);
  useEffect(() => {
    const timer = window.setTimeout(() => setSeen(now), PAUSE);
    return () => window.clearTimeout(timer);
  }, [now]);
  const read = useMemo(() => readTyped(seen), [seen]);

  // In the middle of a line there may be no music in the text at all. What was drawn last stays until
  // there is, or until the learner has gone back to a page that is empty.
  const drawn = useMemo(
    () => read.sheet && { places: read.places, written: writeSheet(read.sheet, { bare: true }) },
    [read],
  );
  const last = useRef(drawn);
  if (drawn || (!isChanged && seen === now)) last.current = drawn;

  const box = useRef<HTMLTextAreaElement>(null);
  /** Where the cursor stands in the text. Null until the learner has put it somewhere. */
  const [cursor, setCursor] = useState<number | null>(null);
  const follow = () => setCursor(box.current!.selectionEnd);
  const goTo = (at: number) => {
    const field = box.current!;
    // A browser brings the cursor into view only when the field is entered.
    field.blur();
    field.setSelectionRange(at, at);
    field.focus();
    field.setSelectionRange(at, at + 1);
    setCursor(at);
  };
  const at = last.current && cursor !== null ? eventAt(last.current.places, cursor) : null;
  const mark = at && last.current!.written.places[at[0]]?.[at[1]]?.[at[2]];

  const put = () => {
    const page = readTyped(now).sheet;
    if (page) onRead(page);
    else setSeen(now);
  };
  const cannot = seen === now && !read.sheet;
  return (
    <>
      <p class="small muted">
        This is ABC, a way of writing music with letters: C D E F for the notes, a number for how
        many eighths each one lasts, | for a bar line.
      </p>
      <div class="typed-page" data-testid="typed-page">
        {last.current ? (
          <Notation
            abc={last.current.written.abc}
            current={typeof mark === 'number' ? [mark] : []}
            follow
            label="The notes as they are typed"
          />
        ) : (
          <p class="small muted">
            The notes are drawn here while you type. To try it, put C D E F on the last line.
          </p>
        )}
      </div>
      <textarea
        ref={box}
        rows={10}
        value={now}
        spellcheck={false}
        aria-label="The page as ABC text"
        onInput={(e) => {
          setTyped((e.target as HTMLTextAreaElement).value);
          follow();
        }}
        onKeyUp={follow}
        onClick={follow}
        data-testid="abc-text"
      />
      <div aria-live="polite">
        {read.remarks.length > 0 && (read.sheet || isChanged) && (
          <ul
            class={`note-box ${read.sheet ? 'warn' : 'bad'} typed-remarks`}
            data-testid="abc-remarks"
          >
            {read.remarks.slice(0, FEW).map(({ says, at: place }) => (
              <li>
                {place === null ? (
                  says
                ) : (
                  <button type="button" class="quiet" onClick={() => goTo(place)}>
                    {says}
                  </button>
                )}
              </li>
            ))}
            {read.remarks.length > FEW && <li>And {read.remarks.length - FEW} more.</li>}
          </ul>
        )}
      </div>
      <div class="row left">
        <button type="button" onClick={put} disabled={!isChanged || cannot} data-testid="abc-read">
          Put this on the page
        </button>
        <button
          type="button"
          class="quiet"
          onClick={() => setTyped(null)}
          disabled={!isChanged}
          data-testid="abc-back"
        >
          Back to what is on the page
        </button>
      </div>
      <Fold name="abc-signs" class="fold">
        <summary data-testid="abc-signs">The signs, each with an example</summary>
        <dl class="abc-signs">
          {[...SIGNS, ...LINES].map(({ example, means }) => (
            <div>
              <dt>
                <code>{example}</code>
              </dt>
              <dd>{means}</dd>
            </div>
          ))}
        </dl>
      </Fold>
    </>
  );
}
