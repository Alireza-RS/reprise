import { href } from '../app/router';
import {
  brokenSongs,
  catalog,
  lastRemoved,
  learner,
  prefs,
  putSongBack,
  songs,
} from '../app/state';
import { currentSong } from '../engine/session/planner';
import type { Song } from '../engine/songs/library';
import { PageTop } from '../ui/PageTop';
import { rem } from '../ui/rem';

/** How far a song has got, in a few words. */
function progress(songId: string): string {
  const model = learner();
  const path = catalog.value.path(songId);
  if (!path) return '';
  const known = path.steps.filter((s) => model.known(s.notes)).length;
  if (known === 0) return model.introduced(path.steps[0]?.notes ?? '') ? 'started' : '';
  return known === path.steps.length
    ? 'notes learned'
    : `${known} of ${path.steps.length} parts known`;
}

function List({ items, sessionSong }: { items: readonly Song[]; sessionSong: string | null }) {
  return (
    <ul style={{ listStyle: 'none', padding: 0, margin: 0 }} class="stack">
      {items.map((song) => (
        <li>
          <a class="tile" href={href(`song/${song.id}`)} data-testid={`song-${song.id}`}>
            <strong>
              {song.title} {song.id === sessionSong && <span class="pill good">session song</span>}
            </strong>
            <span class="small muted">
              {song.purpose ?? song.source}{' '}
              {progress(song.id) && <span class="pill">{progress(song.id)}</span>}
            </span>
          </a>
        </li>
      ))}
    </ul>
  );
}

export function SongsScreen() {
  const sessionSong = currentSong(learner(), catalog.value, prefs.value.songId);
  const mine = songs.value.filter((s) => s.origin === 'mine');
  const now = mine.filter((s) => !s.waits);
  const later = mine.filter((s) => s.waits);
  const builtIn = songs.value.filter((s) => s.origin === 'built-in');
  const removed = lastRemoved.value;

  return (
    <main class="page" data-testid="songs">
      <PageTop title="Songs" label="Play" tone="rust" />
      {removed && (
        <p class="note-box row" data-testid="removed">
          <span>“{removed.title}” is removed.</span>
          <button type="button" onClick={() => void putSongBack(removed.id)} data-testid="put-back">
            Put it back
          </button>
        </p>
      )}
      <section class="card">
        <h2>My songs</h2>
        {now.length === 0 ? (
          <p class="muted" data-testid="no-songs">
            {later.length === 0
              ? 'None yet. Look one up by its name, put its notes in from a page, or bring a file.'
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
            Add a song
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
        <h2>Hits with their chords</h2>
        <p class="small muted">
          742 songs from the charts of 1958 to 1991: which chord comes when, a small band that plays
          them, and a light that runs along with the record. With only C, F and G you can play 70 of
          them. Any other song joins them when you paste its chords.
        </p>
        <div class="row left">
          <a class="button" href={href('hits')} data-testid="to-hits">
            Play a hit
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
    </main>
  );
}
