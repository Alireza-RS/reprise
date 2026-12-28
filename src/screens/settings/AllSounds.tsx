// The recordings of all instruments, fetched at once.

import { useEffect, useState } from 'preact/hooks';
import { plural } from '../../app/format';
import { bytesOf, fetchAll, fetchingAll, stopFetchingAll } from '../../app/fetchall';
import { allSounds, HOST, type SoundFile } from '../../app/host';

const megabytes = (bytes: number): string => `${Math.max(1, Math.round(bytes / 1e6))} MB`;

export function AllSounds() {
  const sounds = allSounds();
  const [missing, setMissing] = useState<readonly SoundFile[] | null>(null);
  /** Whether some of them could not be had when they were last asked for. */
  const [isFailed, setFailed] = useState(false);
  const now = fetchingAll.value;
  const isFetching = now !== null;
  useEffect(() => {
    if (!sounds || isFetching) return;
    let isHere = true;
    sounds.missing().then(
      (files) => isHere && setMissing(files),
      () => undefined,
    );
    return () => void (isHere = false);
  }, [isFetching]);
  if (!sounds) return null;

  const fetchThem = async () => {
    setFailed(false);
    let failed = 0;
    const end = fetchingAll.subscribe((state) => void (failed = state?.failed ?? failed));
    await fetchAll();
    end();
    setFailed(failed > 0);
  };
  const where = HOST === 'obsidian' ? 'in the plugin’s folder' : 'in this browser';
  return (
    <section class="card" data-testid="all-sounds">
      <h2>All instruments at once</h2>
      <p>
        An instrument is fetched when a piece first needs it, and stays {where}. You can also fetch
        everything now: every instrument, every singer, the choir, the drums and the beats. Then
        nothing has to be waited for later, and all of it plays without a connection.
      </p>
      {now ? (
        <>
          <progress
            max={Math.max(1, now.ofBytes)}
            value={now.bytes}
            aria-label="Recordings fetched"
          />
          <p class="row" role="status">
            <span data-testid="all-sounds-far">
              {now.ofFiles === 0
                ? 'Looking at what is here already.'
                : `${now.files} of ${plural(now.ofFiles, 'file')}, ${Math.round(now.bytes / 1e6)} of ${megabytes(now.ofBytes)}.`}
            </span>{' '}
            <button type="button" onClick={stopFetchingAll} data-testid="all-sounds-stop">
              Stop
            </button>
          </p>
        </>
      ) : missing === null ? null : missing.length === 0 ? (
        <p data-testid="all-sounds-here">
          <span class="pill good">
            All {sounds.all.length} files are here, {megabytes(bytesOf(sounds.all))} in all.
          </span>
        </p>
      ) : (
        <>
          {isFailed && (
            <p class="note-box" data-testid="all-sounds-failed">
              {plural(missing.length, 'file')} could not be fetched. What has come stays here. Look
              at the connection and try again.
            </p>
          )}
          <button
            type="button"
            class="primary"
            onClick={() => void fetchThem()}
            data-testid="all-sounds-fetch"
          >
            Fetch {missing.length < sounds.all.length ? 'the missing ' : ''}
            {plural(missing.length, 'file')} ({megabytes(bytesOf(missing))})
          </button>
        </>
      )}
    </section>
  );
}
