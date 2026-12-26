// Pictures of the shapes that notes and rests have in print. The learner taps
// the one that looks like the one on the paper.

import type { ComponentChildren } from 'preact';
import type { Base } from '../../engine/score/sheet';

/** The shapes on offer, from the longest to the shortest. */
export const OFFERED: readonly Base[] = [1, 2, 4, 8, 16];

const NAMES: Readonly<Record<string, string>> = {
  '0.5': 'double whole',
  '1': 'whole',
  '2': 'half',
  '4': 'quarter',
  '8': 'eighth',
  '16': 'sixteenth',
  '32': 'thirty-second',
  '64': 'sixty-fourth',
};

/** "quarter note", "half rest", "dotted eighth note". */
export function shapeName(shape: { base: Base; dots: number }, isRest = false): string {
  const dotted = shape.dots === 0 ? '' : shape.dots === 1 ? 'dotted ' : 'double-dotted ';
  return `${dotted}${NAMES[shape.base]} ${isRest ? 'rest' : 'note'}`;
}

function Picture(props: { children: ComponentChildren; wide?: boolean }) {
  return (
    <svg
      class="shape"
      viewBox={props.wide ? '0 0 34 40' : '0 0 24 40'}
      aria-hidden="true"
      focusable="false"
    >
      {props.children}
    </svg>
  );
}

/** The head of a note: hollow for the long ones, filled for the others. */
const Head = ({ base }: { base: Base }) =>
  base === 1 ? (
    <path
      fill-rule="evenodd"
      d="M12 27.2c4.2 0 7.6 2 7.6 4.5s-3.4 4.5-7.6 4.5-7.6-2-7.6-4.5 3.4-4.5 7.6-4.5Zm-1.3 1.2c-1.9.5-2.7 2-2 4 .7 1.9 2.5 3 4.5 2.5s2.8-2.1 2.1-4c-.7-2-2.7-3-4.6-2.5Z"
    />
  ) : base === 2 ? (
    <path
      fill-rule="evenodd"
      d="M8.6 29.3c3-1.7 6.3-1.5 7.3.4 1 1.8-.6 4.6-3.6 6.2-3 1.7-6.3 1.5-7.3-.4-1-1.8.6-4.6 3.6-6.2Zm.7 1.1c-2.5 1.4-3.9 3.3-3.4 4.2.5.9 2.9.5 5.3-.9 2.5-1.4 3.9-3.3 3.4-4.2-.5-.9-2.9-.5-5.3.9Z"
    />
  ) : (
    <path d="M8.6 29.3c3-1.7 6.3-1.5 7.3.4 1 1.8-.6 4.6-3.6 6.2-3 1.7-6.3 1.5-7.3-.4-1-1.8.6-4.6 3.6-6.2Z" />
  );

const Stem = () => <path d="M14.9 5.5h1.4v25h-1.4z" />;

const Flag = ({ y }: { y: number }) => (
  <path
    transform={`translate(0 ${y})`}
    d="M16.2 5.5c.4 3.2 2 4.8 3.7 6.9 1.7 2.2 2.3 5.3.7 9.3.4-3.8-.9-6.2-4.4-7.7Z"
  />
);

const RESTS: Partial<Record<Base, ComponentChildren>> = {
  1: (
    <>
      <path d="M2 16.2h20v1.2H2z" />
      <path d="M6.5 17.2h11v5h-11z" />
    </>
  ),
  2: (
    <>
      <path d="M2 23.2h20v1.2H2z" />
      <path d="M6.5 18.4h11v5h-11z" />
    </>
  ),
  4: (
    <path d="M9.4 6.8c2.6 2.7 4.7 5.2 7 8.2-3.2 3-3.6 5.5.6 11.1-4-1.5-6.3.5-3.2 5.7-4.8-3.5-5.5-8.6-.7-8.3-1.7-2.3-3.2-3.9-5-5.9 3.6-3.2 3.9-5.7 1-10.2Z" />
  ),
  8: (
    <>
      <circle cx="8.7" cy="14" r="2.7" />
      <path d="M8.4 16.6c3.8.5 6.6-1 8.3-4l1.2.4-4.7 16.4h-1.7l3.6-12.6c-1.9 1.5-4.1 1.9-6.7 1.2Z" />
    </>
  ),
  16: (
    <>
      <circle cx="9.9" cy="11" r="2.6" />
      <circle cx="7.9" cy="18.4" r="2.6" />
      <path d="M9.6 13.5c3.8.5 6.6-1 8.3-4l1.2.4-6.7 24h-1.7l3.7-13.2c-1.9 1.4-4 1.8-6.7 1.1l.2-.9c3.2.3 5.6-.9 7.3-3.6l1-3.7c-1.9 1.4-4.1 1.8-6.7 1.1Z" />
    </>
  ),
};

/** The picture of a note of this shape, or of the rest that is as long. */
export function ShapePicture({ base, isRest = false }: { base: Base; isRest?: boolean }) {
  if (isRest) return <Picture>{RESTS[base] ?? RESTS[4]}</Picture>;
  return (
    <Picture>
      <Head base={base} />
      {base > 1 && <Stem />}
      {base >= 8 && <Flag y={0} />}
      {base >= 16 && <Flag y={6} />}
    </Picture>
  );
}

/** A note with its dot, the dot standing out. */
export function DotPicture() {
  return (
    <Picture>
      <g opacity="0.45" transform="translate(-2.5 0)">
        <Head base={4} />
        <Stem />
      </g>
      <circle cx="19.6" cy="31" r="3" />
    </Picture>
  );
}

/** Three notes under one bracket. */
export function TripletPicture() {
  return (
    <Picture wide>
      <path d="M4 12V7.5h8.5M21.5 7.5H30V12" fill="none" stroke="currentColor" stroke-width="1.5" />
      <text x="17" y="12" text-anchor="middle" font-size="12" font-weight="700" font-style="italic">
        3
      </text>
      {[1, 11.5, 22].map((x) => (
        <g transform={`translate(${x} 13) scale(0.66)`}>
          <Head base={4} />
          <path d="M14.9 9h1.7v21h-1.7z" />
        </g>
      ))}
    </Picture>
  );
}

/** The curve that joins two notes into one longer sound. */
export function TiePicture() {
  return (
    <Picture wide>
      <g transform="translate(-1 -6)">
        <Head base={4} />
        <path d="M14.9 9h1.4v21h-1.4z" />
      </g>
      <g transform="translate(14.5 -6)">
        <Head base={4} />
        <path d="M14.9 9h1.4v21h-1.4z" />
      </g>
      <path d="M9 33.5c4.5 5 12.5 5 17 0-4.5 3.3-12.5 3.3-17 0Z" />
    </Picture>
  );
}

/** The wedge that stands under notes that grow, or that fade. */
export function WedgePicture({ grows = false }: { grows?: boolean }) {
  return (
    <Picture wide>
      <g transform={grows ? undefined : 'translate(36 0) scale(-1 1)'}>
        <path d="M4 18.3 32 11.6v1.6L10 18.8l22 5.6V26L4 19.3z" />
      </g>
    </Picture>
  );
}

/** Three heads on one stem: keys that sound together. */
export function ChordPicture() {
  return (
    <Picture>
      {[0, -7.6, -15.2].map((y) => (
        <g transform={`translate(0 ${y})`}>
          <Head base={4} />
        </g>
      ))}
      <path d="M14.9 1.5h1.4v29h-1.4z" />
    </Picture>
  );
}
