// The picture that goes with a gap: where the note stands, or where its key lies.

import type { Picture } from '../content/gaps';
import {
  noteName,
  staffPlace,
  staffStep,
  type Clef,
  type SpelledNote,
} from '../engine/music/notes';
import { pitchToAbc } from '../engine/score/abc';
import { Keyboard } from './Keyboard';
import { Notation } from './Notation';

const letterOf = (note: SpelledNote) => noteName(note, { octave: false });

/** One place on the staff, with the name it has there. */
function Staff(props: { clef: Clef; note: SpelledNote; isAsked: boolean }) {
  const { clef, note, isAsked } = props;
  return (
    <figure class={`gap-staff${isAsked ? ' asked' : ''}`} data-testid={`gap-staff-${clef}`}>
      <Notation
        single
        abc={`X:1\nL:1/4\nM:none\nK:C clef=${clef}\n${pitchToAbc(note)}4\n`}
        label={`A note ${staffPlace(staffStep(note, clef))} of the ${clef} staff`}
      />
      <figcaption>
        <strong>{letterOf(note)}</strong> in the {clef} clef
        {isAsked ? ', the one you were shown' : ''}
      </figcaption>
    </figure>
  );
}

/** The way from a place that is easy to know to the note, with its letters underneath. */
function WayThere(props: { clef: Clef; way: readonly SpelledNote[] }) {
  const { clef, way } = props;
  const head = `X:1\nL:1/4\nM:none\nK:C clef=${clef}\n`;
  const notes = way.map(pitchToAbc);
  const last = head.length + notes.slice(0, -1).reduce((sum, text) => sum + text.length + 1, 0);
  return (
    <div class="gap-way">
      <Notation
        abc={`${head}${notes.join(' ')}\nw: ${way.map(letterOf).join(' ')}\n`}
        current={[last]}
        scale={1.5}
        label={`From ${letterOf(way[0]!)} to ${letterOf(way.at(-1)!)}: ${way.map(letterOf).join(', ')}`}
      />
    </div>
  );
}

/** Whole octaves around the keys that matter, so that the groups of black keys can be seen. */
function Keys(props: { right: readonly number[]; wrong: number | null }) {
  const { right } = props;
  const far = props.wrong !== null && Math.abs(props.wrong - right[0]!) > 24;
  const wrong = far ? null : props.wrong;
  const all = [...right, ...(wrong === null ? [] : [wrong])];
  return (
    <Keyboard
      low={Math.floor(Math.min(...all) / 12) * 12}
      high={Math.floor(Math.max(...all) / 12) * 12 + 11}
      marked={right}
      missed={wrong}
      labels
      forShow
      computerKeys={false}
    />
  );
}

export function GapPicture({ picture }: { picture: Picture }) {
  return (
    <div class="gap-picture" data-testid="gap-picture" data-kind={picture.kind}>
      {picture.kind === 'clefs' && (
        <>
          <Staff clef="treble" note={picture.treble} isAsked={picture.asked === 'treble'} />
          <Staff clef="bass" note={picture.bass} isAsked={picture.asked === 'bass'} />
        </>
      )}
      {picture.kind === 'staff' && <WayThere clef={picture.clef} way={picture.way} />}
      {picture.kind === 'keys' && <Keys right={picture.right} wrong={picture.wrong} />}
    </div>
  );
}
