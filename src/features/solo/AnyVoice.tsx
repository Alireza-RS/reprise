// Phrase by phrase: any voice that sings alone, in a recording of the
// learner's own. Avaz has a page to itself, in Farsi, with its lessons and its
// singers. Here there is nothing but what the learner has brought.

import { href } from '../../app/router';
import { useDrop } from '../../ui/drop';
import { Fold } from '../../ui/Fold';
import { PageTop } from '../../ui/PageTop';
import { To } from '../../ui/To';
import { useSoundFiles } from '../songs/soundfiles';
import { Unhurt } from '../voice/Unhurt';
import { doneOn, pageOf, takeVoice, voices } from './keep';
import { OutLoud } from './More';
import { aboutOne } from './words';

export function AnyVoice() {
  const files = useSoundFiles(takeVoice, { testId: 'voice' });
  const { isOver, onto } = useDrop(files.take);
  const mine = voices();
  return (
    <main class={`page bring${isOver ? ' is-over' : ''}`} data-testid="any-voice" {...onto}>
      <PageTop />
      <p>
        Open a recording in which one voice sings alone. Wherever the singer takes a breath, a
        phrase ends: that is only a mark, and your file is not cut. You listen to a phrase, slower
        if you like, sing it back, and see where you differ.
      </p>
      <section class="drop">
        <strong>Drop a recording here</strong>
        <button
          type="button"
          class="primary"
          disabled={files.isBusy}
          onClick={files.choose}
          data-testid="open-voice"
        >
          {files.isBusy ? files.busy : 'Choose a recording'}
        </button>
        <span class="small muted">
          MP3 or WAV up to 40 minutes, other kinds up to 12. It stays on this device.
        </span>
        {files.beside}
      </section>
      {mine.length > 0 && (
        <section class="card" data-testid="voices">
          <h2>Your recordings</h2>
          <ul class="stack plain">
            {mine.map(({ id, solo }) => (
              <li key={id}>
                <a class="tile" href={href(pageOf(id))} data-testid="a-voice">
                  <strong dir="auto">{solo.title}</strong>
                  <span class="small muted">
                    {
                      aboutOne(
                        solo.seconds,
                        solo.phrases.length,
                        solo.phrases.filter((_, k) => doneOn(id, solo, k)).length,
                      )[1]
                    }
                  </span>
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}
      <section class="card folds">
        <Fold name="voice-alone" class="fold">
          <summary>Why the voice has to be alone</summary>
          <p>
            The app follows one line of sound, the highness of one voice from moment to moment.
            Where instruments play at the same time their sound lies in the same place, and for now
            the app mixes the two up. So choose a part without a band, or a version that is sung
            without one. In a song with a band the app can look for the notes instead, under{' '}
            <To at="bring" />.
          </p>
        </Fold>
        <Fold name="voice-out-loud" class="fold" data-testid="from-a-record">
          <summary>No file? Play it out loud</summary>
          <p>
            Play it from a record or from your streaming app, and the app listens through the
            microphone. The sound itself is not recorded, only its notes are saved. Then you hear
            the same phrases in a plain tone, and sing them.
          </p>
          <OutLoud />
        </Fold>
      </section>
      <p class="small muted">
        Is it avaz? <To at="avaz" /> does the same in Farsi, with lessons, and with singers to begin
        with.
      </p>
      <Unhurt />
    </main>
  );
}
