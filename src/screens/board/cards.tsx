// The cards of the home page, one for each part of the app that has
// something to say about today. Each says how things stand in a few words and
// thin bars; what is behind them is one tap further.

import { APP_NAME } from '../../app/brand';
import { dayPhrase, minutesPhrase, plural } from '../../app/format';
import { useDocs } from '../../app/hooks';
import { href } from '../../app/router';
import { catalog, isLearned, learner, now, prefs, songs, today } from '../../app/state';
import { micState } from '../../audio/mic';
import { LESSONS } from '../../content/lessons';
import { HANDS_SETS } from '../../content/hands';
import { RHYTHM_SETS } from '../../content/rhythms';
import { summarise, type TrackVerdicts } from '../../engine/listen/verdicts';
import { noteName } from '../../engine/music/notes';
import {
  areaProgress,
  FULL_WEEK,
  milestoneOf,
  songProgress,
  weeksBack,
} from '../../engine/progress';
import type { SessionPlan } from '../../engine/session/planner';
import { EAR_SKILLS, GUITAR_CHORDS, VOICE_SKILLS } from '../../engine/skills/catalog';
import { AREA_LABEL } from '../../engine/skills/types';
import { midiInputs } from '../../midi/midi';
import { isBuilt } from '../registry';
import { ALL_PLACES } from '../Roadmap';
import { IslandMap } from '../skills/IslandMap';
import { mountainNow } from '../skills/now';
import { Card, DayBoxes, Gauge } from './parts';
import { partsOf, shortTime, songOf, todayLine } from './today';

/** What the app would hear the learner through now, in words. */
export function hearingThrough(): string {
  if (midiInputs.value.length > 0) return `the cable (${midiInputs.value[0]})`;
  return micState.value === 'on' ? 'the microphone' : 'the on-screen keys';
}

export function TodayCard(props: { plan: SessionPlan; onStart: () => void }) {
  const { plan } = props;
  const first = learner().skills.size === 0;
  const song = songOf(plan);
  const isHeard = plan.items.some(({ skill }) => catalog.value.get(skill)?.needs !== 'none');
  return (
    <Card
      tone="main"
      size="main"
      label="Today"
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
        {plan.items.length > 0 && (
          <span class="aside-line">
            About {minutesPhrase(plan.seconds)}
            {song ? `, working on “${song.title}”` : ''}.
            {isHeard ? ` Listening through ${hearingThrough()}.` : ''}
          </span>
        )}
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
    </Card>
  );
}

export function SongCard(props: { songId: string | null }) {
  const got = props.songId && songProgress(learner(), catalog.value, props.songId, now());
  if (!got)
    return (
      <Card tone="rust" label="Your song" title="No song yet" to="songs" testId="song-card">
        <p>The sessions work through one song at a time. Choose the one to begin with.</p>
      </Card>
    );
  const song = catalog.value.song(props.songId!)!;
  const island = mountainNow(song.id);
  const milestone = milestoneOf(learner(), catalog.value, song.id);
  return (
    <Card
      tone="rust"
      label="Your song"
      title={song.title}
      to={`song/${song.id}`}
      testId="song-card"
    >
      <div class="card-beside">
        <p>
          {got.next
            ? `${got.notes === 0 ? 'It starts with' : 'Next come'} ${got.next}.`
            : got.time < got.parts
              ? 'You can play every part of it. Now bring it in time.'
              : island?.isWon
                ? 'You have played it through without stopping.'
                : 'Every part is there. Now play all of it, without stopping.'}
          {milestone &&
            !milestone.played &&
            ` Play it cold on ${dayPhrase(milestone.dueAt)}, a month after you learned it.`}
        </p>
        {island && <IslandMap island={island} isSmall />}
      </div>
      <div class="gauges">
        <Gauge
          name="Note by note"
          says={`${got.notes} of ${got.parts}`}
          share={got.notes / got.parts}
        />
        <Gauge name="In time" says={`${got.time} of ${got.parts}`} share={got.time / got.parts} />
        {got.fresh !== null && (
          <Gauge
            name="Fresh in memory"
            says={`${Math.round(got.fresh * 100)}%`}
            share={got.fresh}
            testId="song-fresh"
          />
        )}
      </div>
      <a class="card-aside" href={href('hits')} data-testid="card-hits">
        Or play a hit
      </a>
    </Card>
  );
}

export function WeekCard() {
  const model = learner();
  const [week] = weeksBack(model, today(), 1);
  const full = model.weeksWithThreeSessions();
  return (
    <Card
      edge="gilt"
      label="This week"
      title={week!.full ? 'A full week' : `${week!.sessions} of ${FULL_WEEK} sessions`}
      to="week"
      testId="week-card"
    >
      <DayBoxes week={week!} letters />
      {model.skills.size === 0 ? (
        <p>Three short sessions make a full week, on any days you like.</p>
      ) : (
        <p data-testid="week-line">
          {plural(week!.sessions, 'session')} this week.{' '}
          {week!.full ? 'Anything more is extra. ' : 'Three make a full week, on any days. '}
          Full weeks so far: <strong>{full}</strong>.
        </p>
      )}
    </Card>
  );
}

export function StuckCard() {
  const rows = areaProgress(learner(), catalog.value);
  return (
    <Card tone="sage" label="Memory" title="What has stuck" to="stuck" testId="stuck-card">
      {rows.length === 0 ? (
        <p>Nothing yet. From your first session on, this fills in by itself.</p>
      ) : (
        <div class="gauges">
          {rows.map((row) => (
            <Gauge
              name={AREA_LABEL[row.area]}
              says={`${row.known} of ${row.met}`}
              share={row.known / row.met}
              testId={`stuck-${row.area}`}
            />
          ))}
        </div>
      )}
      <a class="card-aside" href={href('skills')} data-testid="link-map">
        See it as a map
      </a>
    </Card>
  );
}

export function WhyCard() {
  const model = learner();
  const done = (id: string, steps: number) => model.stepsRead(id) >= steps;
  const read = LESSONS.filter((l) => done(l.id, l.steps.length)).length;
  // The lesson that was begun last and is not finished, or else the first that has not been read.
  const begun = LESSONS.filter(
    (l) => model.stepsRead(l.id) > 0 && !done(l.id, l.steps.length),
  ).sort((a, b) => model.lessons.get(b.id)!.at - model.lessons.get(a.id)!.at)[0];
  const next = begun ?? LESSONS.find((l) => !done(l.id, l.steps.length));
  return (
    <Card
      label="Why it works"
      title={next ? next.title : 'Every lesson read'}
      to={next ? `why/${next.id}` : 'why'}
      testId="why-card"
    >
      <p>{next ? next.gist : 'All of them are there to go back to.'}</p>
      <div class="gauges">
        {begun && (
          <Gauge
            name="This lesson"
            says={`${model.stepsRead(begun.id)} of ${begun.steps.length} steps`}
            share={model.stepsRead(begun.id) / begun.steps.length}
          />
        )}
        <Gauge
          name="Lessons read"
          says={`${read} of ${LESSONS.length}`}
          share={read / LESSONS.length}
        />
      </div>
      <p class="card-asides">
        <a class="card-aside" href={href('why')} data-testid="why-all">
          All {LESSONS.length} lessons
        </a>
        <a class="card-aside" href={href('chords')} data-testid="to-chords">
          Chord patterns
        </a>
      </p>
    </Card>
  );
}

export function TimeCard() {
  const model = learner();
  const known = RHYTHM_SETS.filter((set) => model.known(`rhythm.${set.id}`)).length;
  const inHands = HANDS_SETS.filter((set) => model.known(`hands.${set.id}`)).length;
  return (
    <Card tone="slate" label="Play" title="Time" to="time" testId="time-card">
      <p>
        A click to play against, rhythms to tap, and your songs at the speed they are marked at.
      </p>
      <div class="gauges">
        <Gauge
          name="Rhythms"
          says={`${known} of ${RHYTHM_SETS.length}`}
          share={known / RHYTHM_SETS.length}
        />
        <Gauge
          name="Two hands"
          says={`${inHands} of ${HANDS_SETS.length}`}
          share={inHands / HANDS_SETS.length}
        />
      </div>
    </Card>
  );
}

export function VoiceCard(props: { songId: string | null }) {
  const model = learner();
  const { voice } = prefs.value;
  const known = VOICE_SKILLS.filter((skill) => model.known(skill.id)).length;
  const song = props.songId ? catalog.value.song(props.songId) : null;
  // What is written for a guitar is not there to be sung.
  const steps = song && song.instrument !== 'guitar' ? catalog.value.path(song.id)!.steps : [];
  const parts = steps.flatMap(({ sing }) => sing ?? []);
  const sung = parts.filter(isLearned).length;
  return (
    <Card edge="sage" label="Sing" title="Voice" to="voice" testId="voice-card">
      <p>
        {voice
          ? `Easy for you from ${noteName(voice.low)} to ${noteName(voice.high)}. Every tune is moved to lie there.`
          : 'Find your range, match a note, and sing a tune in a key that fits, with your pitch drawn over the notes.'}
      </p>
      <div class="gauges">
        <Gauge
          name="Exercises"
          says={`${known} of ${VOICE_SKILLS.length}`}
          share={known / VOICE_SKILLS.length}
        />
        {parts.length > 0 && (
          <Gauge
            name="Your song, sung"
            says={`${sung} of ${parts.length}`}
            share={sung / parts.length}
          />
        )}
      </div>
    </Card>
  );
}

export function ListenCard() {
  const verdicts = useDocs<TrackVerdicts>('verdict');
  const sum = summarise((verdicts ?? []).map((doc) => doc.data));
  const known = EAR_SKILLS.filter((skill) => learner().known(skill.id)).length;
  return (
    <Card edge="rust" label="Listen" title="Listening lab" to="listen" testId="listen-card">
      <p>
        {sum.judged === 0
          ? 'Judge a song after fifteen seconds and again at its end, and find its tempo and its key by ear.'
          : `${plural(sum.judged, 'song')} judged. Your first impression held for ${sum.gutMatched} of ${sum.judged}.`}
      </p>
      <div class="gauges">
        {sum.judged > 0 && (
          <Gauge
            name="Liked"
            says={`${sum.liked} of ${sum.judged}`}
            share={sum.liked / sum.judged}
          />
        )}
        <Gauge
          name="Ear games"
          says={`${known} of ${EAR_SKILLS.length}`}
          share={known / EAR_SKILLS.length}
        />
      </div>
      <p class="card-asides">
        <a class="card-aside" href={href('recommend')} data-testid="to-recommend">
          What to hear next
        </a>
        <a class="card-aside" href={href('ear')} data-testid="to-ear">
          Ear games
        </a>
        <a class="card-aside" href={href('works')} data-testid="to-works">
          How a piece works
        </a>
      </p>
    </Card>
  );
}

export function SongsCard() {
  const mine = songs.value.filter((s) => s.origin === 'mine').length;
  return (
    <Card size="small" title="Songs" to="songs" testId="songs-card" linkId="link-songs">
      <p>
        {mine > 0 ? `${mine} of your own, ` : ''}
        {songs.value.length - mine} that come with {APP_NAME}.
      </p>
      <p class="card-asides">
        <a class="card-aside" href={href('instruments')} data-testid="to-instruments">
          Instruments
        </a>
        <a class="card-aside" href={href('freestyle')} data-testid="to-freestyle-page">
          Freestyle
        </a>
      </p>
    </Card>
  );
}

export function GuitarCard() {
  const model = learner();
  const known = GUITAR_CHORDS.filter((name) => model.known(`guitar.chord.${name}`)).length;
  return (
    <Card size="small" title="Guitar" to="guitar" testId="guitar-card" linkId="link-guitar">
      <p>
        {known > 0
          ? `${known} of ${GUITAR_CHORDS.length} chords from memory.`
          : 'Tuner, chords, changes against the clock, strumming.'}
      </p>
    </Card>
  );
}

export function RoadmapCard() {
  const here = ALL_PLACES.filter((p) => isBuilt(p.path)).length;
  return (
    <Card size="small" title="Roadmap" to="roadmap" testId="roadmap-card" linkId="link-roadmap">
      <p>
        {here === ALL_PLACES.length
          ? `All ${here} parts of the app.`
          : `${here} of ${ALL_PLACES.length} parts are here.`}
      </p>
    </Card>
  );
}
