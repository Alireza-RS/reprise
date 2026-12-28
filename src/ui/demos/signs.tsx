// Demonstrations about the signs around the notes. Each of them shows a short
// line of music, and under it what becomes of the line when it is played. That
// picture is not drawn by hand: it is made of the strokes that the player of the
// songs works out for the line, and the same strokes are heard.

import { useMemo, useState } from 'preact/hooks';
import { noteName } from '../../engine/music/notes';
import { readPlaced } from '../../engine/score/abc';
import { namedIn, type Named, type Reason } from '../../engine/score/accidental';
import type { Instrument } from '../../engine/score/players';
import { needOf, type Need } from '../../engine/score/room';
import { LineOfNotes } from '../../features/signs/Blocks';
import { lineOf, useLine, type Played } from '../../features/signs/line';
import { Walk } from '../../features/signs/Walk';
import { WAY_SIGNS } from '../../content/signs';
import { Notation } from '../Notation';
import { Choice, Play, Readout, Slider, useStage } from './kit';

/** A line of quarter notes, or whatever else its notes say, as the drawing library reads it. */
export const rowOf = (notes: string, meter = '4/4', key = 'C'): string =>
  `X:1\nM:${meter}\nL:1/4\nK:${key}\n${notes} |]\n`;

/** How much of its time a note is heard, in percent. */
export const shareOf = ({ blocks, notes }: Played, of = 0): number =>
  Math.round((100 * blocks.find((block) => block.of === of)!.dur) / notes[of]!.dur);

// ---- at a note ------------------------------------------------------------------------

/** What can stand at a head to say how long the note is held. */
export const HOLDS = [
  { value: '', label: 'No sign', says: 'A finger lets go a moment before the next note.' },
  { value: '.', label: 'A dot', says: 'The other half of the time is silence.' },
  { value: '!tenuto!', label: 'A line', says: 'No gap is left at all.' },
  { value: '!tenuto!.', label: 'Both', says: 'Apart, but only just.' },
] as const;
type Hold = (typeof HOLDS)[number]['value'];

export function LetGo() {
  const [sign, setSign] = useState<Hold>('');
  const stage = useStage();
  const { play, stop } = useLine(stage);
  const abc = rowOf(`${sign}A `.repeat(4).trim());
  const line = useMemo(() => lineOf(abc), [abc]);
  const { label, says } = HOLDS.find(({ value }) => value === sign)!;
  return (
    <>
      <Choice
        label="What stands at the heads"
        options={HOLDS}
        value={sign}
        onPick={(next) => {
          stop();
          setSign(next);
        }}
      />
      <LineOfNotes
        {...{ abc, line, now: stage.at }}
        label={`Four quarter notes: ${label}`}
        says={`Four blocks, one for each beat, each as wide as ${shareOf(line)} percent of the beat`}
      />
      <Readout>
        Each note sounds for {shareOf(line)} percent of its time. {says}
      </Readout>
      <Play onClick={() => void play(line)}>Play the four notes</Play>
    </>
  );
}

const STRENGTHS = [
  { value: '', label: 'As usual' },
  { value: '!accent!', label: 'Accent, >' },
  { value: '!marcato!', label: 'Hat, ^' },
] as const;
type Strength = (typeof STRENGTHS)[number]['value'];
/** Which of the four notes has the signs. */
const MARKED = 2;

/** By how many decibels a note of a line is struck harder than the first one. */
export const harderBy = ({ blocks }: Played, of: number): number =>
  Math.round(200 * Math.log10(blocks.find((block) => block.of === of)!.hard)) / 10;

export function AtANote() {
  const [hold, setHold] = useState<Hold>('.');
  const [strength, setStrength] = useState<Strength>('!accent!');
  const stage = useStage();
  const { play, stop } = useLine(stage);
  const abc = rowOf(`A A ${strength}${hold}A A`);
  const line = useMemo(() => lineOf(abc), [abc]);
  const [share, by] = [shareOf(line, MARKED), harderBy(line, MARKED)];
  return (
    <>
      <Choice
        label="How long the third note is held"
        options={HOLDS.slice(0, 3)}
        value={hold}
        onPick={(next) => {
          stop();
          setHold(next);
        }}
      />
      <Choice
        label="How hard the third note is struck"
        options={STRENGTHS}
        value={strength}
        onPick={(next) => {
          stop();
          setStrength(next);
        }}
      />
      <LineOfNotes
        {...{ abc, line, now: stage.at }}
        label="Four quarter notes, the third one with the signs that are chosen"
        says={`Four blocks. The third is ${share} percent of a beat wide${by > 0 ? ' and taller than the others' : ''}`}
      />
      <Readout>
        The third note sounds for {share} percent of its time
        {by > 0
          ? `, and it is struck ${by} decibels harder than the others.`
          : ', and it is struck like the others.'}
      </Readout>
      <Play onClick={() => void play(line)}>Play the four notes</Play>
    </>
  );
}

// ---- under a curve --------------------------------------------------------------------

export const CURVES = [
  { value: 'E F A F', label: 'No slur' },
  { value: '(E F A F)', label: 'One over four' },
  { value: '(E F) (A F)', label: 'Two over two' },
  { value: '(.E .F .A .F)', label: 'Dots under one' },
] as const;
type Curve = (typeof CURVES)[number]['value'];
const COUNTED = ['No', 'One', 'Two', 'Three', 'Four'] as const;

/** Behind which of the notes there is a gap before the next one. */
export const gapsIn = (line: Played): number[] =>
  line.notes.flatMap((_, of) => (of < line.notes.length - 1 && shareOf(line, of) < 99 ? [of] : []));

/** How many notes of a line have a beginning of their own. */
export const startsIn = ({ blocks }: Played): number =>
  blocks.filter(({ isJoined }) => !isJoined).length;

export function OneBow() {
  const [notes, setNotes] = useState<Curve>('(E F A F)');
  const [who, setWho] = useState<'violin' | 'piano'>('violin');
  const stage = useStage();
  const { play, stop, isComing } = useLine(stage);
  const abc = rowOf(notes);
  const player: Instrument | null = who === 'violin' ? 'violin' : null;
  const line = useMemo(() => lineOf(abc, player), [abc, player]);
  const [starts, gaps] = [startsIn(line), gapsIn(line)];
  return (
    <>
      <Choice
        label="The curves over the notes"
        options={CURVES}
        value={notes}
        onPick={(next) => {
          stop();
          setNotes(next);
        }}
      />
      <Choice
        label="Who plays"
        options={[
          { value: 'violin', label: 'A violin' },
          { value: 'piano', label: 'A piano' },
        ]}
        value={who}
        onPick={(next) => {
          stop();
          setWho(next);
        }}
      />
      <LineOfNotes
        {...{ abc, line, now: stage.at }}
        label="Four quarter notes: E, G, F, A"
        says={`Four blocks at four heights. ${COUNTED[starts]} of them ${starts === 1 ? 'has' : 'have'} a dark edge, which is a beginning${gaps.length > 0 ? ', and there are gaps between them' : ''}`}
      />
      <Readout>
        {COUNTED[starts]} new beginning{starts === 1 ? '' : 's'}, and{' '}
        {gaps.length === 0
          ? 'no gap from one note to the next.'
          : gaps.length === 1
            ? 'a gap only where one slur is over and the next one begins.'
            : `after each note a gap of ${100 - shareOf(line)} percent of its time.`}
      </Readout>
      <Play onClick={() => void play(line, player)}>
        {isComing ? 'Fetching it' : 'Play the four notes'}
      </Play>
    </>
  );
}

// ---- waiting --------------------------------------------------------------------------

/** The third note of a bar with a fermata, or as a half note. */
const [STOPS, LONGER] = [rowOf('G G !fermata!G G'), rowOf('G G G2 | G4')];
/** For how many beats the note under the fermata can be held, at least and at most. */
const HELD = { least: 1.5, most: 4 } as const;

/** The same line, but the clock stands still for a while on one of its notes, and everything behind it comes later. */
export function stopped(line: Played, of: number, seconds: number): Played {
  const from = line.notes[of]!.at;
  const later = (at: number) => (at > from ? at + seconds : at);
  const moved = <T extends { at: number }>(one: T): T => ({ ...one, at: later(one.at) });
  const held = <T extends { at: number; dur: number }>(one: T): T =>
    Math.abs(one.at - from) < 0.01 ? { ...one, dur: one.dur + seconds } : moved(one);
  return {
    ...line,
    blocks: line.blocks.map(held),
    events: line.events.map(held),
    notes: line.notes.map(held),
    beats: line.beats.map(moved),
    lasts: line.lasts + seconds,
  };
}

/** With a click on every beat: the first one of a bar sounds higher. */
export const clicked = (line: Played): Played => ({
  ...line,
  events: [
    ...line.events,
    ...line.beats.map(({ at, name }) => ({
      ...{ at, dur: 0.05, midi: [] },
      click: name === '1' ? ('first' as const) : ('other' as const),
    })),
  ],
});

export function StoppedClock() {
  const [sign, setSign] = useState<'stops' | 'longer'>('stops');
  const [beats, setBeats] = useState(2.5);
  const stage = useStage();
  const { play, stop } = useLine(stage);
  const isStopped = sign === 'stops';
  const abc = isStopped ? STOPS : LONGER;
  const line = useMemo(() => {
    const written = lineOf(abc);
    const beat = written.beats[1]!.at;
    if (isStopped) return clicked(stopped(written, 2, (beats - 1) * beat));
    // (Of the bar behind it only the first beat is of interest.)
    return clicked({ ...written, beats: written.beats.slice(0, 5), lasts: 5 * beat });
  }, [abc, isStopped, beats]);
  return (
    <>
      <Choice
        label="What the third note is"
        options={[
          { value: 'stops', label: 'A fermata' },
          { value: 'longer', label: 'A longer note' },
        ]}
        value={sign}
        onPick={(next) => {
          stop();
          setSign(next);
        }}
      />
      <LineOfNotes
        {...{ abc, line, now: stage.at }}
        own={{ beats: 3 + HELD.most }}
        label={
          isStopped
            ? 'Four quarter notes, the third one with a fermata'
            : 'Two quarter notes and a half note, and a whole note in the next bar'
        }
        says={
          isStopped
            ? `The third block is ${beats} beats wide, and no beat falls under it`
            : 'The third block is two beats wide, and beat four falls in the middle of it'
        }
      />
      <Readout>
        {isStopped
          ? `Held for the time of ${beats} beats, and none of them is counted. After three comes four.`
          : 'Two beats long, and both are counted: three, four. Then comes the next one.'}
      </Readout>
      {isStopped && (
        <Slider
          label={`The third note is held for the time of ${beats} beats`}
          min={HELD.least}
          max={HELD.most}
          step={0.5}
          value={beats}
          onInput={(next) => {
            stop();
            setBeats(next);
          }}
        />
      )}
      <Play onClick={() => void play(line)}>Play it, with a click on every beat</Play>
    </>
  );
}

// ---- before the first bar line ----------------------------------------------------------

/** A tune in 3/4, with the numbers that count its beats under the notes. */
const countedRow = (notes: string, beats: string): string => `${rowOf(notes, '3/4')}w: ${beats}\n`;

export const BEGINNINGS = [
  {
    value: 'led',
    label: 'With the pickup',
    abc: countedRow('G | c d c | e d c | d B G | c3', '3 | 1 2 3 | 1 2 3 | 1 2 3 | 1'),
    shows: 'The first one begins with a single note and a bar line behind it.',
    says: 'The pickup is beat three. Behind it stands a line, and behind the line comes ONE.',
  },
  {
    value: 'whole',
    label: 'Without it',
    abc: countedRow('c d c | e d c | d B G | c3', '1 2 3 | 1 2 3 | 1 2 3 | 1'),
    shows: 'Both begin with a whole bar.',
    says: 'The tune begins on ONE. The line behind the pickup has gone with it, and all others are where they were.',
  },
] as const;

/** Two bars go on each row, whatever room there is. */
const inTwos = (need: Need, long: number): Need => ({
  ...need,
  wide: Math.max(need.wide, (long - need.lead - need.short) / 2),
});

export function Pickup() {
  const [which, setWhich] = useState<(typeof BEGINNINGS)[number]['value']>('led');
  const [long, setLong] = useState(300);
  const stage = useStage();
  const { play, stop } = useLine(stage);
  const { abc, shows, says } = BEGINNINGS.find(({ value }) => value === which)!;
  const line = useMemo(() => clicked(lineOf(abc)), [abc]);
  // Its place is kept free when it is not there, so that nothing else moves.
  const need = useMemo(() => inTwos(needOf(readPlaced(BEGINNINGS[0].abc).sheet), long), [long]);
  const sounding = line.blocks[stage.at];
  return (
    <>
      <Choice
        label="How the tune begins"
        options={BEGINNINGS}
        value={which}
        onPick={(next) => {
          stop();
          setWhich(next);
        }}
      />
      <div class="sign-line">
        <Notation
          abc={abc}
          label={`A short tune on two rows, with its beats counted under the notes. ${shows}`}
          current={sounding ? [line.notes[sounding.of]!.char] : []}
          need={need}
          onLong={setLong}
        />
      </div>
      <Readout>{says}</Readout>
      <Play onClick={() => void play(line)}>Play it, with a click on every beat</Play>
    </>
  );
}

// ---- ornaments ------------------------------------------------------------------------

/** Three notes, F A F, with something at the A, and what is played there. `n` is how many strokes there are. */
export const FIGURES = [
  {
    value: '{GB}A',
    label: 'Little notes',
    says: () =>
      'Two little notes come before the A. The F ends earlier, and the A is still on its beat.',
  },
  {
    value: '!trill!A',
    label: 'tr',
    says: (n: number) =>
      `To and fro between the A and the B above it: ${n} notes in the time of one.`,
  },
  {
    value: '!uppermordent!A',
    label: 'Wave',
    says: () => 'The A, the B above it, and the A again. The first two are over in a moment.',
  },
  {
    value: '!lowermordent!A',
    label: 'Wave with a stroke',
    says: () => 'The A, the G below it, and the A again.',
  },
  {
    value: '!turn!A',
    label: 'Curl',
    says: () => 'Round the A: the B above it, the A, the G below it, and the A again.',
  },
  {
    value: '!arpeggio![FAc]',
    label: 'Rolled chord',
    says: () => 'F, A and C, one after the other from the lowest up. Each of them stays down.',
  },
  {
    value: '!//!A',
    label: 'Strokes',
    says: (n: number) => `The A, struck ${n} times in the time of one quarter note.`,
  },
] as const;

export function WrittenOut() {
  const [figure, setFigure] = useState<string>(FIGURES[1].value);
  const stage = useStage();
  const { play, stop } = useLine(stage);
  const abc = rowOf(`F ${figure} F`, '3/4');
  const line = useMemo(() => lineOf(abc), [abc]);
  const { label, says } = FIGURES.find(({ value }) => value === figure)!;
  const count = line.blocks.filter(({ of }) => of === 1).length;
  return (
    <>
      <Choice
        label="What stands at the note"
        options={FIGURES}
        value={figure}
        onPick={(next) => {
          stop();
          setFigure(next);
        }}
      />
      <LineOfNotes
        {...{ abc, line, now: stage.at }}
        label={`Three quarter notes, F, A and F. At the A: ${label}`}
        says={`What is played: ${line.blocks.map(({ midi }) => noteName(midi, { octave: false })).join(', ')}`}
      />
      <Readout>{says(count)}</Readout>
      <Play onClick={() => void play(line)}>Play it</Play>
    </>
  );
}

// ---- sharps in a bar ------------------------------------------------------------------

export const BARS = [
  { value: 'bar', label: 'One bar, and the next', abc: rowOf('^F F f F | F4') },
  { value: 'tie', label: 'With a tie', abc: rowOf('^F2 F F- | F F2 z') },
  { value: 'front', label: 'A sharp at the front', abc: rowOf('F =F F2 | F2 F2', '4/4', 'G') },
] as const;

/** What to say of each reason. `sign` is the sign that it is about: "sharp" or "natural". */
export const SAYS_WHY: Record<Reason, (sign: string) => string> = {
  sign: (sign) => `The ${sign} stands right before it.`,
  bar: (sign) => `The ${sign} from earlier in the bar still holds, in the same place.`,
  tie: (sign) => `It is still the same sound, and the tie carries the ${sign} over the bar line.`,
  front: () => 'Nothing in the bar speaks of it, so the front of the line decides.',
  octave: (sign) => `The ${sign} stands in another place, an octave away, and holds only there.`,
  over: (sign) => `The bar line is past, and with it the ${sign}.`,
  plain: () => 'No sign speaks of it.',
};

/** The notes of a line that have no sign of their own, and which sign was the last one before each. */
export function askedIn(abc: string): { char: number; named: Named; sign: string }[] {
  const { sheet, places } = readPlaced(abc);
  let sign = '';
  return namedIn(sheet).flatMap((named) => {
    const { place, note, why } = named;
    if (why === 'sign') sign = note.alter === 0 ? 'natural' : 'sharp';
    return why === 'sign'
      ? []
      : [{ char: places[0]![place.bar]![place.event]!, named, sign: sign || 'sharp' }];
  });
}

export function RestOfBar() {
  const [which, setWhich] = useState<(typeof BARS)[number]['value']>('bar');
  /** How the notes have been called so far, and what is right. */
  const [answers, setAnswers] = useState<readonly boolean[]>([]);
  const stage = useStage();
  const { play, stop } = useLine(stage);
  const { abc } = BARS.find(({ value }) => value === which)!;
  const line = useMemo(() => lineOf(abc), [abc]);
  const asked = useMemo(() => askedIn(abc), [abc]);
  const open = asked[answers.length];
  const last = asked[answers.length - 1];
  const nameOf = ({ note }: Named) => noteName(note, { octave: false });
  const sounding = line.blocks[stage.at];
  return (
    <>
      <Choice
        label="Which bars"
        options={BARS}
        value={which}
        onPick={(next) => {
          stop();
          setWhich(next);
          setAnswers([]);
        }}
      />
      <div class="sign-line">
        <Notation
          abc={abc}
          label="A line of notes that are all an F or an F sharp"
          current={sounding ? [line.notes[sounding.of]!.char] : open ? [open.char] : []}
          done={asked.filter((_, i) => answers[i]).map(({ char }) => char)}
          need={line.need}
        />
      </div>
      <Readout>
        {last &&
          `${answers.at(-1) ? 'Yes' : 'No'}, it is ${nameOf(last.named)}. ${SAYS_WHY[last.named.why](last.sign)} `}
        {open
          ? last
            ? 'And the next one?'
            : 'What is the note over the pointer?'
          : `${answers.filter(Boolean).length} of ${asked.length} right.`}
      </Readout>
      <div class="row">
        {open ? (
          [0, 1].map((alter) => (
            <button
              type="button"
              onClick={() => {
                stop();
                setAnswers([...answers, open.named.note.alter === alter]);
              }}
            >
              {alter === 0 ? 'F' : 'F♯'}
            </button>
          ))
        ) : (
          <button type="button" onClick={() => setAnswers([])}>
            Once more
          </button>
        )}
        <Play onClick={() => void play(line)} />
      </div>
    </>
  );
}

// ---- three in the time of two ---------------------------------------------------------

/** One beat filled with so many equal notes, as it is written, and what each of them is. */
export const SHARED = {
  2: { notes: 'B/B/', says: 'Two eighth notes, each half a beat. No number is needed.' },
  3: { notes: '(3B/B/B/', says: 'They look like eighth notes, and each is a third of a beat.' },
  4: {
    notes: 'B//B//B//B//',
    says: 'Four sixteenths, each a quarter of a beat. No number is needed.',
  },
  5: {
    notes: '(5:4:5B//B//B//B//B//',
    says: 'They look like sixteenths, and each is a fifth of a beat.',
  },
  6: {
    notes: '(6:4:6B//B//B//B//B//B//',
    says: 'They look like sixteenths, and each is a sixth of a beat.',
  },
  7: {
    notes: '(7:4:7B//B//B//B//B//B//B//',
    says: 'They look like sixteenths, and each is a seventh of a beat.',
  },
} as const;
type Many = keyof typeof SHARED;
/** Beats in a minute, and how many times the line is played. */
const SLOW = 60;
const ROUNDS = 2;

export function SharedBeat() {
  const [many, setMany] = useState<Many>(3);
  const stage = useStage();
  const { play, stop } = useLine(stage);
  const { notes, says } = SHARED[many];
  const abc = rowOf(`${notes} ${notes}`, '2/4');
  const { line, all } = useMemo(() => {
    const once = lineOf(abc, null, SLOW);
    const { events } = clicked(once);
    const rounds = <T extends { at: number }>(list: readonly T[]): T[] =>
      Array.from({ length: ROUNDS }, (_, r) =>
        list.map((one) => ({ ...one, at: one.at + r * once.lasts })),
      ).flat();
    return {
      line: once,
      all: { blocks: rounds(once.blocks), events: rounds(events), lasts: ROUNDS * once.lasts },
    };
  }, [abc]);
  const now = stage.at < 0 ? -1 : stage.at % line.blocks.length;
  return (
    <>
      <Choice
        label="How many notes share a beat"
        options={(Object.keys(SHARED) as unknown[] as Many[]).map((value) => ({
          value: Number(value) as Many,
          label: String(value),
        }))}
        value={many}
        onPick={(next) => {
          stop();
          setMany(next);
        }}
      />
      <LineOfNotes
        {...{ abc, line, now }}
        label={`Two beats, each of them filled with ${many} equal notes`}
        says={`${2 * many} blocks of the same width, ${many} from one beat to the next`}
      />
      <Readout>{says}</Readout>
      <Play onClick={() => void play(all)}>Play it twice, with a click on every beat</Play>
    </>
  );
}

// ---- the way through a page -------------------------------------------------------------

const pagesOf = (sign: string) => WAY_SIGNS.find(({ id }) => id === sign)!.pages;
/** What there is to walk through with each of the two demonstrations. */
export const WALKS = {
  loop: [
    { value: pagesOf('repeat')[0]!, label: 'Dots at the end' },
    { value: pagesOf('repeat')[1]!, label: 'Dots that face each other' },
    { value: pagesOf('endings')[0]!, label: 'Two endings' },
  ],
  jumps: [
    { value: pagesOf('dacapo')[0]!, label: 'D.C. al Fine' },
    { value: pagesOf('segno')[0]!, label: 'D.S. al Fine' },
    { value: pagesOf('segno')[1]!, label: 'D.S. al Coda' },
  ],
} as const;

function OnePage({ pages }: { pages: (typeof WALKS)[keyof typeof WALKS] }) {
  const [bars, setBars] = useState<string>(pages[0].value);
  return (
    <>
      <Choice label="Which page" options={pages} value={bars} onPick={setBars} />
      <Walk key={bars} bars={bars} canPlay />
    </>
  );
}
export const PageLoop = () => <OnePage pages={WALKS.loop} />;
export const PageJumps = () => <OnePage pages={WALKS.jumps} />;
