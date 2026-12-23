import { useRef, useState } from 'preact/hooks';
import { readFileText } from '../app/format';
import { href } from '../app/router';
import { addSongs, brokenSongs, catalog, learner, prefs, putDoc, songs } from '../app/state';
import { currentSong } from '../engine/session/planner';
import { PackError, readPack, vinylKey } from '../engine/songs/library';
import { parseScore } from '../engine/score/score';
import { isBuilt } from './registry';
import { Title } from '../ui/Title';
import { rem } from '../ui/rem';

/** Reads a file the learner chose: a private pack, or a single tune in ABC text. */
export async function importSongFile(
  file: File,
): Promise<{ songs: number; tracks: number; problems: string[] }> {
  const text = await readFileText(file);
  if (/^\s*\{/.test(text)) {
    let json: unknown;
    try {
      json = JSON.parse(text);
    } catch {
      throw new PackError('This file is damaged: it is not complete JSON.');
    }
    const { pack, problems } = readPack(json);
    const count = await addSongs(pack.songs);
    for (const track of pack.vinyl) await putDoc('vinyl', vinylKey(track), track);
    return { songs: count, tracks: pack.vinyl.length, problems };
  }
  // Plain ABC text: one tune.
  const score = parseScore(text);
  const title = score.title || file.name.replace(/\.[^.]+$/, '');
  const count = await addSongs([
    { title, abc: text, source: `Imported from the file ${file.name}` },
  ]);
  return { songs: count, tracks: 0, problems: score.warnings };
}

export function SongsScreen() {
  const picker = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useState<{ ok: boolean; lines: string[] } | null>(null);
  const model = learner();
  const sessionSong = currentSong(model, catalog.value, prefs.value.songId);

  const onPick = async (event: Event) => {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    try {
      const result = await importSongFile(file);
      setMessage({
        ok: true,
        lines: [
          `Added ${result.songs} song${result.songs === 1 ? '' : 's'}${result.tracks ? ` and ${result.tracks} tracks for the listening lab` : ''}. They are stored on this device only.`,
          ...result.problems,
        ],
      });
    } catch (error) {
      setMessage({ ok: false, lines: [error instanceof Error ? error.message : String(error)] });
    }
  };

  const mine = songs.value.filter((s) => s.origin === 'mine');
  const builtIn = songs.value.filter((s) => s.origin === 'built-in');
  const progress = (songId: string) => {
    const path = catalog.value.path(songId);
    if (!path) return '';
    const known = path.steps.filter((s) => model.known(s.notes)).length;
    if (known === 0) return model.introduced(path.steps[0]?.notes ?? '') ? 'started' : '';
    return known === path.steps.length
      ? 'notes learned'
      : `${known} of ${path.steps.length} parts known`;
  };
  const list = (items: typeof mine) => (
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

  return (
    <main class="page" data-testid="songs">
      <div class="topbar">
        <a class="back" href={href('')} aria-label="Back to the start">
          ←
        </a>
        <Title text="Songs" />
      </div>
      <section class="card">
        <h2>My songs</h2>
        {mine.length === 0 ? (
          <p class="muted" data-testid="no-songs">
            None yet. Your own songs come in as a file and stay on this device: nothing is uploaded.
          </p>
        ) : (
          list(mine)
        )}
        {brokenSongs.value.map((b) => (
          <p class="note-box bad">
            “{b.record.title}” is stored but its notation cannot be read: {b.reason}
          </p>
        ))}
        <div class="row" style={{ marginTop: rem(0.8) }}>
          <button
            type="button"
            class="primary"
            onClick={() => picker.current?.click()}
            data-testid="add-songs"
          >
            Add my songs
          </button>
          {isBuilt('editor') && (
            <a class="button" href={href('editor')}>
              Write or import a score
            </a>
          )}
          {isBuilt('find') && (
            <a class="button" href={href('find')}>
              Find a song
            </a>
          )}
        </div>
        <input
          ref={picker}
          type="file"
          accept=".json,.abc,.txt,application/json,text/plain"
          hidden
          onChange={onPick}
          data-testid="song-file"
        />
        {message && (
          <div
            class={`note-box ${message.ok ? 'good' : 'bad'}`}
            data-testid="import-message"
            style={{ marginTop: rem(0.8) }}
          >
            {message.lines.map((l) => (
              <p>{l}</p>
            ))}
          </div>
        )}
      </section>
      <section class="card">
        <h2>Tunes that come with the app</h2>
        <p class="small muted">
          Written for this app, so they are free to share. Each one exists to practise one thing.
        </p>
        {list(builtIn)}
      </section>
    </main>
  );
}
