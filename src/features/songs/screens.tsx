// The addresses that lead to the editor: a new page, one that was not
// finished, and a song that is there already.

import { useEffect, useState } from 'preact/hooks';
import { href } from '../../app/router';
import { plural } from '../../app/format';
import { catalog } from '../../app/state';
import { readAbc } from '../../engine/score/abc';
import { blankPen, penAtEnd, pickAt, type Pen } from '../../engine/score/pen';
import { PageTop } from '../../ui/PageTop';
import { draftOf, dropDraft, newDraftId, newDrafts, openDraft, type Draft } from './drafts';
import { Editor } from './Editor';

/** The tune that was written last and is not finished, offered at the top of a new page. */
export function Unfinished() {
  const [drafts, setDrafts] = useState<Draft[]>([]);
  useEffect(() => void newDrafts().then(setDrafts), []);
  const [last] = drafts;
  if (!last) return null;
  return (
    <div class="note-box row" data-testid="unfinished">
      <span>
        You have not finished {last.title ? `“${last.title}”` : 'a tune'} (
        {plural(last.bars, 'bar')} so far).
      </span>
      <a class="button" href={href(`draft/${last.id}`)} data-testid="go-on">
        Go on with it
      </a>
    </div>
  );
}

/** A new page. What the learner was looking for is its name. */
export function WriteScreen({ args }: { args: string[] }) {
  const [id] = useState(newDraftId);
  return <Editor draftId={id} song={null} start={blankPen(args[0] ?? '')} note={<Unfinished />} />;
}

/** What was kept of a page under an id. Undefined while it is being looked up. */
function useDraft(id: string): { draft: Draft; pen: Pen } | null | undefined {
  const [kept, setKept] = useState<{ draft: Draft; pen: Pen } | null | undefined>(undefined);
  useEffect(() => {
    let isWanted = true;
    void openDraft(id).then((found) => {
      if (isWanted) setKept(found);
    });
    return () => {
      isWanted = false;
    };
  }, [id]);
  return kept;
}

function Loading() {
  return <main class="page" data-testid="loading" />;
}

function NotThere({ what }: { what: string }) {
  return (
    <main class="page" data-testid="missing-page">
      <PageTop title="Not here" label="Songs" tone="rust" above="songs" />
      <p>{what}</p>
      <a class="button" href={href('songs')}>
        Back to the songs
      </a>
    </main>
  );
}

/** A page that was not finished. */
export function DraftScreen({ args }: { args: string[] }) {
  const id = args[0] ?? '';
  const kept = useDraft(id);
  if (kept === undefined) return <Loading />;
  if (kept === null) return <NotThere what="This page has been finished, or thrown away." />;
  const { draft, pen } = kept;
  return <Editor key={id} draftId={id} song={null} source={draft.source} start={pen} />;
}

/** The notes of a song, to be changed. */
export function EditScreen({ args }: { args: string[] }) {
  const song = catalog.value.song(args[0] ?? '');
  const id = draftOf(args[0] ?? '');
  const kept = useDraft(id);
  /** Counts up when the learner starts again from the song as it is. */
  const [round, setRound] = useState(0);
  if (!song) return <NotThere what="This song is not in your library." />;
  if (kept === undefined) return <Loading />;
  const sheet = { ...readAbc(song.abc), title: song.title };
  const fresh = pickAt(penAtEnd(sheet), {
    voice: 0,
    bar: Math.max(
      0,
      sheet.bars.findIndex((bar) => bar.voices[0]!.length > 0),
    ),
    event: 0,
  });
  return (
    <Editor
      key={round}
      draftId={id}
      song={song}
      start={round === 0 ? (kept?.pen ?? fresh) : fresh}
      note={
        kept && round === 0 ? (
          <div class="note-box row" data-testid="unfinished">
            <span>You had begun to change this song. This is where you were.</span>
            <button
              type="button"
              onClick={async () => {
                await dropDraft(id);
                setRound(1);
              }}
              data-testid="start-over"
            >
              Begin again from the song
            </button>
          </div>
        ) : undefined
      }
    />
  );
}
