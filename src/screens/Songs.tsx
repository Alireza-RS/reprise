import { plural } from '../app/format';
import { href } from '../app/router';
import {
  brokenSongs,
  catalog,
  inTracks,
  isLearned,
  lastRemoved,
  learner,
  prefs,
  putSongBack,
  songs,
  verses,
} from '../app/state';
import { HITS, nameOf } from '../content/places';
import { bpmOf, isSteady, type OwnBeat } from '../engine/beats/beats';
import { currentSong } from '../engine/session/planner';
import type { Song } from '../engine/songs/library';
import { allBeats } from '../features/songs/beats';
import { takeBeat } from '../features/songs/ownbeat';
import { useSoundFiles } from '../features/songs/soundfiles';
import { PageTop } from '../ui/PageTop';
import { rem } from '../ui/rem';

/** How far a song has got, in a few words. */
function progress(songId: string): string {
  const model = learner();
  const path = catalog.value.path(songId);
  if (!path) return '';
  const known = path.steps.filter((s) => isLearned(s.notes)).length;
  if (known === 0) return model.introduced(path.steps[0]?.notes ?? '') ? 'started' : '';
  return known === path.steps.length
    ? 'notes learned'
    : `${known} of ${path.steps.length} parts known`;
}

/** What stands under its name. */
const aboutSong = ({ purpose, source, spoken }: Song): string =>
  purpose ?? [source, spoken ? 'words over a beat' : ''].filter(Boolean).join(', ');

/** Songs that are recordings, an instrument in each file. */
function InTracks() {
  return (
    <ul class="stack plain">
      {inTracks.value.map(({ id, song }) => (
        <li>
          <a class="tile" href={href(`tracks/${id}`)} data-testid={`tracks-${id}`}>
            <strong>{song.title}</strong>
            <span class="small muted">
              {plural(song.tracks.length, 'recording')} that play together, each with a switch
            </span>
          </a>
        </li>
      ))}
    </ul>
  );
}

function List({ items, sessionSong }: { items: readonly Song[]; sessionSong: string | null }) {
  return (
    <ul class="stack plain">
      {items.map((song) => (
        <li>
          <a class="tile" href={href(`song/${song.id}`)} data-testid={`song-${song.id}`}>
            <strong>
              {song.title} {song.id === sessionSong && <span class="pill good">session song</span>}
            </strong>
            <span class="small muted">
              {aboutSong(song)} {progress(song.id) && <span class="pill">{progress(song.id)}</span>}
            </span>
          </a>
        </li>
      ))}
    </ul>
  );
}

const saidOwn = (own: OwnBeat): string =>
  isSteady(own) ? 'Your own sound file' : 'Your own sound file, without a steady beat';

/** What goes round and round: the app's own pieces, and sound files that the learner has brought. */
function Beats({ isAlone = false }: { isAlone?: boolean }) {
  const { isBusy, busy, choose, beside } = useSoundFiles(takeBeat, { testId: 'beat' });
  return (
    <section class="card" data-testid="beats-card">
      {!isAlone && <h2>{nameOf('beats')}</h2>}
      <p class="small muted">
        They go round until you stop them, also while you look at other pages. Each instrument has a
        switch that works while it plays.
      </p>
      <ul class="stack plain">
        {allBeats().map(({ beat, own }) => (
          <li>
            <a class="tile" href={href(`beat/${beat.id}`)} data-testid={`beat-${beat.id}`}>
              <strong>{beat.title}</strong>
              <span class="small muted">
                {own ? saidOwn(own) : plural(beat.parts.length, 'instrument')},{' '}
                {Math.round(bpmOf(beat))} beats a minute
              </span>
            </a>
          </li>
        ))}
      </ul>
      <div class="row left" style={{ marginTop: rem(0.8) }}>
        <button type="button" disabled={isBusy} onClick={choose} data-testid="add-beat">
          {isBusy ? busy : 'Add a sound file of your own'}
        </button>
      </div>
      {beside}
    </section>
  );
}

/** The beats by themselves, for whoever wants nothing else. */
export function BeatsScreen() {
  return (
    <main class="page" data-testid="beats">
      <PageTop />
      <Beats isAlone />
    </main>
  );
}

export function SongsScreen() {
  const sessionSong = currentSong(learner(), catalog.value, prefs.value.songId);
  const all = [...songs.value, ...verses.value];
  const mine = all.filter((s) => s.origin === 'mine');
  const now = mine.filter((s) => !s.waits);
  const later = mine.filter((s) => s.waits);
  const builtIn = all.filter((s) => s.origin === 'built-in');
  const removed = lastRemoved.value;

  return (
    <main class="page" data-testid="songs">
      <PageTop />
      {removed && (
        <p class="note-box row" data-testid="removed">
          <span>“{removed.title}” is removed.</span>
          <button type="button" onClick={() => void putSongBack(removed.id)} data-testid="put-back">
            Put it back
          </button>
        </p>
      )}
      <section class="card">
        <h2>Yours</h2>
        <InTracks />
        {now.length === 0 && inTracks.value.length === 0 ? (
          <p class="muted" data-testid="no-songs">
            {later.length === 0
              ? 'None yet. Find one by its name, or open music of your own.'
              : 'None that you work on yet. Those below wait until you start on them.'}
          </p>
        ) : (
          <List items={now} sessionSong={sessionSong} />
        )}
        {brokenSongs.value.map((b) => (
          <p class="note-box bad">
            “{b.record.title}” is stored but its notation cannot be read: {b.reason}
          </p>
        ))}
        <div class="row" style={{ marginTop: rem(0.8) }}>
          <a class="button primary" href={href('add')} data-testid="add-song">
            {nameOf('add')}
          </a>
          <a class="button" href={href('bring')} data-testid="to-bring">
            {nameOf('bring')}
          </a>
        </div>
      </section>
      {later.length > 0 && (
        <section class="card" data-testid="goals">
          <h2>Goals for later</h2>
          <p class="small muted">
            Your sessions leave these alone until you open one and start on it.
          </p>
          <List items={later} sessionSong={sessionSong} />
        </section>
      )}
      <section class="card" data-testid="hits-card">
        <h2>{nameOf('hits')}</h2>
        <p class="small muted">
          {HITS} songs from the charts of 1958 to 1991: which chord comes when, a small band that
          plays them, and a light that runs along with the record. With only C, F and G you can play
          70 of them. Any other song joins them when you paste its chords.
        </p>
        <div class="row left">
          <a class="button" href={href('hits')} data-testid="to-hits">
            Choose a hit
          </a>
          <a class="button" href={href('sheet')} data-testid="to-sheet">
            Paste the chords of a song
          </a>
        </div>
      </section>
      <section class="card">
        <h2>Tunes that come with the app</h2>
        <p class="small muted">
          Written for this app, so they are free to share. Each one exists to practise one thing.
        </p>
        <List items={builtIn} sessionSong={sessionSong} />
      </section>
      <Beats />
    </main>
  );
}
