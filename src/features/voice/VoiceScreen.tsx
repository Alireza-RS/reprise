// The page about singing: the learner's range, a song to sing, the exercises,
// a look at the voice by itself, and what was recorded.

import { useRef, useState } from 'preact/hooks';
import { dayPhrase } from '../../app/format';
import { href } from '../../app/router';
import { catalog, isLearned, learner, prefs } from '../../app/state';
import { lessonById } from '../../content/lessons';
import { noteName } from '../../engine/music/notes';
import { chunkLabel } from '../../engine/score/chunks';
import { currentSong } from '../../engine/session/planner';
import { KNOWN_THRESHOLD } from '../../engine/skills/bkt';
import type { Song } from '../../engine/songs/library';
import { fitTune } from '../../engine/voice/fit';
import { middle } from '../../engine/voice/line';
import type { Way } from '../../engine/voice/phrasing';
import type { VoiceRange } from '../../engine/voice/range';
import { InFarsi, Lines, Named } from '../../ui/farsi';
import { Nastaliq } from '../../ui/Nastaliq';
import { PageTop } from '../../ui/PageTop';
import { DOOR, NAME as AVAZ } from '../solo/words';
import { VoiceGraph } from './Graph';
import { useHearing } from './hearing';
import { WAY_NAMES } from './lineWords';
import { MicGate, rangeOf, RangeStrip } from './parts';
import { RangeFinder } from './RangeFinder';
import { ThenAndNow, usePairs } from './TakeList';
import { Unhurt } from './Unhurt';
import { offWords, rangeWords } from './words';

/** The exercises in the order in which they build on each other, and what each is good for. */
const EXERCISES: readonly { skill: string; name: string; text: string }[] = [
  { skill: 'voice.match', name: 'Match a note', text: 'Hear one, find it, and hold it.' },
  {
    skill: 'voice.steady',
    name: 'One long note',
    text: 'As long and as even as your air lasts.',
  },
  {
    skill: 'voice.slide',
    name: 'Slide and land',
    text: 'Glide up to a note and stop right on it.',
  },
  { skill: 'voice.legato', name: 'Joined notes', text: 'Three notes as one sound without a gap.' },
  {
    skill: 'voice.interval',
    name: 'Jumps',
    text: 'The ones in your song: heard first, then sung.',
  },
  { skill: 'voice.onset', name: 'On the beat', text: 'Come in exactly when the click does.' },
];

/** The ways to practise a line of a song, one after the other. */
const LINE_BY_LINE: readonly { way: Way; text: string }[] = [
  { way: 'say', text: 'Only the words, in the rhythm of the tune.' },
  { way: 'breath', text: 'To the end of the thought, without a gap.' },
  { way: 'band', text: 'They play everything but the tune.' },
  { way: 'alone', text: 'The app counts and falls silent. Keep its pace.' },
  { way: 'late', text: 'Leave the beat on purpose, and be back in time.' },
];

const LESSONS_OF_SINGING = [
  'voice',
  'steady',
  'sung-start',
  'one-breath',
  'late',
  'between-keys',
  'tahrir',
] as const;

/** Songs shown before the others are asked for. */
const SOME = 4;

function Mark(props: { skill: string; unit?: string }) {
  const state = learner().get(props.skill);
  if (!state) return <span class="pill">new</span>;
  const best = props.unit && state.level > 0 ? `, best ${state.level}${props.unit}` : '';
  return state.pKnow >= KNOWN_THRESHOLD ? (
    <span class="pill good">known{best}</span>
  ) : (
    <span class="pill warn">learning{best}</span>
  );
}

const tuneOf = (song: Song) =>
  song.score.melody.map((n) => ({ midi: Math.round(n.midi), length: n.durTicks }));

/** Songs worth singing first: the one in hand, then those with words, then the rest of the learner's own. */
function songsToSing(): Song[] {
  const model = learner();
  const all = catalog.value.allSongs().filter((s) => s.instrument !== 'guitar' && !s.waits);
  const inHand = currentSong(model, catalog.value, prefs.value.songId);
  const rank = (s: Song) =>
    s.id === inHand
      ? 0
      : s.score.hasLyrics
        ? s.origin === 'mine'
          ? 1
          : 2
        : s.origin === 'mine'
          ? 3
          : 4;
  return all.filter((s) => s.score.melody.length > 0).sort((a, b) => rank(a) - rank(b));
}

function SongRow(props: { song: Song; range: VoiceRange | null }) {
  const { song, range } = props;
  const steps = (catalog.value.path(song.id)?.steps ?? []).flatMap(({ chunk, sing }) =>
    sing ? [{ chunk, sing }] : [],
  );
  const known = steps.filter((s) => isLearned(s.sing)).length;
  const next = steps.find((s) => !isLearned(s.sing)) ?? steps.at(-1);
  if (!next) return null;
  const at = range && fitTune(tuneOf(song), song.score.signature, range);
  const isBeyond = !!at && at.above + at.below > 0;
  return (
    <li>
      <div>
        <strong>{song.title}</strong>
        <span class="small muted">
          {song.score.hasLyrics ? 'With words. ' : ''}
          {known} of {steps.length} parts known.
          {at && (
            <>
              {' '}
              For you from {noteName(at.low)} to {noteName(at.high)}
              {isBeyond ? ', more than your easy range' : ''}.
            </>
          )}
        </span>
      </div>
      <span class="row">
        <a class="button" href={href(`practise/${next.sing}`)} data-testid={`sing-${song.id}`}>
          Sing {chunkLabel(next.chunk)}
        </a>
        {song.score.hasLyrics && (
          <a class="button" href={href(`line/${song.id}`)} data-testid={`lines-${song.id}`}>
            Line by line
          </a>
        )}
      </span>
    </li>
  );
}

/** The voice by itself: which note it is on, and what it does there. Nothing is marked. */
function OnlyLooking() {
  const [note, setNote] = useState<{ midi: number; off: number } | null>(null);
  const looked = useRef(0);
  const hearing = useHearing((heard, t) => {
    if (t - looked.current < 120) return;
    looked.current = t;
    const recent = heard.points.filter((p) => p.ms > t - 300);
    if (recent.length < 5) return setNote(null);
    const at = middle(recent.map((p) => p.midi));
    const midi = Math.round(at);
    setNote({ midi, off: (at - midi) * 100 });
  });
  const range = rangeOf() ?? { low: 45, high: 69 };
  const isC = (midi: number) => midi % 12 === 0;
  const all = Array.from({ length: range.high - range.low + 1 }, (_, i) => range.low + i);
  return (
    <>
      <VoiceGraph
        label="Your voice as a line: higher notes are further up."
        bands={all.filter(isC).map((midi) => ({ midi, label: noteName(midi) }))}
        low={range.low}
        high={range.high}
        points={() => hearing.points}
        now={() => performance.now()}
        isRunning
      />
      <p class="voice-say" role="status" data-testid="free-note" data-midi={note?.midi ?? ''}>
        {note ? (
          <>
            <strong>{noteName(note.midi)}</strong>
            <span class="small">{offWords(note.off)}</span>
          </>
        ) : (
          'Sing or hum anything.'
        )}
      </p>
    </>
  );
}

export function VoiceScreen() {
  const [isFinding, setFinding] = useState(false);
  const [isLooking, setLooking] = useState(false);
  const [showsAll, setShowsAll] = useState(false);
  const pairs = usePairs();
  const range = rangeOf();
  const at = prefs.value.voice?.measuredAt;
  const songs = songsToSing();
  const listed = showsAll || songs.length <= SOME + 1 ? songs : songs.slice(0, SOME);
  return (
    <main class="page" data-testid="voice">
      <PageTop title="Voice" label="Sing" tone="sage" />
      <section class="card" data-testid="your-range">
        <h2>Your range</h2>
        {isFinding ? (
          <RangeFinder onDone={() => setFinding(false)} />
        ) : (
          <>
            {range ? (
              <>
                <p>
                  Easy for you: <strong data-testid="your-range-words">{rangeWords(range)}</strong>.
                  {at ? ` Measured ${dayPhrase(at)}.` : ''}
                </p>
                <RangeStrip range={range} />
                <p class="small muted">
                  Tunes are moved into it, an octave or a few keys up or down. That changes nothing
                  about the tune: it is the distances between its notes.
                </p>
              </>
            ) : (
              <p>
                Half a minute: hum a note, slide down as far as it is easy, and up. After that every
                tune is moved to where your voice is at home.
              </p>
            )}
            <button
              type="button"
              class={range ? '' : 'primary'}
              onClick={() => setFinding(true)}
              data-testid="find-range"
            >
              {range ? 'Measure again' : 'Find my range'}
            </button>
          </>
        )}
      </section>

      <section class="card" data-testid="sing-songs">
        <h2>Sing a song</h2>
        <p class="small muted">
          A few bars at a time, slowly at first, with your pitch drawn over the notes while you
          sing.
        </p>
        <ul class="sing-songs">
          {listed.map((song) => (
            <SongRow key={song.id} song={song} range={range} />
          ))}
        </ul>
        {listed.length < songs.length && (
          <button
            type="button"
            class="quiet"
            onClick={() => setShowsAll(true)}
            data-testid="all-sing"
          >
            Show all {songs.length} songs
          </button>
        )}
      </section>

      <section class="voice-parts" data-testid="voice-exercises">
        <h2>What singing is made of</h2>
        <div class="tiles">
          {EXERCISES.map(({ skill, name, text }) => (
            <a class="tile" href={href(`practise/${skill}`)} data-testid={`exercise-${skill}`}>
              <strong>
                {name}
                <Mark skill={skill} {...(skill === 'voice.steady' ? { unit: ' s' } : {})} />
              </strong>
              <span class="small muted">{text}</span>
            </a>
          ))}
        </div>
      </section>

      <section class="voice-parts" data-testid="voice-lines">
        <h2>A line as if you told it to somebody</h2>
        <p class="small muted">
          The words of a song, on the beat, with your voice drawn under them: first said, then sung,
          and in the end as early or as late as you like.
        </p>
        <div class="tiles">
          {LINE_BY_LINE.map(({ way, text }) => (
            <a
              class="tile"
              href={href(`practise/voice.${way}`)}
              data-testid={`exercise-voice.${way}`}
            >
              <strong>
                {WAY_NAMES[way]}
                <Mark skill={`voice.${way}`} />
              </strong>
              <span class="small muted">{text}</span>
            </a>
          ))}
        </div>
      </section>

      <InFarsi class="card" data-testid="solo-door">
        <h2 class="nastaliq">
          <Nastaliq text={AVAZ[0]} />
        </h2>
        <p class="cap" lang="en" dir="ltr">
          {AVAZ[1]}
        </p>
        <Lines of={DOOR} />
        <a class="button" href={href('avaz')} data-testid="to-avaz">
          <Named of={['شروع کن', 'Begin']} />
        </a>
      </InFarsi>

      <section class="card" data-testid="only-looking">
        <h2>Just look</h2>
        {isLooking ? (
          <MicGate>
            <OnlyLooking />
          </MicGate>
        ) : (
          <p class="small muted">
            See which note you are on, and what your voice does there. Nothing is marked or kept.
          </p>
        )}
        <button type="button" onClick={() => setLooking(!isLooking)} data-testid="look">
          {isLooking ? 'Enough' : 'Show me my voice'}
        </button>
      </section>

      <section class="card" data-testid="takes">
        <h2>Then and now</h2>
        {pairs?.map(({ first, latest }) => (
          <ThenAndNow key={first.id} first={first} latest={latest} />
        ))}
        {pairs?.length === 0 && (
          <p class="small muted" data-testid="no-takes">
            {prefs.value.keepTakes
              ? 'When you sing a part of a song, the first recording of it is kept here, and the latest one beside it. You hear yourself from the inside, and slow change is hard to notice. In a month the two will tell you more than any number.'
              : 'You have chosen in the settings not to keep recordings of your singing.'}
          </p>
        )}
      </section>

      <section class="card">
        <h2>How it works</h2>
        <p>
          A voice is steered by ear, and that can be trained. Seven lessons explain it from the
          beginning: what vibrates in your throat, what moves the pitch when you did not mean to,
          which part of a word belongs on the beat, where a line breathes, why some singers are late
          on purpose, which notes lie between the keys of a piano, and what tahrir is.
        </p>
        <div class="row left">
          {LESSONS_OF_SINGING.map((id) => (
            <a class="button" href={href(`why/${id}`)} data-testid={`lesson-${id}`}>
              {lessonById(id)!.title}
            </a>
          ))}
        </div>
        <Unhurt />
      </section>
    </main>
  );
}
