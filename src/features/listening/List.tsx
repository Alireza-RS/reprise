// The list of songs to judge, the verdicts so far, and the way to take them
// out of the app.

import { useState } from 'preact/hooks';
import { plural, saveTextFile } from '../../app/format';
import { useDocs } from '../../app/hooks';
import { go, href } from '../../app/router';
import { today } from '../../app/state';
import { keyLabel } from '../../engine/listen/tonic';
import {
  summarise,
  verdictOf,
  verdictsCsv,
  type TrackVerdicts,
} from '../../engine/listen/verdicts';
import { songSlug, vinylKey, type PackVinylTrack } from '../../engine/songs/library';
import { Fold } from '../../ui/Fold';
import { PageTop } from '../../ui/PageTop';
import { rem } from '../../ui/rem';
import { SURENESS } from './cards';
import { byPlace, place, sidesOf } from './places';

export function List() {
  const vinyl = useDocs<PackVinylTrack>('vinyl');
  const verdicts = useDocs<TrackVerdicts>('verdict');
  const [title, setTitle] = useState('');
  const [artist, setArtist] = useState('');
  const [album, setAlbum] = useState('');
  const [savedAs, setSavedAs] = useState('');
  if (!vinyl || !verdicts) return <main class="page" data-testid="loading" />;

  const done = new Map(verdicts.map((v) => [v.id, v.data]));
  const tracks = vinyl.map((v) => v.data).sort(byPlace);
  const marks = new Map(tracks.map((t) => [vinylKey(t), t.label]));
  const judged = (key: string) => (done.get(key) ? verdictOf(done.get(key)!) : null);
  const isHeard = (key: string) => !!done.get(key)?.listenings.some((l) => l.heard);
  const waiting = tracks.filter((t) => t.label === 'unheard' && !judged(vinylKey(t)));
  const heardBefore = tracks.filter((t) => t.label !== 'unheard' && !done.has(vinylKey(t)));
  const all = verdicts.map((v) => v.data);
  const withListening = all.filter((t) => t.listenings.length > 0);
  const sum = summarise(all);

  const startOther = () => {
    const name = title.trim();
    if (!name) return;
    const said = [name, artist.trim(), album.trim()].map(encodeURIComponent);
    go(`listen/x-${songSlug(`${name} ${artist}`)}/${said.join('/')}`);
  };

  const row = (t: PackVinylTrack) => (
    <li>
      <a class="tile" href={href(`listen/${vinylKey(t)}`)} data-testid={`track-${vinylKey(t)}`}>
        <strong>{t.title}</strong>
        <span class="small muted">
          {t.artist}. {place(t)}
          {t.recordTitle ? ` (${t.recordTitle})` : ''}.
        </span>
      </a>
    </li>
  );

  /** What was said of a song that has been listened to here. */
  const saidOf = (t: TrackVerdicts): string => {
    const v = verdictOf(t);
    const last = t.listenings.at(-1)!;
    const mark = { liked: 'liked', not_liked: 'not liked' }[marks.get(t.key) ?? ''];
    return [
      t.artist && `${t.artist}.`,
      v
        ? `At 15 seconds: ${v.gut === 'like' ? 'like' : 'not for me'} (${SURENESS[(v.sureness ?? 1) - 1]}). At the end: ${v.final === 'liked' ? 'liked' : 'not liked'}.`
        : mark
          ? `Marked as ${mark} in your list.`
          : last.final
            ? `${last.final === 'liked' ? 'Liked' : 'Not liked'}. There is no verdict at 15 seconds.`
            : 'No complete verdict yet.',
      last.tempo && `About ${Math.round(last.tempo.bpm)} beats a minute.`,
      last.tonic &&
        last.mode &&
        last.mode !== 'unsure' &&
        `${keyLabel(last.tonic.pc, last.mode)} by ear.`,
      isHeard(t.key) && 'Measured.',
    ]
      .filter(Boolean)
      .join(' ');
  };

  return (
    <main class="page airy" data-testid="listen">
      <PageTop title="Listening lab" label="Listen" tone="rust" />
      <p>
        Put a record on, or a track on another device, and press the button as the song begins.
        Fifteen seconds in, the app asks for your gut verdict; at the end it asks again. In between
        you can tap the beat to get the tempo and hum the note the song rests on to get its key. If
        you let it, the app listens along and measures the record as well. It shows you its numbers
        after your verdict, and it never guesses what that will be.
      </p>

      <section class="card" data-testid="verdict-summary">
        <h2>Your verdicts so far</h2>
        {sum.judged === 0 ? (
          <p data-testid="no-verdicts">
            None yet. A song counts once it has both verdicts: the one at fifteen seconds and the
            one at the end.
          </p>
        ) : (
          <>
            <p data-testid="summary-counts">
              {plural(sum.judged, 'song')} judged, {sum.liked} liked. Your fifteen-second verdict
              matched your final one for {sum.gutMatched} of {sum.judged}.
            </p>
            <p class="small muted" data-testid="summary-sure">
              When you were sure or certain: {sum.sure.matched} of {sum.sure.of}. When you were less
              sure: {sum.unsure.matched} of {sum.unsure.of}.
              {sum.judged < 20
                ? ' These are counts, not rates: with so few songs a percentage would claim more than the numbers can carry.'
                : ''}
            </p>
          </>
        )}
        <div class="row">
          <a class="button" href={href('taste')} data-testid="to-taste">
            What your likes have in common
          </a>
          <a class="button" href={href('recommend')} data-testid="to-recommend">
            What to hear next
          </a>
          <a class="button" href={href('ear')} data-testid="to-ear">
            Ear games
          </a>
          {withListening.length > 0 && (
            <button
              type="button"
              data-testid="export-verdicts"
              onClick={() =>
                void saveTextFile(
                  `reprise-verdicts-${today()}.csv`,
                  verdictsCsv(all),
                  'text/csv',
                ).then(setSavedAs)
              }
            >
              Save the verdicts as a spreadsheet file
            </button>
          )}
          {savedAs && <span class="small muted">Saved as {savedAs}.</span>}
        </div>
      </section>

      <section>
        <h2>Not heard yet</h2>
        {tracks.length === 0 ? (
          <p class="note-box" data-testid="no-vinyl">
            Your record list is not on this device. It comes from your private file: open{' '}
            <a href={href('add')}>Add a song</a> and give it that file. Until then, any song can be
            judged with the box below.
          </p>
        ) : waiting.length === 0 ? (
          <p data-testid="none-waiting">Every song marked as unheard in your list has a verdict.</p>
        ) : (
          <ul
            style={{ listStyle: 'none', padding: 0, margin: 0 }}
            class="stack"
            data-testid="waiting-list"
          >
            {waiting.map(row)}
          </ul>
        )}
      </section>

      {tracks.length > 0 && (
        <Fold name="sides" class="card" style={{ marginTop: rem(1) }} data-testid="sides">
          <summary>Let the app measure a whole side at once</summary>
          <p class="small muted">
            For the songs you have judged already. Put the side on, press one button and do
            something else: the app hears where one song ends and the next begins, and measures each
            of them.
          </p>
          <ul style={{ listStyle: 'none', padding: 0, margin: 0 }} class="stack">
            {sidesOf(tracks).map((side) => {
              const { record, side: name, recordTitle } = side[0]!;
              const measured = side.filter((t) => isHeard(vinylKey(t))).length;
              return (
                <li>
                  <a
                    class="tile"
                    href={href(`listen/side/${record}${name}`)}
                    data-testid={`side-${record}${name}`}
                  >
                    <strong>
                      Record {record}, side {name}
                    </strong>
                    <span class="small muted">
                      {recordTitle ? `${recordTitle}. ` : ''}
                      {plural(side.length, 'song')}
                      {measured === side.length
                        ? ', all measured'
                        : measured > 0
                          ? `, ${measured} measured`
                          : ''}
                      .
                    </span>
                  </a>
                </li>
              );
            })}
          </ul>
        </Fold>
      )}

      {withListening.length > 0 && (
        <section>
          <h2>Listened to here</h2>
          <ul
            style={{ listStyle: 'none', padding: 0, margin: 0 }}
            class="stack"
            data-testid="judged-list"
          >
            {withListening.map((t) => (
              <li>
                <a class="tile" href={href(`listen/${t.key}`)} data-testid={`judged-${t.key}`}>
                  <strong>{t.title}</strong>
                  <span class="small muted">{saidOf(t)}</span>
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section class="card">
        <h2>Another song</h2>
        <p class="small muted">
          Any record or streaming track. Only the title is needed. The name of the record helps to
          see later whether your likes go by record.
        </p>
        <div class="row">
          <input
            type="text"
            placeholder="Title"
            value={title}
            onInput={(e) => setTitle((e.target as HTMLInputElement).value)}
            data-testid="other-title"
            aria-label="Title"
          />
          <input
            type="text"
            placeholder="Artist (optional)"
            value={artist}
            onInput={(e) => setArtist((e.target as HTMLInputElement).value)}
            data-testid="other-artist"
            aria-label="Artist"
          />
          <input
            type="text"
            placeholder="Record (optional)"
            value={album}
            onInput={(e) => setAlbum((e.target as HTMLInputElement).value)}
            data-testid="other-album"
            aria-label="Record"
          />
          <button
            type="button"
            class="primary"
            disabled={!title.trim()}
            onClick={startOther}
            data-testid="other-start"
          >
            Listen to this one
          </button>
        </div>
      </section>

      {heardBefore.length > 0 && (
        <Fold name="judged-on-paper">
          <summary>
            Songs from your list that you have already judged on paper ({heardBefore.length})
          </summary>
          <p class="small muted">
            Their marks came with your file. Listening again here adds the tempo and the key; it
            does not change the mark.
          </p>
          <ul style={{ listStyle: 'none', padding: 0, margin: 0 }} class="stack">
            {heardBefore.map(row)}
          </ul>
        </Fold>
      )}
    </main>
  );
}
