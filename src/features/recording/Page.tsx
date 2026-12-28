// The page of music that comes out of a recording: a few bars of it at a time,
// those that are just being looked at, and the way into the editor.

import { useMemo, useState } from 'preact/hooks';
import { resumeOf, isOn, play, stop } from '../../app/player';
import { go } from '../../app/router';
import type { Mark } from '../../engine/player/piece';
import { signatureOf, someBars, type Sheet } from '../../engine/score/sheet';
import { namesIn } from '../../engine/music/notes';
import { charIn, writeSheet } from '../../engine/score/abc';
import { penAtEnd } from '../../engine/score/pen';
import { partnersOf, songOf } from '../../engine/files/filesong';
import { barAt, pageFor, type Wanted } from '../../engine/transcribe/draft';
import type { Reading } from '../../engine/transcribe/reading';
import { Notation } from '../../ui/Notation';
import { PlayButton } from '../../ui/Sign';
import { keepDraft, newDraftId } from '../songs/drafts';
import { aboutPage } from '../songs/Preview';
import { pieceOfSheet } from '../songs/player';

/** So many bars are shown at once. */
const SHOWN = 8;
/** What they are called while they play. */
const CALLED = 'recording page';

/** The page, and how its notes are called. */
export function usePage(reading: Reading, wanted: Wanted, title: string) {
  const page = useMemo(() => {
    const file = pageFor(reading, wanted, title);
    return songOf(file, file.tune, wanted === 'hands' ? partnersOf(file) : []);
  }, [reading, wanted, title]);
  const nameOf = useMemo(() => {
    const names = namesIn(signatureOf(page.key));
    return (midi: number) => names(midi, { octave: false });
  }, [page]);
  return { page, nameOf };
}

export function PageCard(props: {
  reading: Reading;
  page: Sheet;
  wanted: Wanted;
  onWanted: (wanted: Wanted) => void;
  /** The second that is being looked at. */
  at: number;
  /** Whatever else is playing falls silent. */
  onQuiet: () => void;
}) {
  const { reading, page, wanted } = props;
  const [isBusy, setIsBusy] = useState(false);
  const [trouble, setTrouble] = useState('');
  const bar = Math.min(page.bars.length - 1, barAt(reading, props.at, wanted));
  const from = Math.floor(bar / SHOWN) * SHOWN;
  const to = Math.min(page.bars.length, from + SHOWN) - 1;
  const shown = useMemo(() => someBars(page, from, to), [page, from, to]);
  const [abc, charOf] = useMemo(() => {
    const written = writeSheet(shown, { bare: true, goesOn: to < page.bars.length - 1 });
    const char = charIn(written);
    return [written.abc, (mark: Mark) => (typeof mark === 'number' ? null : char(mark))] as const;
  }, [shown]);
  const isPlaying = isOn(CALLED);

  const open = async () => {
    props.onQuiet();
    stop();
    setIsBusy(true);
    try {
      const id = newDraftId();
      await keepDraft(id, penAtEnd(page), { source: 'From a recording' });
      go(`draft/${id}`);
    } catch (error) {
      setTrouble(error instanceof Error ? error.message : String(error));
      setIsBusy(false);
    }
  };
  return (
    <section class="card page-card" data-testid="page-card" data-from={from}>
      <h2>The page</h2>
      <fieldset class="beat-choice">
        <legend>What goes on it</legend>
        {(['tune', 'hands'] as const).map((one) => (
          <button
            type="button"
            class={`chip${wanted === one ? ' on' : ''}`}
            aria-pressed={wanted === one}
            onClick={() => props.onWanted(one)}
            data-testid={`wants-${one}`}
          >
            {one === 'tune' ? 'The tune and its chords' : 'Everything, for two hands'}
          </button>
        ))}
      </fieldset>
      <p class="small muted" data-testid="about-page">
        {aboutPage(page)}. These are bars {from + 1} to {to + 1}. Move the picture, and the page
        turns with it.
      </p>
      <Notation
        abc={abc}
        label={`Bars ${from + 1} to ${to + 1} of the page`}
        lit={{ piece: CALLED, charOf }}
      />
      <div class="row">
        <PlayButton
          isOn={isPlaying}
          onGoOn={resumeOf(CALLED)}
          words="Hear these bars as they are written"
          onClick={() => {
            props.onQuiet();
            if (isPlaying) stop();
            else play(pieceOfSheet(shown, { name: CALLED, title: page.title || 'The page' }));
          }}
          data-testid="hear-page"
        />
        <button
          type="button"
          class="primary"
          disabled={isBusy}
          onClick={() => void open()}
          data-testid="to-editor"
        >
          Open it in the editor
        </button>
      </div>
      {trouble && <p class="note-box bad">{trouble}</p>}
      <p class="small muted">
        There you put right what is not, note by note, and add it to your songs.
      </p>
    </section>
  );
}
