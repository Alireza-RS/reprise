// The cards of the home page. The dark one is what the app has planned for
// today, and the song it works on. The others are the parts of the app, each
// with its doors in it (doors.tsx).

import { dayPhrase, minutesPhrase } from '../../app/format';
import { useDocs } from '../../app/hooks';
import { href } from '../../app/router';
import { catalog, learner, now, songs, today } from '../../app/state';
import { micState } from '../../audio/mic';
import { LESSONS } from '../../content/lessons';
import { HANDS_SETS } from '../../content/hands';
import { FREE_PIECES, HITS } from '../../content/places';
import { RHYTHM_SETS } from '../../content/rhythms';
import { summarise, type TrackVerdicts } from '../../engine/listen/verdicts';
import {
  areaProgress,
  FULL_WEEK,
  milestoneOf,
  songProgress,
  weeksBack,
} from '../../engine/progress';
import type { SessionPlan } from '../../engine/session/planner';
import { EAR_SKILLS, GUITAR_CHORDS, VOICE_SKILLS } from '../../engine/skills/catalog';
import { midiInputs } from '../../midi/midi';
import { Arrow } from '../../ui/DoorLine';
import { FindBox } from '../../ui/Menu';
import { IslandMap } from '../skills/IslandMap';
import { mountainNow } from '../skills/now';
import { DoorCard, type Now } from './doors';
import { Card, DayBoxes, Gauge } from './parts';
import { partsOf, shortTime, todayLine } from './today';

/** What the app would hear the learner through now, in words. */
export function hearingThrough(): string {
  if (midiInputs.value.length > 0) return `the cable (${midiInputs.value[0]})`;
  return micState.value === 'on' ? 'the microphone' : 'the on-screen keys';
}

/** So many of so many, once there is one. Before that a door says only what is behind it. */
const of = (count: number, all: number): Now | null =>
  count > 0 ? { says: `${count} of ${all}`, share: count / all } : null;

/** The song that the sessions work on: what comes next in it, and its mountain. */
function YourSong({ songId }: { songId: string | null }) {
  const got = songId && songProgress(learner(), catalog.value, songId, now());
  if (!got)
    return (
      <a class="door your-song" href={href('songs')} data-testid="song-card-link">
        <span class="label">Your song</span>
        <span class="door-name">Choose one to begin with</span>
        <span class="door-says">The sessions work through one song at a time.</span>
      </a>
    );
  const song = catalog.value.song(songId)!;
  const island = mountainNow(song.id);
  const milestone = milestoneOf(learner(), catalog.value, song.id);
  return (
    <a class="door your-song" href={href(`song/${song.id}`)} data-testid="song-card-link">
      <span class="label">
        {got.notes > 0 ? 'The song you are learning' : 'The song you begin with'}
      </span>
      <span class="door-name">{song.title}</span>
      <Arrow class="door-arrow" />
      <span class="door-says">
        {got.next
          ? `${got.notes === 0 ? 'It starts with' : 'Next come'} ${got.next}.`
          : got.time < got.parts
            ? 'You can play every part of it. Now bring it in time.'
            : island?.isWon
              ? 'You have played it through without stopping.'
              : 'Every part is there. Now play all of it, without stopping.'}
        {milestone &&
          !milestone.played &&
          ` Play it cold on ${dayPhrase(milestone.dueAt)}, a month after you learned it.`}{' '}
        {got.notes > 0 && `${got.notes} of ${got.parts} parts are yours.`}
      </span>
      {island && <IslandMap island={island} isSmall />}
    </a>
  );
}

export function TodayCard(props: { plan: SessionPlan; onStart: () => void }) {
  const { plan } = props;
  const first = learner().skills.size === 0;
  return (
    <Card
      label="Today, picked for you"
      title={
        first
          ? 'Your first session'
          : plan.items.length > 0
            ? 'Today’s session'
            : 'All brought back'
      }
      to="today"
      testId="today-card"
    >
      <p data-testid="due-line">
        {todayLine(plan)}
        {plan.items.length > 0 && ` About ${minutesPhrase(plan.seconds)}.`}
      </p>
      <div class="gauges">
        {partsOf(plan).map((part) => (
          <Gauge
            name={part.name}
            says={shortTime(part.seconds)}
            share={part.seconds / Math.max(1, plan.seconds)}
          />
        ))}
      </div>
      <button type="button" class="primary big" onClick={props.onStart} data-testid="start-session">
        Start
      </button>
      <p class="aside stop-line">Stop whenever you like. What you have done is kept.</p>
      <YourSong songId={plan.songId} />
    </Card>
  );
}

const EXAMPLES = ['Für Elise', 'Clair de lune', 'The Entertainer'];

export function SongsPart() {
  return (
    <DoorCard
      id="songs"
      title="Find a song and play it"
      now={{
        songs: { says: String(songs.value.length) },
        hits: { says: String(HITS) },
      }}
    >
      <FindBox />
      <p class="find-says">
        {FREE_PIECES.toLocaleString('en')} free pieces to hear and to learn, and the chords of{' '}
        {HITS} hits.{' '}
        <span class="roomy">
          Try{' '}
          {EXAMPLES.map((example, k) => (
            <>
              {k > 0 && (k === EXAMPLES.length - 1 ? ' or ' : ', ')}
              <a href={href(`add/${encodeURIComponent(example)}`)}>{example}</a>
            </>
          ))}
          .
        </span>
      </p>
    </DoorCard>
  );
}

export function PlayPart() {
  const model = learner();
  const chords = GUITAR_CHORDS.filter((name) => model.known(`guitar.chord.${name}`)).length;
  const rhythms =
    RHYTHM_SETS.filter((set) => model.known(`rhythm.${set.id}`)).length +
    HANDS_SETS.filter((set) => model.known(`hands.${set.id}`)).length;
  return (
    <DoorCard
      id="play"
      now={{
        guitar: of(chords, GUITAR_CHORDS.length),
        time: of(rhythms, RHYTHM_SETS.length + HANDS_SETS.length),
      }}
    />
  );
}

export function SingPart() {
  const known = VOICE_SKILLS.filter((skill) => learner().known(skill.id)).length;
  return <DoorCard id="sing" now={{ voice: of(known, VOICE_SKILLS.length) }} />;
}

export function ListenPart() {
  const verdicts = useDocs<TrackVerdicts>('verdict');
  const sum = summarise((verdicts ?? []).map((doc) => doc.data));
  const known = EAR_SKILLS.filter((skill) => learner().known(skill.id)).length;
  return (
    <DoorCard
      id="listen"
      now={{
        ear: of(known, EAR_SKILLS.length),
        listen: sum.judged > 0 ? { says: `${sum.judged} judged` } : null,
      }}
    />
  );
}

export function UnderstandPart() {
  const model = learner();
  const read = LESSONS.filter((l) => model.stepsRead(l.id) >= l.steps.length).length;
  return (
    <DoorCard
      id="understand"
      now={{ why: of(read, LESSONS.length) ?? { says: String(LESSONS.length) } }}
    />
  );
}

export function ProgressPart() {
  const model = learner();
  const [week] = weeksBack(model, today(), 1);
  const rows = areaProgress(model, catalog.value);
  const met = rows.reduce((sum, row) => sum + row.met, 0);
  const known = rows.reduce((sum, row) => sum + row.known, 0);
  return (
    <DoorCard
      id="progress"
      now={{
        week: { says: week!.full ? 'full' : `${week!.sessions} of ${FULL_WEEK}` },
        stuck: met > 0 ? { says: `${known} of ${met}`, share: known / met } : null,
      }}
    >
      <DayBoxes week={week!} letters />
    </DoorCard>
  );
}
