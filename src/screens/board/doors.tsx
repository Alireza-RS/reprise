// The parts of the app on the home page. Each is a card with its doors in it:
// one line for each place, with its name, what is done there, and how far one
// has come with it.

import type { ComponentChildren } from 'preact';
import { SECTIONS, type Door } from '../../content/places';
import { DoorLine } from '../../ui/DoorLine';

export interface Now {
  /** How things stand there, in two or three words: "3 of 8". */
  says: string;
  /** The same as a length, where it has one. */
  share?: number;
}

/** One part of the app. Its lines are what is pressed, not the card. */
export function DoorCard(props: {
  id: string;
  /** What stands over it, where that is more than its name. */
  title?: string;
  /** How things stand behind its doors. */
  now?: Readonly<Partial<Record<Door, Now | null>>>;
  children?: ComponentChildren;
}) {
  const { id, name, tone, places } = SECTIONS.find((section) => section.id === props.id)!;
  return (
    <section
      class={`board-card doors-card is-${id} tone-${tone}`}
      data-testid={`part-${id}`}
      aria-labelledby={`part-${id}`}
    >
      <h2 id={`part-${id}`}>{props.title ?? name}</h2>
      {props.children}
      <ul class="doors">
        {places.map(({ path, ...place }) => {
          const now = props.now?.[path as Door];
          return (
            <DoorLine
              {...place}
              to={path}
              now={now?.says}
              share={now?.share}
              testId={`door-${path}`}
            />
          );
        })}
      </ul>
    </section>
  );
}
