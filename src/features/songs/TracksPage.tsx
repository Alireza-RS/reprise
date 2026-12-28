// The page of a song that is in separate sound files: all of them play
// together, each with a switch. And each can be taken by itself to have its
// notes written down.

import { useMemo, useState } from 'preact/hooks';
import { plural } from '../../app/format';
import { stop } from '../../app/player';
import { go } from '../../app/router';
import { inTracks, store } from '../../app/state';
import { speedOf } from '../../engine/tracks/click';
import { hasNotes, type Track, type Tracks } from '../../engine/tracks/tracks';
import { Fold } from '../../ui/Fold';
import { PageTop } from '../../ui/PageTop';
import { clock } from '../../ui/PlayerBar';
import { openRecording } from '../recording/take';
import { ToFreestyle } from '../freestyle/way';
import { NotHere, Play, Players, Remove } from './BeatPage';
import { CARRIED, LEFT_BEHIND } from './soundfiles';
import { dropTracks, keepTracks, pieceOfTracks } from './tracks';

/** So much the speed may move without anybody noticing, in beats a minute. */
const HOLDS = 1.5;

/** Where the lines in its picture come from. */
function saidBars({ bars, heard }: Tracks): string {
  if (bars) {
    const { bpm, from, to } = speedOf(bars);
    const moves =
      to - from > HOLDS ? `, moving between ${Math.round(from)} and ${Math.round(to)}` : '';
    return `The click among them tells the bars: ${Math.round(bpm)} beats a minute${moves}. It is switched off to begin with.`;
  }
  if (heard) return `${Math.round(heard.bpm)} beats a minute, as the app hears it.`;
  return 'The app heard no steady beat in it, so the lines in the picture stand two seconds apart.';
}

function Name(props: {
  value: string;
  /** What it names, for whoever has the page read to them. */
  of?: string;
  testId: string;
  onName: (name: string) => void;
}) {
  return (
    <input
      type="text"
      value={props.value}
      maxLength={80}
      aria-label={props.of}
      onChange={({ currentTarget }) => {
        const next = currentTarget.value.trim();
        if (next) props.onName(next);
        else currentTarget.value = props.value;
      }}
      data-testid={props.testId}
    />
  );
}

/** How one of the instruments becomes notes, to be learned like any song. */
function Learn({ title, tracks }: Tracks) {
  const [missing, setMissing] = useState<string | null>(null);
  const some = tracks.filter(({ name }) => hasNotes(name));
  if (some.length === 0) return null;
  const toNotes = async ({ file, name }: Track) => {
    const kept = await store.getBlob(file);
    if (!kept) return setMissing(name);
    stop();
    void openRecording(new File([kept.blob], `${title}, ${name}`, { type: kept.mime }));
    go('recording');
  };
  return (
    <section class="card" data-testid="learn-one">
      <h2>Learn one of its instruments</h2>
      <p>
        Have its notes written down, and play it yourself. The app hears one instrument by itself
        better than a whole band. What it writes is a draft, which you put right. Whose notes?
      </p>
      <div class="row left">
        {some.map((track) => (
          <button
            type="button"
            class="chip"
            onClick={() => void toNotes(track)}
            data-testid={`notes-${track.file}`}
          >
            {track.name}
          </button>
        ))}
      </div>
      {missing && (
        <p class="note-box bad" role="alert">
          The sound file of “{missing}” is not on this device.
        </p>
      )}
    </section>
  );
}

/** What everything is called, how much room it takes, and how to be rid of it. */
function Files({ id, song }: { id: string; song: Tracks }) {
  const { title, tracks } = song;
  const bytes = tracks.reduce((sum, track) => sum + track.bytes, 0);
  const areLarge = tracks.some((track) => track.bytes > CARRIED);
  return (
    <Fold name={`track-files/${id}`} class="fold" data-testid="track-files">
      <summary>Its names and its files</summary>
      <div class="stack">
        <label class="stacked">
          <span>The song</span>
          <Name
            value={title}
            testId="tracks-title"
            onName={(name) => void keepTracks(id, { ...song, title: name })}
          />
        </label>
        <div class="stacked">
          <span>Its instruments</span>
          {tracks.map((track, i) => (
            <Name
              key={track.file}
              value={track.name}
              of={`Instrument ${i + 1}`}
              testId="track-name"
              onName={(name) =>
                void keepTracks(id, {
                  ...song,
                  tracks: tracks.map((one) => (one === track ? { ...one, name } : one)),
                })
              }
            />
          ))}
        </div>
        <p class="small muted">
          The files have {(bytes / 1_000_000).toFixed(1)} MB together and are kept with your record,
          unchanged.
          {areLarge &&
            ` Some have more than 5 MB: ${LEFT_BEHIND} On the other device those instruments would then be silent.`}
        </p>
        <Remove
          what="Remove this song"
          says={`Remove “${title}” with its ${plural(tracks.length, 'sound file')}? This cannot be undone.`}
          onRemove={() => dropTracks(id, song)}
        />
      </div>
    </Fold>
  );
}

export function TracksScreen({ args }: { args: string[] }) {
  const id = args[0] ?? '';
  const song = inTracks.value.find((one) => one.id === id)?.song;
  const piece = useMemo(() => song && pieceOfTracks(id, song), [id, song]);
  if (!song || !piece) return <NotHere what="This song is not among your songs." />;
  return (
    <main class="page" data-testid="tracks">
      <PageTop title={song.title} label="Song" tone="rust" above="songs" />
      <p class="muted small" data-testid="tracks-about">
        {plural(song.tracks.length, 'recording')} that play together, {clock(song.seconds)} long.{' '}
        {saidBars(song)}
      </p>
      <section class="card">
        <div class="row">
          <Play piece={piece} />
          <ToFreestyle home={piece.name} />
        </div>
        <Players piece={piece} />
      </section>
      <Learn {...song} />
      <Files id={id} song={song} />
    </main>
  );
}
