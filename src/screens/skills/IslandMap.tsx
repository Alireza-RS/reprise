// One island of the map, drawn. Every field is a link to what is known of it.

import { useRef, useState } from 'preact/hooks';
import { href } from '../../app/router';
import { besideField, type Direction, type Field, type Island, type Spot } from '../../engine/map';
import { rem } from '../../ui/rem';
import { fieldSays, islandSays, toneOf } from './words';

/** A map is drawn in the pixels of a page whose letters have the usual size, and grows along with them. */
const REM = 17;
/** Half the height of a field, and half its width. */
const R = 30;
const HALF = (R * Math.sqrt(3)) / 2;
/** How much higher or lower the next row lies. */
const ROW = R * 1.5;
/** Fields are drawn a little smaller than their place, so that there is some air between them. */
const SIZE = 0.93;
/** Room around the outermost fields for the coast. */
const SHORE = 9;
/** Room above the top of a mountain for its flag. */
const FLAG = 27;

const n = (v: number) => v.toFixed(1);
const outline = (r = R * SIZE) => {
  const w = (r * Math.sqrt(3)) / 2;
  return `M0 ${n(-r)}L${n(w)} ${n(-r / 2)}V${n(r / 2)}L0 ${n(r)}L${n(-w)} ${n(r / 2)}V${n(-r / 2)}Z`;
};

/** How wide a field is at a height from its middle, from that middle to its side. */
const reach = (y: number, r: number) =>
  Math.abs(y) <= r / 2 ? (r * Math.sqrt(3)) / 2 : (r - Math.abs(y)) * Math.sqrt(3);

/** The lower part of a field, as high as it is filled, and the line where that ends. */
export function filled(share: number, r = R * SIZE): { body: string; level: string } {
  if (share <= 0) return { body: '', level: '' };
  if (share >= 1) return { body: outline(r), level: '' };
  const w = reach(0, r);
  const y = r - share * 2 * r;
  const at = reach(y, r);
  // Down its right side from there, and up the left one.
  const right = [`${n(at)} ${n(y)}`];
  if (y < -r / 2) right.push(`${n(w)} ${n(-r / 2)}`);
  if (y < r / 2) right.push(`${n(w)} ${n(r / 2)}`);
  const left = [...right].reverse().map((point) => `-${point}`);
  return {
    body: `M${right.join('L')}L0 ${n(r)}L${left.join('L')}Z`,
    level: `M${n(-at)} ${n(y)}H${n(at)}`,
  };
}

const ARROWS: Partial<Record<string, Direction>> = {
  ArrowLeft: 'left',
  ArrowRight: 'right',
  ArrowUp: 'up',
  ArrowDown: 'down',
};

const sizeOf = ({ length }: string) =>
  length <= 4 ? 15 : length <= 6 ? 12.5 : length <= 7 ? 10.5 : 9.4;

function Mark(props: { kind: 'gap' | 'due' }) {
  return (
    <g
      class={`field-mark ${props.kind}`}
      transform={`translate(${n(HALF * 0.62)} ${n(-R * 0.62)})`}
    >
      <circle r="8" />
      {props.kind === 'gap' ? (
        <path d="M0 -4.4V1M0 3.7V4" />
      ) : (
        <path d="M3.6 -1.4A3.9 3.9 0 1 0 3.6 1.9M3.9 -4.2V-1.2H0.9" />
      )}
    </g>
  );
}

/** A flag at the top of a mountain, once the whole song has been played there. */
function Flag(props: { isUp: boolean }) {
  return (
    <g class={`field-flag${props.isUp ? ' up' : ''}`} aria-hidden="true">
      <path class="pole" d={`M0 ${n(-R * SIZE)}V${n(-R - FLAG + 4)}`} />
      <path class="cloth" d={`M0 ${n(-R - FLAG + 4)}l17 5.5l-17 5.5Z`} />
    </g>
  );
}

export function IslandMap(props: {
  island: Island;
  /** The field whose sheet is open. */
  chosen?: string | undefined;
  /** Only a picture: nothing in it can be pressed. */
  isPicture?: boolean;
  /** So small a picture that no name could be read in it. */
  isSmall?: boolean;
  /** How wide it is drawn, in rem. Without it, as wide as it takes for its names to be read. */
  width?: number;
  /** Fields that something has just happened to. */
  touched?: ReadonlySet<string>;
}) {
  const { island, isSmall = false, isPicture = isSmall, touched } = props;
  const { fields, blanks, isPath, isWon } = island;
  const box = useRef<SVGSVGElement>(null);
  // One stop for the Tab key on each island. The arrow keys go from field to field.
  const [stop, setStop] = useState(
    () => (fields.find((f) => f.isNext) ?? fields.find((f) => f.mark) ?? fields[0])!.id,
  );
  const at = ({ x, y }: Spot) => [(x + 1) * HALF, y * ROW + R] as const;
  const all: Spot[] = [...fields, ...blanks];
  const width = Math.max(...all.map((s) => at(s)[0])) + HALF;
  const height = Math.max(...all.map((s) => at(s)[1])) + R;
  const above = isPath ? FLAG : 0;
  const place = (s: Spot) => `translate(${at(s).map(n).join(' ')})`;

  const onKeyDown = (event: KeyboardEvent, field: Field) => {
    const to = ARROWS[event.key];
    const next = to && besideField(fields, field, to);
    if (!next) return;
    event.preventDefault();
    setStop(next.id);
    box.current?.querySelector<SVGElement>(`[data-field="${next.id}"]`)?.focus();
  };

  const drawn = (field: Field, i: number) => {
    const { body, level } = filled(field.share);
    return (
      <>
        <path class="field-ground" d={outline()} />
        <path class="field-fill" d={body} />
        {field.state !== 'known' && <path class="field-level" d={level} />}
        <path class="field-edge" d={outline()} />
        {!isSmall && (
          <text style={{ fontSize: `${sizeOf(field.short)}px` }} dy="0.35em">
            {field.short}
          </text>
        )}
        {!isSmall && field.mark && <Mark kind={field.mark} />}
        {isPath && i === fields.length - 1 && <Flag isUp={isWon} />}
      </>
    );
  };

  return (
    <svg
      ref={box}
      class={`island tone-${toneOf(island.area)}${isSmall ? ' small' : ''}`}
      viewBox={`${-SHORE} ${n(-SHORE - above)} ${n(width + 2 * SHORE)} ${n(height + above + 2 * SHORE)}`}
      style={isSmall ? {} : { width: rem(props.width ?? (width + 2 * SHORE) / REM) }}
      {...(isPicture
        ? { 'aria-hidden': true }
        : { role: 'group', 'aria-label': `${island.title}: ${islandSays(island)}` })}
      data-testid={`island-${island.id}`}
    >
      {/* The land under the fields: the same shapes, drawn with a line so broad that they run into one another. */}
      <g class="coast" aria-hidden="true">
        {all.map((s) => (
          <path d={outline(R)} transform={place(s)} />
        ))}
      </g>
      <g class="land" aria-hidden="true">
        {all.map((s) => (
          <path d={outline(R)} transform={place(s)} />
        ))}
      </g>
      <g class="blanks" aria-hidden="true">
        {blanks.map((s) => (
          <path d={outline()} transform={place(s)} />
        ))}
      </g>
      {fields.map((field, i) => {
        const about = {
          class: [
            `field ${field.state}`,
            field.isNext && 'next',
            field.id === props.chosen && 'chosen',
            touched?.has(field.id) && 'touched',
          ]
            .filter(Boolean)
            .join(' '),
          transform: place(field),
        };
        return isPicture ? (
          <g {...about}>{drawn(field, i)}</g>
        ) : (
          <a
            {...about}
            href={href(`skills/${field.id}`)}
            tabIndex={field.id === stop ? 0 : -1}
            aria-label={`${field.title}: ${fieldSays(field)}`}
            onFocus={() => setStop(field.id)}
            onKeyDown={(event) => onKeyDown(event, field)}
            data-field={field.id}
            data-state={field.state}
            data-mark={field.mark ?? ''}
            data-share={field.share.toFixed(2)}
          >
            {drawn(field, i)}
          </a>
        );
      })}
      {isPath && (
        <g class="path-dots" aria-hidden="true">
          {fields.slice(1).map((field, i) => {
            const [a, b] = [at(fields[i]!), at(field)];
            return <circle cx={n((a[0] + b[0]) / 2)} cy={n((a[1] + b[1]) / 2)} r="2.6" />;
          })}
        </g>
      )}
    </svg>
  );
}
