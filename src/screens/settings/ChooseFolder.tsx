// Choosing the folder of the vault that the practice record is kept in.

import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { APP_NAME } from '../../app/brand';
import { dayPhrase, plural } from '../../app/format';
import { recordPlace, type RecordPlace } from '../../app/host';
import { describeMove, lookAt, moveTo, type FolderLook } from '../../app/vault';

/** How many folders are listed at once. More would have to be scrolled through; typing is quicker. */
const LISTED = 8;

/** The folders the record could go to, those that fit what is typed first. */
export function foldersToOffer(place: RecordPlace, typed: string): string[] {
  const wanted = typed.trim().toLowerCase();
  const could = place
    .all()
    .filter((path) => path !== place.folder.name && place.check(path).problem === null);
  const fits = could.filter((path) => path.toLowerCase().includes(wanted) && path !== typed);
  // Whose own name begins with what was typed comes before those that merely hold it somewhere.
  const begins = (path: string) => path.toLowerCase().split('/').at(-1)!.startsWith(wanted);
  return [...fits.filter(begins), ...fits.filter((path) => !begins(path))];
}

/** What will happen, before it does. */
function whatHappens(path: string, look: FolderLook): string {
  switch (look.kind) {
    case 'problem':
      return look.text;
    case 'here':
      return 'Your record is kept there now.';
    case 'new':
      return `“${path}” is not there yet. It will be made, and your record goes into it.`;
    case 'empty':
      return `“${path}” is empty. Your record goes into it.`;
    case 'mixed':
      return `“${path}” holds ${plural(look.count, 'other thing')}. They stay as they are, and the files of your record go in among them.`;
    case 'record':
      return `“${path}” holds a practice record already, with ${plural(look.events, 'log entry', 'log entries')}${
        look.lastAt === null ? '' : `, the last from ${dayPhrase(look.lastAt)}`
      }. The two will be joined, and nothing is lost from either.`;
    case 'unreadable':
      return `“${path}” holds a record file that cannot be read. It will be put aside, untouched, and your record goes in beside it.`;
  }
}

export function ChooseFolder(props: {
  onDone: (message: { ok: boolean; text: string }) => void;
  onCancel: () => void;
}) {
  const place = recordPlace()!;
  const [typed, setTyped] = useState('');
  const [found, setFound] = useState<{ path: string; look: FolderLook } | null>(null);
  const [moving, setMoving] = useState(false);
  const field = useRef<HTMLInputElement>(null);
  useEffect(() => field.current?.focus(), []);

  useEffect(() => {
    setFound(null);
    if (!typed.trim()) return;
    let live = true;
    // Not at every letter: the folder is really looked into.
    const wait = window.setTimeout(
      () =>
        void lookAt(typed).then((seen) => {
          if (live) setFound(seen);
        }),
      150,
    );
    return () => {
      live = false;
      window.clearTimeout(wait);
    };
  }, [typed]);

  const offers = useMemo(() => foldersToOffer(place, typed), [typed]);
  const look = found?.look;
  const can = !!look && look.kind !== 'problem' && look.kind !== 'here';

  const move = async (path: string) => {
    setMoving(true);
    const outcome = await moveTo(path);
    setMoving(false);
    props.onDone(
      outcome.ok ? { ok: true, text: describeMove(outcome) } : { ok: false, text: outcome.message },
    );
  };

  return (
    <form
      class="folder-chooser"
      onSubmit={(event) => {
        event.preventDefault();
        if (can && !moving) void move(found!.path);
      }}
      data-testid="folder-chooser"
    >
      <label class="stack">
        <span>Which folder of your vault?</span>
        <input
          ref={field}
          type="text"
          value={typed}
          placeholder={`For example Music/${APP_NAME}`}
          autocomplete="off"
          autocapitalize="off"
          spellcheck={false}
          onInput={(e) => setTyped((e.target as HTMLInputElement).value)}
          data-testid="folder-path"
        />
      </label>
      {offers.length > 0 && (
        <div class="folder-offers" role="group" aria-label="Folders of your vault">
          {offers.slice(0, LISTED).map((path) => (
            <button
              type="button"
              class="chip"
              onClick={() => {
                setTyped(path);
                field.current?.focus();
              }}
              data-testid="folder-offer"
            >
              {path}
            </button>
          ))}
          {offers.length > LISTED && (
            <span class="small muted">
              and {offers.length - LISTED} more: type a few letters to find one
            </span>
          )}
        </div>
      )}
      <p
        class={`folder-look${look?.kind === 'problem' ? ' problem' : ''}`}
        role="status"
        data-testid="folder-look"
        data-kind={look?.kind ?? ''}
      >
        {found ? whatHappens(found.path, found.look) : 'Type a name, or pick a folder.'}
      </p>
      <div class="row">
        <button type="submit" class="primary" disabled={!can || moving} data-testid="folder-move">
          {moving ? 'Moving…' : look?.kind === 'record' ? 'Join them there' : 'Move it there'}
        </button>
        {look?.kind === 'mixed' && (
          <button
            type="button"
            disabled={moving}
            onClick={() => setTyped(look.apart)}
            data-testid="folder-apart"
          >
            Use “{look.apart}” instead
          </button>
        )}
        <button
          type="button"
          class="quiet"
          disabled={moving}
          onClick={props.onCancel}
          data-testid="folder-cancel"
        >
          Leave it where it is
        </button>
      </div>
    </form>
  );
}
