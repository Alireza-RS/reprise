// Music of the learner's own. A file is chosen or dropped, the app sees what
// it is, and asks what is to become of it: a recording is cut into phrases,
// turned into notes, or goes round as a beat; notes are cut into parts that
// the sessions teach. Below that stands what has come in already.

import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { clockText, plural } from '../../app/format';
import { stop } from '../../app/player';
import { go, href, parse, trail } from '../../app/router';
import { chooseSong, inTracks, solos, songs, verses } from '../../app/state';
import { nameOf, placeAt } from '../../content/places';
import { bpmOf } from '../../engine/beats/beats';
import { DoorLine } from '../../ui/DoorLine';
import { useDrop } from '../../ui/drop';
import { Fold } from '../../ui/Fold';
import { More } from '../../ui/More';
import { PageTop } from '../../ui/PageTop';
import { To } from '../../ui/To';
import { pastedAt, useSheets } from '../charts/own';
import { LONGEST as LONGEST_NOTES, openRecording } from '../recording/take';
import { AnyVoice } from '../solo/AnyVoice';
import { doneOn, LONGEST as LONGEST_VOICE, pageOf, takeSolo, takeVoice } from '../solo/keep';
import { SoloPages } from '../solo/screens';
import { aboutOne } from '../solo/words';
import { allBeats } from './beats';
import { broughtHere, lookAt, type Brought } from './brought';
import { keep, type Added } from './keep';
import { LONGEST as LONGEST_BEAT, takeBeat } from './ownbeat';
import { AddedLine, Audiveris } from './parts';
import { Preview } from './Preview';
import { useSoundFiles, type Choosing } from './soundfiles';
import { takeTracks } from './tracks';

// ---- what can become of it --------------------------------------------------------------

interface Way {
  name: string;
  farsi?: string | undefined;
  says: string;
  /** So long a recording may be for it, in seconds. */
  most: number;
}

const VOICE: Way = {
  name: 'Sing it, phrase by phrase',
  says: 'For a voice that sings alone. The app cuts it wherever the singer breathes. Listen, slower if you like, sing each phrase back, and see where you differ.',
  most: LONGEST_VOICE,
};
const AVAZ: Way = {
  name: nameOf('avaz'),
  farsi: placeAt('avaz')?.farsi,
  says: 'The same for avaz, and in Farsi: with a map of its breaths, its peak and its tahrir, and a lesson for each.',
  most: LONGEST_VOICE,
};
const NOTES: Way = {
  name: 'Turn it into notes and learn them',
  says: 'For any song. The app writes down the notes it hears, and you put them right. Then your sessions teach them to you, a few bars at a time.',
  most: 60 * LONGEST_NOTES,
};
const BEAT: Way = {
  name: 'Play or sing over it',
  says: 'It goes round and round, like a beat. The app finds its speed and where its bars begin.',
  most: LONGEST_BEAT,
};

const upTo = ({ most }: Way): string => `up to ${most / 60} min`;

const takeNotes = async ([file]: readonly File[]): Promise<string> => {
  void openRecording(file!);
  return 'recording';
};

/** The file that was chosen, and what the learner would like to do with it. */
function Question(props: {
  file: File;
  name: string;
  seconds: number | null;
  onOther: () => void;
}) {
  const { file, name, seconds, onOther } = props;
  const ways: readonly (readonly [string, Way, Choosing])[] = [
    ['voice', VOICE, useSoundFiles(takeVoice, { testId: 'voice' })],
    ['avaz', AVAZ, useSoundFiles(takeSolo, { testId: 'solo' })],
    ['notes', NOTES, useSoundFiles(takeNotes, { testId: 'notes' })],
    ['beat', BEAT, useSoundFiles(takeBeat, { testId: 'beat' })],
  ];
  const isBusy = ways.some(([, , how]) => how.isBusy);
  return (
    <Asked label={seconds === null ? 'A recording' : `A recording, ${clockText(seconds)}`}>
      <h2>What would you like to do with “{name}”?</h2>
      <ul class="doors">
        {ways.map(([id, { most, ...way }, how]) => {
          const isTooLong = seconds !== null && seconds > most;
          return (
            <DoorLine
              {...way}
              key={id}
              now={how.isBusy ? how.busy : isTooLong ? upTo({ most, ...way }) : undefined}
              isOff={isBusy || isTooLong}
              onPress={() => how.take([file])}
              testId={`do-${id}`}
            >
              {how.beside}
            </DoorLine>
          );
        })}
      </ul>
      <button type="button" class="quiet" disabled={isBusy} onClick={onOther}>
        Choose another file
      </button>
    </Asked>
  );
}

/** Several sound files at once: they are one song, or else each has to come by itself. */
function Together({ files, onOther }: { files: readonly File[]; onOther: () => void }) {
  const tracks = useSoundFiles(takeTracks, { testId: 'tracks', areMany: true });
  return (
    <Asked label={plural(files.length, 'recording')}>
      <h2>Are they the instruments of one song?</h2>
      <ul class="doors">
        <DoorLine
          name="Yes, play them together"
          says="Each file is one instrument, and gets a switch."
          now={tracks.isBusy ? tracks.busy : undefined}
          isOff={tracks.isBusy}
          onPress={() => tracks.take(files)}
          testId="do-tracks"
        >
          {tracks.beside}
        </DoorLine>
        <DoorLine
          name="No, they are different songs"
          says="Then choose them one at a time: the app asks of each what you would like to do with it."
          isOff={tracks.isBusy}
          onPress={onOther}
          testId="one-by-one"
        />
      </ul>
    </Asked>
  );
}

/** A question about what was chosen. Whoever reads the page with a screen reader is taken there. */
function Asked({ label, children }: { label: string; children: ComponentChildren }) {
  const card = useRef<HTMLElement>(null);
  useEffect(() => card.current?.focus(), []);
  return (
    <section
      class="board-card doors-card tone-main what-to-do"
      ref={card}
      tabIndex={-1}
      data-testid="what-to-do"
    >
      <p class="label">{label}</p>
      {children}
    </section>
  );
}

// ---- what has come in ----------------------------------------------------------------------

interface Mine {
  path: string;
  title: string;
  /** What it has become. */
  says: string;
  added: number;
}

/** Everything the learner has brought, or written, or played: what came in last stands first. */
function useMine(): readonly Mine[] {
  const sheets = useSheets() ?? [];
  const all: Mine[] = [
    // (What the app has fetched itself is on the page of avaz.)
    ...solos.value
      .filter(({ solo }) => !solo.from)
      .map(({ id, solo }) => {
        const { title, seconds, phrases, added } = solo;
        const done = phrases.filter((_, k) => doneOn(id, solo, k)).length;
        const says = `A voice, ${aboutOne(seconds, phrases.length, done)[1]}`;
        return { path: pageOf(id), title, says, added };
      }),
    ...inTracks.value.map(({ id, song }) => ({
      path: `tracks/${id}`,
      title: song.title,
      says: `${plural(song.tracks.length, 'recording')} that play together`,
      added: song.added,
    })),
    ...allBeats().flatMap(({ beat, own }) =>
      own
        ? {
            path: `beat/${beat.id}`,
            title: beat.title,
            says: `A beat, ${Math.round(bpmOf(beat))} beats a minute`,
            added: own.added,
          }
        : [],
    ),
    ...[...songs.value, ...verses.value]
      .filter(({ origin, terms }) => origin === 'mine' && !terms)
      .map(({ id, title, source, addedAt = 0 }) => ({
        path: `song/${id}`,
        title,
        says: source,
        added: addedAt,
      })),
    ...sheets.map(({ id, own }) => ({
      path: `chart/${id}`,
      title: own.title,
      says: 'Its chords, as you pasted them',
      added: pastedAt(id),
    })),
  ];
  return all.sort((a, b) => b.added - a.added);
}

/** So many are listed at once. */
const LISTED = 6;

function YourOwn() {
  const mine = useMine();
  const [isWhole, setIsWhole] = useState(false);
  if (mine.length === 0) return null;
  return (
    <section class="card" data-testid="what-you-brought">
      <h2>What you have brought</h2>
      <ul class="stack plain">
        {mine.slice(0, isWhole ? mine.length : LISTED).map(({ path, title, says }) => (
          <li key={path}>
            <a class="tile" href={href(path)} data-testid={`own-${path}`}>
              <strong dir="auto">{title}</strong>
              <span class="small muted">{says}</span>
            </a>
          </li>
        ))}
      </ul>
      {!isWhole && mine.length > LISTED && (
        <More onMore={() => setIsWhole(true)}>Show all {mine.length}</More>
      )}
    </section>
  );
}

// ---- the page --------------------------------------------------------------------------------

function WhichFiles() {
  return (
    <Fold name="which-files" class="fold" data-testid="which-files">
      <summary>Which files work</summary>
      <p>
        Recordings: MP3, M4A, WAV, OGG and FLAC on nearly every device, and films with sound in
        them.
      </p>
      <p>
        Notes: <strong>MusicXML</strong> (.musicxml, .mxl), which every notation program can save;{' '}
        <strong>MuseScore</strong> (.mscz, .mscx); <strong>MIDI</strong> (.mid), which knows the
        keys but not how they are written, so look at the bar lines; and <strong>ABC</strong>{' '}
        (.abc), in which folk tunes are typed.
      </p>
      <p>
        A PDF or a photo of a page is a picture, and the app cannot read notes from a picture. Let{' '}
        <Audiveris /> turn it into MusicXML first, or put the notes in yourself under{' '}
        <To at="write" />.
      </p>
    </Fold>
  );
}

/** The name that was looked for in vain a page ago: whoever writes the song down need not type it again. */
function lookedFor(): string {
  const { name, args } = parse(trail.value.at(-1) ?? '');
  return (name === 'add' && args[0]) || '';
}

/** What there is to do with music of one's own, each with the way to it. */
function WhatItCanBecome({ onChoose }: { onChoose: () => void }) {
  const beat = useSoundFiles(takeBeat, { testId: 'beat' });
  const tracks = useSoundFiles(takeTracks, { testId: 'tracks', areMany: true });
  const words = lookedFor();
  return (
    <>
      <section class="board-card doors-card tone-sage">
        <h2>A recording</h2>
        <ul class="doors">
          <DoorLine {...VOICE} now={upTo(VOICE)} to="bring/sing" testId="way-voice" />
          <DoorLine {...AVAZ} now={upTo(AVAZ)} to="avaz" testId="way-avaz" />
          <DoorLine {...NOTES} now={upTo(NOTES)} to="recording" testId="way-notes" />
          <DoorLine
            {...BEAT}
            now={beat.isBusy ? beat.busy : upTo(BEAT)}
            isOff={beat.isBusy}
            onPress={beat.choose}
            testId="way-beat"
          >
            {beat.beside}
          </DoorLine>
          <DoorLine
            name="Switch its instruments on and off"
            says="For a song that comes in separate sound files, one for each instrument. They play together, and each has a switch."
            now={tracks.isBusy ? tracks.busy : undefined}
            isOff={tracks.isBusy}
            onPress={tracks.choose}
            testId="way-tracks"
          >
            {tracks.beside}
          </DoorLine>
        </ul>
      </section>
      <section class="board-card doors-card tone-rust">
        <h2>Notes</h2>
        <ul class="doors">
          <DoorLine
            name="A file of notes"
            says="Out of a notation program, off a website or from a keyboard. It is cut into short parts, and your sessions teach them one after the other."
            onPress={onChoose}
            testId="way-file"
          />
          <DoorLine
            name="A page out of a book"
            says="Press each key and tap the shape of its note. The app writes it down and plays it back."
            to={words ? `write/${encodeURIComponent(words)}` : 'write'}
            testId="way-write"
          />
          <DoorLine
            name="Chords from a website"
            says="Paste them in, and a small band plays them with you."
            to="sheet/new"
            testId="way-chords"
          />
        </ul>
      </section>
    </>
  );
}

function OwnMusic() {
  const [what, setWhat] = useState<Brought | null>(null);
  const [isLooking, setIsLooking] = useState(false);
  const [added, setAdded] = useState<Added | null>(null);
  const picker = useRef<HTMLInputElement>(null);
  /** Counts what was chosen: what is still being looked at when something else comes is not wanted any more. */
  const turn = useRef(0);
  const look = async (files: readonly File[]) => {
    stop();
    const mine = (turn.current += 1);
    setAdded(null);
    setWhat(null);
    setIsLooking(true);
    const found = await lookAt(files);
    if (mine !== turn.current) return;
    setIsLooking(false);
    setWhat(found);
  };
  const { isOver, onto } = useDrop((files) => void look(files));
  // What was chosen or dropped on another page.
  useEffect(() => {
    const files = broughtHere();
    if (files.length > 0) void look(files);
    return () => void (turn.current += 1);
  }, []);
  const choose = () => picker.current?.click();
  const isAsked = what?.kind === 'recording' || what?.kind === 'recordings';
  return (
    <main class={`page bring${isOver ? ' is-over' : ''}`} data-testid="bring" {...onto}>
      <PageTop />
      <p>
        Open what you have, and the app takes it apart into pieces small enough to learn. It stays
        on this device: nothing of it is sent to anybody.
      </p>
      <input
        ref={picker}
        type="file"
        multiple
        hidden
        onChange={(event) => {
          const input = event.currentTarget;
          const files = [...(input.files ?? [])];
          input.value = '';
          if (files.length > 0) void look(files);
        }}
        data-testid="song-file"
      />
      {what?.kind === 'recording' && <Question {...what} onOther={choose} />}
      {what?.kind === 'recordings' && <Together files={what.files} onOther={choose} />}
      {!isAsked && (
        <section class="drop">
          <strong>Drop a file here</strong>
          <button
            type="button"
            class="primary"
            disabled={isLooking}
            onClick={choose}
            data-testid="choose-file"
          >
            {isLooking ? 'Looking at it …' : 'Choose a file'}
          </button>
          <span class="small muted">
            The app sees what it is, and asks what you would like to do with it.
          </span>
        </section>
      )}
      <div aria-live="polite">
        {what?.kind === 'said' && (
          <div class={`note-box ${what.isGood ? 'good' : 'bad'}`} data-testid="import-message">
            {what.lines.map((line) => (
              <p>{line}</p>
            ))}
          </div>
        )}
        {added && <AddedLine added={added} />}
      </div>
      <YourOwn />
      {!isAsked && <WhatItCanBecome onChoose={choose} />}
      <section class="card folds">
        <WhichFiles />
      </section>
      {what?.kind === 'notes' && (
        <Preview
          offer={what.offer}
          onClose={() => setWhat(null)}
          onAdd={async (one, song, pick, waits) => {
            const kept = await keep(one, song, pick, waits);
            setWhat(null);
            if (waits) return setAdded(kept);
            await chooseSong(kept.id);
            go(`song/${kept.id}`);
          }}
        />
      )}
    </main>
  );
}

/** One's own music; the page for any voice that sings alone; and the pages of the recordings that were opened there. */
export function BringScreen({ args: [how, id, place] }: { args: string[] }) {
  if (how !== 'sing') return <OwnMusic />;
  return id ? <SoloPages id={id} place={place} /> : <AnyVoice />;
}
