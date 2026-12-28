// A line of notes, and under it what becomes of them when they are played. Each
// note is a block that begins right under it and is as wide as it is heard. Its
// dark edge is its beginning, and what grows out of the note before it has none.
// Where all notes are equally high, a block is as tall as its note is hard. Else
// it stands as high as the note.

import { useState } from 'preact/hooks';
import { noteName } from '../../engine/music/notes';
import { settingOf } from '../../engine/score/room';
import { TICKS_PER_WHOLE } from '../../engine/score/ticks';
import { FIGURE_WIDTH, Figure } from '../../ui/demos/kit';
import { PADDING } from '../../ui/drawing';
import { timesOn } from '../../ui/grid';
import { Notation } from '../../ui/Notation';
import type { Block, Played } from './line';

/** How tall an ordinary block is: alone in its row, and among others that are higher or lower. */
const TALL = 32;
const FLAT = 8;
/** From key to key, and how much of it there has to be for a name at the side, in the units of the picture. */
const STEP = { few: 11, many: 5.5 } as const;
const NAME = 11;
const EDGE = 2.6;
/** The way from the notes down to a picture that has another measure of time than they have. */
const LEADS = 16;

/** So many beats of the picture are as wide as all of it, where time does not go by as it is written. */
interface OwnTime {
  beats: number;
}

export function LineOfNotes(props: {
  abc: string;
  line: Played;
  /** Which of the blocks sounds. */
  now: number;
  /** What the notes are, and what the blocks show. */
  label: string;
  says: string;
  /** The blocks have a measure of their own: the line is held somewhere. */
  own?: OwnTime;
}) {
  const { abc, line, now } = props;
  const { blocks, beats, notes, need, lengths } = line;
  const [long, setLong] = useState(0);
  const of = blocks[now]?.of;
  /** Where a note of the page stands in the picture, by its time there in seconds. */
  const setting = settingOf(need, long || 300);
  const on = timesOn(
    setting,
    PADDING,
    lengths.map((ticks) => ticks / TICKS_PER_WHOLE),
  );
  const onPage = (seconds: number) =>
    (on(seconds / line.whole) * FIGURE_WIDTH) / (setting.room + 2 * PADDING);
  const first = onPage(0);
  const own = props.own;
  const beat = beats[1]?.at ?? 1;
  const x = own
    ? (seconds: number) => first + (seconds / (own.beats * beat)) * (FIGURE_WIDTH - 4 - first)
    : onPage;

  const keys = blocks.map(({ midi }) => midi);
  const [low, high] = [Math.min(...keys), Math.max(...keys)];
  const isRow = low === high;
  const step = high - low <= 5 ? STEP.few : STEP.many;
  const most = Math.max(...blocks.map(({ hard }) => hard));
  const top = own ? LEADS : 0;
  // (There is room for the hardest that a sign asks for, so that nothing moves when it comes.)
  const floor = top + (isRow ? 4 + TALL * Math.max(1.55, most) : 14 + (high - low) * step);
  const middle = (midi: number) => top + 8 + (high - midi) * step;
  const topOf = ({ midi, hard }: Block) =>
    isRow ? floor - TALL * hard : middle(midi) - (FLAT * hard) / 2;
  const named = [...new Set(keys)]
    .sort((a, b) => b - a)
    .filter((midi, i, all) => i === 0 || (all[i - 1]! - midi) * step >= NAME);
  const under = floor + (isRow ? 0 : 4);
  return (
    <div class="sign-line">
      <Notation
        abc={abc}
        label={props.label}
        current={of === undefined ? [] : [notes[of]!.char]}
        need={need}
        onLong={setLong}
      />
      <Figure height={under + 22} label={props.says}>
        {beats.map(({ at, name }) => (
          <>
            <line class="f-line" x1={x(at)} y1={top} x2={x(at)} y2={under + 5} />
            <text class="f-text" x={x(at)} y={under + 18} text-anchor="middle">
              {name}
            </text>
          </>
        ))}
        {own &&
          notes.map((note, i) => (
            <line
              class="f-line"
              x1={onPage(note.written)}
              y1="0"
              x2={x(blocks.find((block) => block.of === i)!.at)}
              y2={top}
            />
          ))}
        <line class="f-line" x1={x(0)} y1={under} x2={FIGURE_WIDTH - 4} y2={under} />
        {!isRow &&
          named.map((midi) => (
            <text class="f-text" x={first - 8} y={middle(midi) + 4} text-anchor="end">
              {noteName(midi, { octave: false })}
            </text>
          ))}
        {blocks.map((block, i) => {
          const tall = (isRow ? TALL : FLAT) * block.hard;
          return (
            <>
              <rect
                class={`f-block${now === i ? ' now' : ''}`}
                x={x(block.at)}
                y={topOf(block)}
                width={Math.max(1.5, x(block.at + block.dur) - x(block.at))}
                height={tall}
              />
              {!block.isJoined && (
                <rect
                  class="f-edge"
                  x={x(block.at)}
                  y={topOf(block) - 2}
                  width={EDGE}
                  height={tall + 2}
                />
              )}
            </>
          );
        })}
      </Figure>
    </div>
  );
}
