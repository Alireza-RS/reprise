import { useState } from 'preact/hooks';
import { goBackTo, href, trail } from '../../app/router';
import { learner } from '../../app/state';
import { fieldOf, type Field, type Island } from '../../engine/map';
import { PageTop } from '../../ui/PageTop';
import { nameOfPage } from '../registry';
import { FieldSheet } from './FieldSheet';
import { IslandMap } from './IslandMap';
import { mapNow } from './now';
import { fieldSays, islandSays, TONE } from './words';

/** What the shapes on the map mean, drawn with the shapes themselves. */
const LEGEND: { field: Partial<Field>; says: string }[] = [
  { field: { state: 'ahead' }, says: 'not met yet' },
  { field: { state: 'met', share: 0.55 }, says: 'on the way, as full as the app is sure' },
  { field: { state: 'known', share: 0.95 }, says: 'known' },
  { field: { state: 'known', share: 0.95, mark: 'due' }, says: 'due again' },
  { field: { state: 'met', share: 0.35, mark: 'gap' }, says: 'found to be missing' },
];

function Legend() {
  return (
    <ul class="map-legend" aria-label="What the fields mean">
      {LEGEND.map(({ field, says }, i) => (
        <li>
          <IslandMap
            isPicture
            width={1.7}
            island={{
              id: `legend-${i}`,
              area: 'reading',
              title: says,
              isPath: false,
              isWon: false,
              blanks: [],
              fields: [
                {
                  id: `legend-${i}`,
                  skills: [],
                  short: '',
                  title: says,
                  share: 0,
                  state: 'ahead',
                  mark: null,
                  isNext: false,
                  x: 0,
                  y: 0,
                  ...field,
                },
              ],
            }}
          />
          {says}
        </li>
      ))}
    </ul>
  );
}

/** The same in words, for whoever would rather read than look. */
function InWords(props: { island: Island }) {
  const { island } = props;
  return (
    <ul class="field-links" data-testid={`list-${island.id}`}>
      {island.fields.map((field) => (
        <li>
          <a href={href(`skills/${field.id}`)} data-state={field.state}>
            {field.title}
          </a>
          <span class="small muted">: {fieldSays(field)}</span>
        </li>
      ))}
    </ul>
  );
}

/** What the learner knows, as a map that fills in. `at` names the field that is open over it, if one is. */
export function SkillsScreen({ at }: { at?: string | undefined }) {
  const [isList, setList] = useState(false);
  const map = mapNow([...trail.value, at ?? '']);
  const open = at ? fieldOf(map, at) : null;
  // Closing a field leads to where the first one was opened, past all that were gone through from there.
  const above = trail.value.findLast((page) => !page.startsWith('skills/')) ?? 'skills';
  const isEmpty = learner().skills.size === 0;
  return (
    <>
      <main class="page wide" data-testid="skills" inert={open !== null}>
        <PageTop title="What I know" label="The map" tone="sage" />
        <p>
          Every field is one thing to learn. It fills as the app gets surer that you have it, and
          sinks again when it goes wrong. What a thing rests on lies beneath it; the notes lie as
          they do on the keys; and the parts of a song lie along the path up its mountain.
          {isEmpty && ' Your first session fills the first of them.'}
        </p>
        {at && !open && (
          <p class="note-box" data-testid="no-such-field">
            There is nothing of that name on the map.
          </p>
        )}
        <div class="map-tools">
          <Legend />
          <button
            type="button"
            class="quiet"
            onClick={() => setList(!isList)}
            data-testid="map-words"
          >
            {isList ? 'Show it as a map' : 'Show it in words'}
          </button>
        </div>
        <div class={isList ? 'map-lists' : 'map-sea'}>
          {map.map((island) => (
            <section
              class={`map-island tone-${TONE[island.area]}`}
              data-testid={`area-${island.id}`}
              data-says={islandSays(island)}
            >
              <h2>{island.title}</h2>
              <p class="small muted">{islandSays(island)}</p>
              {isList ? (
                <InWords island={island} />
              ) : (
                <IslandMap key={island.id} island={island} chosen={open?.field.id} />
              )}
            </section>
          ))}
        </div>
      </main>
      {open && (
        <FieldSheet
          key={open.field.id}
          map={map}
          island={open.island}
          field={open.field}
          onClose={() => goBackTo(above)}
          closing={above === 'skills' ? 'Close' : `Back to ${nameOfPage(above)}`}
        />
      )}
    </>
  );
}
