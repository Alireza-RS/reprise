// All of a song in one picture: its sections one after the other, the tune in
// each of them as a line that goes up and down, and as dark as it is learned.

import { useComputed, type ReadonlySignal } from '@preact/signals';
import { useMemo } from 'preact/hooks';
import { listed, plural } from '../../app/format';
import { href } from '../../app/router';
import { learnFirst, learner } from '../../app/state';
import { chunkLabel } from '../../engine/score/chunks';
import type { SongPath } from '../../engine/skills/catalog';
import { barsKnown, stepsOf, type Place, type Section } from '../../engine/songs/glance';
import type { Song } from '../../engine/songs/library';
import { goingOn } from '../skills/Quest';
import { EvenPieces } from './EvenPieces';

/** The measures of a picture: how high it is, and how thick a note that is learned, and one that is not. */
const TALL = 30;
const THICK = 3;
const THIN = 1.2;
/** So many semitones at least are between the top and the bottom, or a tune on three notes would leap about. */
const LEAST_RANGE = 12;

/** The colours of the letters, in their order. Those after them have none: the letter says it. */
const TONES = ['rust', 'sage', 'slate', 'gilt'];
const toneOf = (letter: string | null) => {
  const tone = letter?.length === 1 ? TONES[letter.charCodeAt(0) - 65] : undefined;
  return tone ? ` tone-${tone}` : '';
};

/** "A", or "A′" where it is almost the same as the first of its name. */
export const nameOf = ({ letter, isVaried }: Pick<Section, 'letter' | 'isVaried'>) =>
  letter === null ? 'no tune' : `${letter}${isVaried ? '′' : ''}`;

/** "9–16". A pickup is not a bar that is counted. */
const range = ({ fromBar, toBar }: Section) =>
  fromBar === toBar ? `${fromBar}` : `${Math.max(1, fromBar)}–${toBar}`;

function Tune(props: {
  section: Section;
  low: number;
  high: number;
  known: ReadonlySet<number>;
  /** What sounds now, and which of the sections this is. */
  at: ReadonlySignal<Place | null>;
  index: number;
}) {
  const { section, low, high, known, at: place, index } = props;
  const at = useComputed(() => (place.value?.section === index ? place.value.x : null)).value;
  const [open, learned] = useMemo(() => {
    const draw = (isKnown: boolean) => {
      const thick = isKnown ? THICK : THIN;
      return section.lines
        .filter(({ bar }) => known.has(bar) === isKnown)
        .map(({ x, long, midi }) => {
          const y = ((high - midi) / (high - low)) * (TALL - THICK) + (THICK - thick) / 2;
          // A little shorter than it lasts, so that two on the same height are two.
          const wide = Math.max(0.02, long - 0.025);
          return `M${x.toFixed(3)} ${y.toFixed(2)}h${wide.toFixed(3)}v${thick}h${(-wide).toFixed(3)}z`;
        })
        .join('');
    };
    return [draw(false), draw(true)];
  }, [section, low, high, known]);
  return (
    <svg
      viewBox={`0 0 ${section.long.toFixed(3)} ${TALL}`}
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <path class="its-open" d={open} />
      <path class="its-learned" d={learned} />
      {at !== null && <path class="its-now" d={`M${at.toFixed(3)} 0V${TALL}`} />}
    </svg>
  );
}

/** The picture. Each section is a button that chooses it. */
export function AtAGlance(props: {
  song: Song;
  path: SongPath;
  sections: readonly Section[];
  picked: number | null;
  /** What sounds now. */
  at: ReadonlySignal<Place | null>;
  onPick: (section: number | null) => void;
  /** Plays the song from a bar on. */
  onHear: (bar: number) => void;
  /** Stops it, or null while nothing plays. */
  onStop: (() => void) | null;
}) {
  const { song, path, sections, picked, at, onPick } = props;
  const model = learner();
  const known = barsKnown(model, path, song.plan);
  const heights = song.score.melody.map(({ midi }) => midi);
  const [least, most] = [Math.min(...heights), Math.max(...heights)];
  const spare = Math.max(0, LEAST_RANGE - (most - least)) / 2;
  /** Where the learner is on the way through it. */
  const next = goingOn(path, model)?.step.chunk.id;
  const here = next
    ? sections.findIndex((s) => stepsOf(path, song.plan, s).some((step) => step.chunk.id === next))
    : -1;
  return (
    <section class="card at-a-glance" data-testid="at-a-glance">
      <h2>All of it at a glance</h2>
      <div
        class={`song-tiles${sections.length > 24 ? ' many' : ''}`}
        role="group"
        aria-label="The sections of the song"
      >
        {sections.map((section, i) => {
          const its = stepsOf(path, song.plan, section);
          const count = its.filter(({ notes }) => model.known(notes)).length;
          const isLearned = its.length > 0 && count === its.length;
          const bars = chunkLabel(section);
          return (
            <button
              type="button"
              class={`song-tile${toneOf(section.letter)}${i === picked ? ' on' : ''}`}
              style={{ '--long': `${section.long}` }}
              aria-pressed={i === picked}
              aria-label={`${nameOf(section)}, ${bars}${
                its.length > 0 ? `, ${count} of ${plural(its.length, 'part')} learned` : ''
              }${i === here ? ', you are here' : ''}`}
              onClick={() => onPick(i === picked ? null : i)}
              data-testid={`section-${section.fromBar}`}
              data-learned={count}
              data-parts={its.length}
              data-here={i === here ? 'yes' : 'no'}
            >
              <span class="song-tile-name">
                <b>{section.letter === null ? '·' : nameOf(section)}</b>
                <span>{range(section)}</span>
                {(isLearned || i === here) && <i>{isLearned ? '✓' : '▸'}</i>}
              </span>
              <Tune
                section={section}
                low={least - spare}
                high={most + spare}
                known={known}
                at={at}
                index={i}
              />
            </button>
          );
        })}
      </div>
      <p class="small muted">
        {picked === null
          ? 'Each box is a section, and the line in it is the tune. The same letter is the same music, and ′ beside it says that some notes are different. What you can play is drawn thick. Choose a box to hear it, to see its notes and to learn it.'
          : ''}
      </p>
      {picked !== null && <Picked {...props} section={sections[picked]!} place={picked} />}
      <EvenPieces song={song} />
    </section>
  );
}

/** "It comes back in bars 17 to 24 and 49 to 56, note for note." */
export function whereElse(sections: readonly Section[], place: number): string {
  const { letter, isVaried, sameAs, lines } = sections[place]!;
  if (letter === null) return 'The tune rests here.';
  if (lines.length === 0) return '';
  const first = sameAs ?? place;
  const again = sections.filter((s, i) => i !== place && (s.sameAs ?? i) === first);
  const says: string[] = [];
  if (again.length > 0)
    says.push(
      `The same notes are in ${listed(again.map((s) => chunkLabel(s)))}. What you learn here you can play there as well.`,
    );
  const like = sections.find((s) => s.letter === letter && !s.isVaried);
  if (isVaried && like) says.push(`It is almost the same as ${chunkLabel(like)}.`);
  return says.join(' ');
}

/** What can be done with the section that is chosen. */
function Picked(props: {
  song: Song;
  path: SongPath;
  sections: readonly Section[];
  section: Section;
  place: number;
  onHear: (bar: number) => void;
  onStop: (() => void) | null;
}) {
  const { song, path, sections, section, place } = props;
  const model = learner();
  const steps = stepsOf(path, song.plan, section);
  const next = goingOn({ ...path, steps }, model);
  const again = next ? null : steps.findLast(({ chunk }) => !chunk.isSeam);
  // (Where the tune begins with rests, the first box has nothing to learn in it.)
  const usual = sections.findIndex((s) => s.letter !== null);
  const first = song.first ?? sections[usual]!.fromBar;
  const isFirst = section.fromBar <= first && first <= section.toBar;
  const canBeFirst = song.origin === 'mine' && song.plan.tops.length > 1 && steps.length > 0;
  return (
    <div class="song-picked" data-testid="picked-section">
      <p>
        <strong>
          {nameOf(section)}, {chunkLabel(section)}.
        </strong>{' '}
        {whereElse(sections, place)}
      </p>
      <div class="row">
        <button
          type="button"
          onClick={props.onStop ?? (() => props.onHear(section.fromBar))}
          data-testid="hear-section"
        >
          {props.onStop ? 'Stop' : 'Hear it from here'}
        </button>
        {next && (
          <a
            class="button primary"
            href={href(`practise/${next.skill}`)}
            data-testid="learn-section"
          >
            {model.introduced(next.skill) ? 'Go on with' : 'Learn'} {chunkLabel(next.step.chunk)}
            {next.isInTime ? ', in time' : ''}
          </a>
        )}
        {again && (
          <a class="button" href={href(`practise/${again.time}`)} data-testid="again-section">
            Play {chunkLabel(again.chunk)} again
          </a>
        )}
        {canBeFirst &&
          (isFirst ? (
            <span class="pill good" data-testid="is-first">
              your sessions begin with this one
            </span>
          ) : (
            <button
              type="button"
              class="quiet"
              onClick={() => void learnFirst(song.id, place === usual ? null : section.fromBar)}
              data-testid="learn-first"
            >
              Learn this one first
            </button>
          ))}
      </div>
    </div>
  );
}
