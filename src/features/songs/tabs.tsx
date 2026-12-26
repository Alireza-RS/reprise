// What can be pressed under the page: the shapes a note can have, the keys,
// and behind the other tabs the signs, the chord letters, the words and the
// bar lines.

import type { ComponentChildren } from 'preact';
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { prefs } from '../../app/state';
import { micState, startMic } from '../../audio/mic';
import { parseChord, prettyChord } from '../../engine/music/chords';
import { noteName, type SpelledNote } from '../../engine/music/notes';
import {
  besides,
  eventAt,
  putInBar,
  setChord,
  setEnding,
  setWord,
  takeOutBar,
  toggleRepeat,
  type Place,
} from '../../engine/score/edit';
import type { LoudLetter } from '../../engine/score/loudness';
import {
  alterBy,
  barLine,
  changed,
  erase,
  goBy,
  isMidGroup,
  moveBy,
  otherNameFor,
  pickAt,
  rest,
  shapeTo,
  dot,
  tie,
  triplet,
  writeAtEnd,
  writeOn,
  type Pen,
} from '../../engine/score/pen';
import { inForce, nameAtFifth, plainMode, signatureOf, type Sheet } from '../../engine/score/sheet';
import { letterAt, putLetter, putWedge, stretched, wedgeAt } from '../../engine/score/signs';
import { Keyboard } from '../../ui/Keyboard';
import { Icon } from './icons';
import {
  ChordPicture,
  DotPicture,
  OFFERED,
  shapeName,
  ShapePicture,
  TiePicture,
  TripletPicture,
  WedgePicture,
} from './shapes';

/** What the tabs work with. */
export interface Hand {
  pen: Pen;
  /** Changes the page. Where the change cannot be made, `whyNot` says so. */
  act: (change: (pen: Pen) => Pen | null, whyNot?: string) => void;
}

/** The note the pen is at, or null: none has been written yet. */
export const current = (pen: Pen) => eventAt(pen.sheet, pen.at);

// ---- shapes ---------------------------------------------------------------------------

/** The row of shapes. When the pen is at a rest it shows the shapes of rests. */
export function Shapes({ pen, act }: Hand) {
  const event = current(pen);
  const isRest = !!event && event.pitches.length === 0;
  const shape = event?.shape ?? pen.shape;
  return (
    <div class="pen-shapes" role="group" aria-label="The shape it has on the paper">
      {OFFERED.map((base) => (
        <button
          type="button"
          class={`shape-button${shape.base === base ? ' on' : ''}`}
          aria-pressed={shape.base === base}
          aria-label={shapeName({ base, dots: 0 }, isRest)}
          title={shapeName({ base, dots: 0 }, isRest)}
          onClick={() => act((p) => shapeTo(p, base))}
          data-testid={`shape-${base}`}
        >
          <ShapePicture base={base} isRest={isRest} />
        </button>
      ))}
      <button
        type="button"
        class={`shape-button${shape.dots ? ' on' : ''}`}
        aria-pressed={shape.dots > 0}
        aria-label="A dot behind it"
        title="A dot behind it: half as long again"
        onClick={() => act(dot)}
        data-testid="shape-dot"
      >
        <DotPicture />
      </button>
    </div>
  );
}

// ---- keys ------------------------------------------------------------------------------

/** Two octaves of keys to begin with: those around the notes that the clef has room for. */
export function firstOctave(sheet: Sheet, voice: number): number {
  const clef = inForce(sheet)[0]!.clefs[voice]!;
  return clef === 'treble' ? 60 : clef === 'bass' ? 36 : 48;
}

export function KeysTab(
  props: Hand & {
    low: number;
    onOctave: (by: 1 | -1) => void;
    /** The keys are added to the picked note, to make a chord of it. */
    adds: boolean;
    listens: boolean;
    onListen: (on: boolean) => void;
  },
) {
  const { pen, act, low, onOctave } = props;
  const event = current(pen);
  const canGoOn = !pen.writes;
  const isLast = besides(pen.sheet, pen.at, 1) === null;
  const listen = async () => {
    if (props.listens) props.onListen(false);
    else if (await startMic()) props.onListen(true);
  };
  return (
    <>
      <div class="row pen-row">
        <button
          type="button"
          class="corner"
          onClick={() => onOctave(-1)}
          disabled={low <= 24}
          aria-label="Lower keys"
          title="Lower keys"
          data-testid="keys-lower"
        >
          <Icon name="back" />
        </button>
        <span class="small muted pen-range">
          {noteName(low)}
          <span class="roomy"> to {noteName(low + 23)}</span>
        </span>
        <button
          type="button"
          class="corner"
          onClick={() => onOctave(1)}
          disabled={low >= 84}
          aria-label="Higher keys"
          title="Higher keys"
          data-testid="keys-higher"
        >
          <Icon name="on" />
        </button>
        <button type="button" onClick={() => act(rest)} data-testid="pen-rest">
          Rest
        </button>
        {canGoOn && (
          <button
            type="button"
            onClick={() => act(isLast ? writeAtEnd : writeOn)}
            aria-label={isLast ? 'Write on' : 'Add a note after it'}
            title={isLast ? 'Write on' : 'Add a note after it'}
            data-testid="pen-after"
          >
            <span class="roomy">{isLast ? 'Write on' : 'Add a note after it'}</span>
            <span class="narrow">+ after</span>
          </button>
        )}
        <button
          type="button"
          // (With a note picked the narrowest phones need the room, and its key can be pressed.)
          class={`corner${props.listens ? ' on' : canGoOn ? ' roomy' : ''}`}
          aria-pressed={props.listens}
          aria-label="Listen to my instrument through the microphone"
          title="Listen to my instrument through the microphone"
          onClick={() => void listen()}
          data-testid="pen-listen"
        >
          <Icon name="ear" />
        </button>
        {event && (
          <button
            type="button"
            class="corner"
            aria-label="Take this note out"
            title="Take this note out"
            onClick={() => act(erase)}
            data-testid="pen-erase"
          >
            <Icon name="takeOut" />
          </button>
        )}
      </div>
      {micState.value === 'denied' && (
        <p class="small muted">The microphone is switched off for this app.</p>
      )}
      <Keyboard
        low={low}
        high={low + 23}
        names={prefs.value.keyNames}
        hints={prefs.value.keyLetters}
      />
    </>
  );
}

// ---- signs -----------------------------------------------------------------------------

function SignButton(props: {
  onClick: () => void;
  testId: string;
  /** What the sign is called, and what it does. */
  label: string;
  does: string;
  on?: boolean;
  children: ComponentChildren;
}) {
  return (
    <button
      type="button"
      class={`sign-button${props.on ? ' on' : ''}`}
      {...(props.on === undefined ? {} : { 'aria-pressed': props.on })}
      aria-label={`${props.label}: ${props.does}`}
      title={props.does}
      onClick={props.onClick}
      data-testid={props.testId}
    >
      <span class="sign-picture" aria-hidden="true">
        {props.children}
      </span>
      <span>{props.label}</span>
    </button>
  );
}

export function SignsTab(props: Hand & { adds: boolean; onAdds: (on: boolean) => void }) {
  const { pen, act, adds, onAdds } = props;
  const event = current(pen);
  if (!event) return <p class="muted">Write a note first. The signs go with a note.</p>;
  return (
    <div class="signs">
      <SignButton
        testId="sign-tie"
        label="Tie"
        does="holds the note on into the next one"
        on={event.pitches.some((p) => p.tie)}
        onClick={() =>
          act(
            tie,
            'A tie holds a note on, so it leads to the same note again, and the next one is another.',
          )
        }
      >
        <TiePicture />
      </SignButton>
      <SignButton
        testId="sign-triplet"
        label="Triplet"
        does="three of them in the time of two"
        on={!!event.tuplet}
        onClick={() => act(triplet)}
      >
        <TripletPicture />
      </SignButton>
      <SignButton
        testId="sign-chord"
        label="Chord"
        does="more keys that sound together with this one"
        on={adds}
        onClick={() => onAdds(!adds)}
      >
        <ChordPicture />
      </SignButton>
      <SignButton
        testId="sign-name"
        label="Other name"
        does="the same key, written the other way: F sharp or G flat"
        onClick={() => act(otherNameFor, 'This key has no other simple name.')}
      >
        ♯=♭
      </SignButton>
      <SignButton
        testId="sign-sharp"
        label="Sharper"
        does="up to the next key, black or white"
        onClick={() => act((p) => alterBy(p, 1), 'It cannot go any higher on this line.')}
      >
        ♯
      </SignButton>
      <SignButton
        testId="sign-flat"
        label="Flatter"
        does="down to the next key, black or white"
        onClick={() => act((p) => alterBy(p, -1), 'It cannot go any lower on this line.')}
      >
        ♭
      </SignButton>
      <SignButton
        testId="sign-up"
        label="Up"
        does="to the next line or space"
        onClick={() => act((p) => moveBy(p, 1))}
      >
        ↑
      </SignButton>
      <SignButton
        testId="sign-down"
        label="Down"
        does="to the next line or space"
        onClick={() => act((p) => moveBy(p, -1))}
      >
        ↓
      </SignButton>
      <LoudAndSoft {...props} />
    </div>
  );
}

/** The letters that songs use, and what they are short for. */
const LETTERS: readonly [LoudLetter, string][] = [
  ['pp', 'very soft'],
  ['p', 'soft'],
  ['mp', 'half soft'],
  ['mf', 'half loud'],
  ['f', 'loud'],
  ['ff', 'very loud'],
];

function LoudAndSoft({ pen, act }: Hand) {
  const letter = letterAt(pen.sheet, pen.at);
  const wedge = wedgeAt(pen.sheet, pen.at);
  const stretch = (by: 1 | -1) =>
    act(
      (p) => wedge && changed(p, (sheet) => stretched(sheet, wedge, by)),
      by > 0 ? 'There is no note behind it.' : 'It cannot be shorter than one note.',
    );
  return (
    <>
      <p class="signs-head small muted">
        Loud and soft. A letter holds until the next one, a wedge gets louder or softer on the way.
      </p>
      {LETTERS.map(([one, means]) => (
        <SignButton
          key={one}
          testId={`sign-${one}`}
          label={means}
          does={`${means} from this note on`}
          on={letter === one}
          onClick={() => act((p) => changed(p, (sheet, at) => putLetter(sheet, at, one)))}
        >
          <i class="sign-letter">{one}</i>
        </SignButton>
      ))}
      <SignButton
        testId="sign-louder"
        label="Louder"
        does="grows from this note on"
        on={wedge?.grows === true}
        onClick={() => act((p) => changed(p, (sheet, at) => putWedge(sheet, at, true)))}
      >
        <WedgePicture grows />
      </SignButton>
      <SignButton
        testId="sign-softer"
        label="Softer"
        does="fades from this note on"
        on={wedge?.grows === false}
        onClick={() => act((p) => changed(p, (sheet, at) => putWedge(sheet, at, false)))}
      >
        <WedgePicture />
      </SignButton>
      {wedge && (
        <>
          <SignButton
            testId="sign-longer"
            label="Longer"
            does="the wedge reaches over one note more"
            onClick={() => stretch(1)}
          >
            +
          </SignButton>
          <SignButton
            testId="sign-shorter"
            label="Shorter"
            does="the wedge reaches over one note less"
            onClick={() => stretch(-1)}
          >
            −
          </SignButton>
        </>
      )}
    </>
  );
}

// ---- chord letters ------------------------------------------------------------------------

/** The chords of a key that songs in it use most, home first: C F G G7 Am Dm Em in C major. */
export function chordsOfKey(sheet: Sheet, bar: number): string[] {
  const { key } = inForce(sheet)[bar]!;
  const signature = signatureOf(key);
  const written = ({ letter, alter }: Pick<SpelledNote, 'letter' | 'alter'>) =>
    letter + (alter > 0 ? '#' : alter < 0 ? 'b' : '');
  const name = (fifths: number) => written(nameAtFifth(signature + fifths));
  const isMajor = plainMode(key.mode) === 'major';
  const usual = isMajor
    ? [name(0), name(-1), name(1), `${name(1)}7`, `${name(3)}m`, `${name(2)}m`, `${name(4)}m`]
    : [`${name(3)}m`, `${name(2)}m`, `${name(4)}m`, `${name(4)}7`, name(0), name(-1), name(1)];
  // Folk tunes have other homes among the same notes: D in the two sharps of D major, or in none.
  const home = `${written(key.tonic)}${isMajor ? '' : 'm'}`;
  return [...usual.filter((chord) => chord === home), ...usual.filter((chord) => chord !== home)];
}

/** The chord letters of a page, the most used first. */
export function chordsUsed(sheet: Sheet): string[] {
  const count = new Map<string, number>();
  for (const bar of sheet.bars)
    for (const events of bar.voices)
      for (const { chord } of events) if (chord) count.set(chord, (count.get(chord) ?? 0) + 1);
  return [...count].sort((a, b) => b[1] - a[1]).map(([chord]) => chord);
}

/** The note before or after, for going along the page while letters or words are put in. */
function Along({ act, children }: Hand & { children?: ComponentChildren }) {
  return (
    <>
      <button
        type="button"
        class="corner"
        aria-label="The note before"
        title="The note before"
        onClick={() => act((p) => goBy(p, -1))}
        data-testid="pen-before"
      >
        <Icon name="back" />
      </button>
      {children}
      <button
        type="button"
        class="corner"
        aria-label="The next note"
        title="The next note"
        onClick={() => act((p) => goBy(p, 1))}
        data-testid="pen-next"
      >
        <Icon name="on" />
      </button>
    </>
  );
}

/**
 * What is typed into a field that belongs to the note at the pen, and what
 * stands there while nothing is. On another note the field is that note's
 * from the first moment on, so that no letter of a fast typist goes to the
 * wrong one.
 */
function useTyped({ at }: Pen, written: string) {
  const place = `${at.voice} ${at.bar} ${at.event}`;
  const [draft, setDraft] = useState<{ place: string; text: string } | null>(null);
  return {
    typed: draft?.place === place ? draft.text : written,
    type: (text: string) => setDraft({ place, text }),
    /** What was typed has been put on the page, or given up. */
    clear: () => setDraft(null),
  };
}

export function ChordsTab(hand: Hand) {
  const { pen, act } = hand;
  const event = current(pen);
  const { typed, type, clear } = useTyped(pen, event?.chord ?? '');
  if (!event) return <p class="muted">Write a note first. A chord letter stands above a note.</p>;
  const put = (chord: string) => act((p) => ({ ...p, sheet: setChord(p.sheet, p.at, chord) }));
  const keep = () => {
    const chord = typed.trim().replace(/♯/g, '#').replace(/♭/g, 'b');
    clear();
    if (chord !== (event.chord ?? '')) put(chord);
  };
  const offered = [...new Set([...chordsUsed(pen.sheet), ...chordsOfKey(pen.sheet, pen.at.bar)])];
  const isKnown = !typed.trim() || parseChord(typed.trim()) !== null;
  return (
    <>
      <div class="row pen-row">
        <Along {...hand}>
          <input
            type="text"
            class="pen-chord"
            value={typed}
            placeholder="C, G7, Am"
            aria-label="Chord letter above this note"
            autocapitalize="off"
            autocomplete="off"
            spellcheck={false}
            onInput={(e) => type((e.target as HTMLInputElement).value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') keep();
            }}
            onBlur={keep}
            data-testid="chord-field"
          />
        </Along>
        {event.chord && (
          <button
            type="button"
            class="corner"
            aria-label="Take the chord letter away"
            title="Take the chord letter away"
            onClick={() => put('')}
            data-testid="chord-none"
          >
            <Icon name="takeOut" />
          </button>
        )}
      </div>
      {!isKnown && (
        <p class="small muted" data-testid="chord-unknown">
          It will be printed like this, but the app does not know how it sounds.
        </p>
      )}
      <div class="chips">
        {offered.slice(0, 14).map((chord) => (
          <button
            type="button"
            class={event.chord === chord ? 'on' : ''}
            aria-pressed={event.chord === chord}
            onClick={() => put(event.chord === chord ? '' : chord)}
            data-testid={`chord-${chord}`}
          >
            {prettyChord(chord)}
          </button>
        ))}
      </div>
    </>
  );
}

// ---- words -------------------------------------------------------------------------------

/** The next note that a syllable can go under: not a rest, and not one that is only held on. */
export function nextToSing(sheet: Sheet, at: Place, by: 1 | -1 = 1): Place | null {
  let place = besides(sheet, at, by);
  while (place) {
    const event = eventAt(sheet, place)!;
    const before = besides(sheet, place, -1);
    const isHeld = before && eventAt(sheet, before)!.pitches.some((p) => p.tie);
    if (event.pitches.length > 0 && !isHeld) return place;
    place = besides(sheet, place, by);
  }
  return null;
}

export function WordsTab({ pen, act }: Hand) {
  const event = current(pen);
  const field = useRef<HTMLInputElement>(null);
  const written = event?.word ? `${event.word}${event.joined ? '-' : ''}` : '';
  const { typed, type, clear } = useTyped(pen, written);
  // Going from note to note the field is ready for the next word, in place of the one that stands there.
  const goesOn = useRef(false);
  useLayoutEffect(() => {
    if (goesOn.current) {
      field.current?.focus();
      field.current?.select();
    }
    goesOn.current = false;
  });
  if (!event?.pitches.length)
    return <p class="muted">Pick the note that the first word is sung on.</p>;
  /** Writes what stands in the field, and goes to the next note when a word or a syllable has ended. */
  const keep = (text: string, by: 0 | 1 | -1) => {
    const isJoined = /-\s*$/.test(text);
    const word = text.replace(/-\s*$/, '').trim();
    clear();
    goesOn.current = by !== 0;
    act((p) => {
      const isSame = word === (event.word ?? '') && isJoined === !!event.joined;
      const sheet = isSame ? p.sheet : setWord(p.sheet, p.at, word, isJoined);
      const next = by && nextToSing(sheet, p.at, by);
      return next ? pickAt({ ...p, sheet }, next) : { ...p, sheet };
    });
  };
  return (
    <>
      <div class="row pen-row">
        <button
          type="button"
          class="corner"
          aria-label="The note before"
          title="The note before"
          onClick={() => keep(typed, -1)}
          data-testid="word-before"
        >
          <Icon name="back" />
        </button>
        <input
          ref={field}
          type="text"
          class="pen-word"
          value={typed}
          aria-label="The word or syllable under this note"
          autocapitalize="off"
          autocomplete="off"
          spellcheck={false}
          onInput={(e) => {
            const { value } = e.target as HTMLInputElement;
            // A space ends a word, and a hyphen a syllable: both go on to the next note.
            if (/\S[\s-]$/.test(value)) keep(value, 1);
            else type(value);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') keep(typed, 1);
          }}
          onBlur={() => typed !== written && keep(typed, 0)}
          data-testid="word-field"
        />
        <button
          type="button"
          class="corner"
          aria-label="The next note"
          title="The next note"
          onClick={() => keep(typed, 1)}
          data-testid="word-next"
        >
          <Icon name="on" />
        </button>
      </div>
      <p class="small muted">
        Type a syllable. A space goes on to the next note, and so does a hyphen, where the word goes
        on: “twin-kle”.
      </p>
    </>
  );
}

// ---- bars --------------------------------------------------------------------------------

export function BarsTab({ pen, act }: Hand) {
  const { sheet, at } = pen;
  const bar = sheet.bars[at.bar]!;
  const onSheet = (change: (sheet: Sheet) => Sheet) => () =>
    act((p) => ({ ...p, sheet: change(p.sheet) }));
  const picked = (edited: { sheet: Sheet; at: Place }): Pen => ({
    ...pickAt({ ...pen, sheet: edited.sheet }, edited.at),
    writes: eventAt(edited.sheet, edited.at) === null || pen.writes,
  });
  return (
    <div class="signs">
      <SignButton
        testId="bar-line"
        label="Bar line"
        does="behind this note, or takes the one behind it away"
        onClick={() =>
          act(barLine, 'This bar line has to stay: the key, the time or a repeat changes at it.')
        }
      >
        |
      </SignButton>
      <SignButton
        testId="bar-opens"
        label="Repeat from"
        does="what is played twice begins with this bar"
        on={!!bar.opens}
        onClick={onSheet((s) => toggleRepeat(s, at.bar, 'opens'))}
      >
        ‖:
      </SignButton>
      <SignButton
        testId="bar-closes"
        label="Repeat to"
        does="what is played twice ends with this bar"
        on={!!bar.closes}
        onClick={onSheet((s) => toggleRepeat(s, at.bar, 'closes'))}
      >
        :‖
      </SignButton>
      {['1', '2'].map((ending) => (
        <SignButton
          testId={`bar-ending-${ending}`}
          label={ending === '1' ? '1st time' : '2nd time'}
          does={`this bar is played the ${ending === '1' ? 'first' : 'second'} time only`}
          on={bar.ending === ending}
          onClick={onSheet((s) => setEnding(s, at.bar, bar.ending === ending ? '' : ending))}
        >
          {ending}.
        </SignButton>
      ))}
      <SignButton
        testId="bar-in"
        label="Bar in"
        does="an empty one, before this bar"
        onClick={() => act(() => picked(putInBar(sheet, at)))}
      >
        +
      </SignButton>
      <SignButton
        testId="bar-out"
        label="Bar out"
        does="takes this bar away"
        onClick={() => act(() => picked(takeOutBar(sheet, at)))}
      >
        −
      </SignButton>
    </div>
  );
}

/** Whether a group of three still waits for notes: said in the status line. */
export const waitsForMore = (pen: Pen) => isMidGroup(pen);
