// What the guitar pages are made of: the chord box, the fretboard, the tuner's
// dial, the strumming chart, and the words for what the ear found.

import type { ComponentChildren } from 'preact';
import { useEffect } from 'preact/hooks';
import { learner, prefs } from '../../app/state';
import { audio, playNote } from '../../audio/engine';
import { fetchInstrument, hasInstrument } from '../../audio/instruments';
import { micState, startMic } from '../../audio/mic';
import {
  CHORD_SHAPES,
  leftOut,
  soundingOf,
  strayFrom,
  stringsGiving,
  type ChordShape,
} from '../../engine/guitar/chords';
import type { ChordVerdict } from '../../engine/guitar/hear';
import { FIRST_POSITION, midiAt, STRINGS, type Place } from '../../engine/guitar/strings';
import type { Swing } from '../../engine/guitar/strum';
import { noteName } from '../../engine/music/notes';
import { To } from '../../ui/To';

const ORDINAL = ['', 'first', 'second', 'third', 'fourth', 'fifth', 'sixth'];
const FINGER = ['', 'First finger', 'Second finger', 'Third finger', 'Fourth finger'];

export const ordinal = (string: number): string => ORDINAL[string] ?? String(string);

/** "the fifth", "the fifth and the second", "the third, second and first". */
function listed(strings: readonly number[]): string {
  const words = strings.map(ordinal);
  if (words.length <= 1) return `the ${words[0] ?? ''}`;
  return `the ${words.slice(0, -1).join(', ')} and ${words.length === 2 ? 'the ' : ''}${words.at(-1)}`;
}

/** The name of a note without its octave: C is 0. */
export const noteWord = (note: number): string => noteName(60 + note, { octave: false });

const placeWords = (fret: number | null | undefined): string =>
  fret == null ? 'left out' : fret === 0 ? 'open' : `at fret ${fret}`;

/** Where the fingers go, in sentences, for the card of a chord and for a screen reader. */
export function shapeLines(shape: ChordShape): string[] {
  const lines: string[] = [];
  STRINGS.forEach((string, i) => {
    const fret = shape.frets[i];
    if (fret != null && fret > 0)
      lines.push(
        `${FINGER[shape.fingers[i]!] ?? 'A finger'} on the ${ordinal(string)} string at fret ${fret}.`,
      );
  });
  const open = STRINGS.filter((_, i) => shape.frets[i] === 0);
  if (open.length === 1) lines.push(`${capital(listed(open))} string rings open.`);
  if (open.length > 1) lines.push(`${capital(listed(open))} strings ring open.`);
  const out = leftOut(shape);
  if (out.length > 0) {
    const first = soundingOf(shape)[0]!.string;
    lines.push(
      `${capital(listed(out))} string${out.length > 1 ? 's are' : ' is'} left out: begin the strum at the ${ordinal(first)}.`,
    );
  }
  return lines;
}

const capital = (words: string) => words.charAt(0).toUpperCase() + words.slice(1);

/** How one chord differs from another under the fingers. */
export function differenceWords(asked: ChordShape, other: ChordShape): string {
  const parts = STRINGS.flatMap((string, i) =>
    asked.frets[i] === other.frets[i]
      ? []
      : [
          `the ${ordinal(string)} string ${placeWords(asked.frets[i])}, not ${placeWords(other.frets[i])}`,
        ],
  );
  return parts.length > 0 && parts.length <= 2
    ? `${asked.spoken} has ${parts.join(' and ')}.`
    : `${asked.spoken} is a different shape.`;
}

/** What the ear found wrong with a strum, in sentences that say where to look. */
export function verdictLines(name: string, found: ChordVerdict): string[] {
  const shape = CHORD_SHAPES[name]!;
  const lines: string[] = [];
  if (found.verdict === 'none')
    return ['A sound was heard, but no chord in it. Strum all the strings of the chord once.'];
  if (found.verdict === 'other' && found.heardAs) {
    const other = CHORD_SHAPES[found.heardAs]!;
    return [`That was ${other.spoken}. ${differenceWords(shape, other)}`];
  }
  for (const note of found.unheard) {
    const strings = stringsGiving(shape, note);
    const isOpen = strings.every((string) => shape.frets[6 - string] === 0);
    lines.push(
      `No ${noteWord(note)} was heard: that is ${listed(strings)} string. ${
        isOpen
          ? 'Is a finger touching it?'
          : 'Press it down just behind its fret, and see that no other finger leans on it.'
      }`,
    );
  }
  if (found.strange !== null) {
    const stray = strayFrom(shape, found.strange);
    const word = noteWord(found.strange);
    if (stray && stray.frets === null)
      lines.push(
        `${capital(listed(stray.strings))} string was heard, and this chord leaves it out: begin the strum at the ${ordinal(soundingOf(shape)[0]!.string)}.`,
      );
    else if (stray) {
      const by = `${Math.abs(stray.frets!) === 1 ? 'one fret' : 'two frets'} too ${stray.frets! > 0 ? 'high' : 'low'}`;
      lines.push(
        `${word === 'A' || word === 'E' || word === 'F' ? 'An' : 'A'} ${word} was heard that the chord has not got: a finger on ${listed(stray.strings).replace(' and ', ' or ')} string may sit ${by}.`,
      );
    } else lines.push(`A note that the chord has not got was heard: ${word}.`);
  }
  if (found.verdict === 'unclear' && found.heardAs && lines.length === 0)
    lines.push(
      `It was not clearly ${shape.spoken}: it could as well have been ${CHORD_SHAPES[found.heardAs]!.spoken}. ${differenceWords(shape, CHORD_SHAPES[found.heardAs]!)}`,
    );
  if (lines.length === 0) lines.push('It was not clear enough to tell. Strum once more, slowly.');
  return lines;
}

/**
 * Has the recordings of the guitar fetched. Only for the moment when somebody asks to hear the
 * guitar: a page that is merely looked at fetches nothing.
 */
export const wantGuitar = (): Promise<void> =>
  prefs.value.ownSounds ? fetchInstrument('guitar').catch(() => undefined) : Promise.resolve();

/** How long the first note waits for the recordings before the app's own plucked string plays it, in ms. */
const WAITS_MS = 2000;

/** Plays on the recorded guitar. The first sound that is asked for waits until the recordings are there. */
function onGuitar(play: () => void): void {
  // The press that asked for it is what lets a browser make a sound at all.
  audio();
  if (!prefs.value.ownSounds || hasInstrument('guitar')) return play();
  let isPlayed = false;
  const once = () => {
    if (isPlayed) return;
    isPlayed = true;
    play();
  };
  window.setTimeout(once, WAITS_MS);
  void wantGuitar().then(once);
}

const AS_GUITAR = () => (prefs.value.ownSounds ? ({ as: 'guitar' } as const) : {});

/** Plays one note as a plucked string. */
export function soundString(midi: number, dur = 1.8): void {
  onGuitar(() => playNote(midi, { ...AS_GUITAR(), voice: 'pluck', dur, gain: 0.3 }));
}

/** Plays a chord as one slow strum from its lowest string, so that each string can be heard coming in. */
export function soundChord(name: string, across = 0.5): void {
  const shape = CHORD_SHAPES[name];
  if (!shape) return;
  const notes = soundingOf(shape);
  onGuitar(() => {
    const from = audio().currentTime + 0.05;
    notes.forEach(({ midi }, i) =>
      playNote(midi, {
        ...AS_GUITAR(),
        voice: 'pluck',
        when: from + (i * across) / Math.max(1, notes.length - 1),
        dur: 2.4,
        gain: 0.42 / Math.sqrt(notes.length),
      }),
    );
  });
}

/** Shows what is inside once the microphone listens. Until then, the button that switches it on. */
export function GuitarGate(props: { children: ComponentChildren }) {
  const state = micState.value;
  // Where it has worked before, the device most likely lets it without asking again.
  useEffect(() => {
    if (prefs.value.micOk) void startMic();
  }, []);
  if (state === 'on') return <>{props.children}</>;
  const isRefused = state !== 'off' && state !== 'asking';
  return (
    <div class="guitar-gate" data-testid="guitar-gate" data-state={state}>
      <p>
        For this the app listens to your guitar through the microphone. It works out the notes on
        this device. Nothing you play is sent anywhere.
      </p>
      {isRefused && (
        <p class="note-box bad left">
          The microphone could not be switched on. <To at="setup" /> says why.
        </p>
      )}
      <button
        type="button"
        class="primary big"
        disabled={state === 'asking'}
        onClick={() => void startMic()}
        data-testid="gate-start"
      >
        {state === 'asking' ? 'Waiting for the microphone…' : 'Switch the microphone on'}
      </button>
    </div>
  );
}

/** For the end of a try in which nothing was heard, where the learner may well have played. */
export const IF_YOU_PLAYED =
  'If you did play, the microphone gives too little: bring the guitar closer to it, or raise the level of the microphone in the sound settings of this device.';

/**
 * The end of a drill in which nothing was tried: the guitar was not at hand, or nothing was heard.
 * It is said, and it is not written into the record as a try.
 */
export function Uncounted(props: { children: ComponentChildren; onNext: () => void }) {
  return (
    <div class="note-box left" data-testid="uncounted">
      <p>{props.children}</p>
      <button type="button" class="primary" onClick={props.onNext} data-testid="next">
        Go on
      </button>
    </div>
  );
}

/** The best count or tempo reached so far in a skill, or 0. */
export const bestOf = (skill: string): number => learner().get(skill)?.level ?? 0;

const BOX = { left: 21, gap: 18, nut: 40, fret: 28 };

/**
 * A chord as guitarists draw it: the neck upright, the sixth string on the left, the nut on top.
 * A dot is a fingertip with the number of its finger; a ring above the nut is an open string, a
 * cross a string that is left out. `flagged` are strings to look at again.
 */
export function ChordBox(props: { name: string; flagged?: readonly number[]; small?: boolean }) {
  const shape = CHORD_SHAPES[props.name];
  if (!shape) return null;
  const x = (i: number) => BOX.left + i * BOX.gap;
  const y = (fret: number) => BOX.nut + fret * BOX.fret;
  return (
    <svg
      class={`chord-box${props.small ? ' small' : ''}`}
      viewBox="0 0 132 170"
      role="img"
      aria-label={`${shape.spoken}. ${shapeLines(shape).join(' ')}`}
      data-testid={`chord-box-${shape.name}`}
    >
      <line class="chord-nut" x1={x(0) - 1} x2={x(5) + 1} y1={BOX.nut} y2={BOX.nut} />
      {[1, 2, 3, 4].map((fret) => (
        <line class="chord-fret" x1={x(0)} x2={x(5)} y1={y(fret)} y2={y(fret)} />
      ))}
      {STRINGS.map((string, i) => {
        const fret = shape.frets[i];
        const isFlagged = props.flagged?.includes(string) ?? false;
        return (
          <g class={isFlagged ? 'flagged' : ''} data-string={string}>
            <line class="chord-string" x1={x(i)} x2={x(i)} y1={BOX.nut} y2={y(4)} />
            {fret == null ? (
              <path
                class="chord-out"
                d={`M${x(i) - 5} 19l10 10M${x(i) + 5} 19l-10 10`}
                data-testid={`out-${string}`}
              />
            ) : fret === 0 ? (
              <circle class="chord-open" cx={x(i)} cy={24} r={5.5} />
            ) : (
              <>
                <circle class="chord-dot" cx={x(i)} cy={y(fret) - BOX.fret / 2} r={8.5} />
                <text class="chord-finger" x={x(i)} y={y(fret) - BOX.fret / 2 + 4}>
                  {shape.fingers[i]}
                </text>
              </>
            )}
            {isFlagged && (
              <text class="chord-flag" x={x(i)} y={166}>
                ?
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
}

const FRETS = Array.from({ length: FIRST_POSITION + 1 }, (_, fret) => fret);

const same = (a: Place, b: Place | null | undefined) =>
  !!b && a.string === b.string && a.fret === b.fret;

/**
 * The first frets as tablature has them: the first string on top, the nut on the left, an open
 * string left of the nut. Each place can be tapped where `onPick` is given.
 */
export function Fretboard(props: {
  marked?: readonly Place[];
  missed?: Place | null;
  /** The names of the marked notes are written into their dots. */
  labels?: boolean;
  onPick?: (place: Place) => void;
}) {
  return (
    <div
      class="fretboard"
      role="group"
      aria-label="The first four frets of the guitar. The first string is on top, the open strings on the left."
      data-testid="fretboard"
    >
      {[1, 2, 3, 4, 5, 6].map((string) => (
        <div class="fret-row" data-string={string}>
          <span class="fret-name" aria-hidden="true">
            {string}
          </span>
          {FRETS.map((fret) => {
            const place = { string, fret };
            const isOn = props.marked?.some((one) => same(place, one)) ?? false;
            const isMissed = same(place, props.missed);
            return (
              <button
                type="button"
                class={`fret-cell${fret === 0 ? ' open' : ''}${isOn ? ' on' : ''}${isMissed ? ' missed' : ''}`}
                disabled={!props.onPick}
                aria-label={`${capital(ordinal(string))} string, ${fret === 0 ? 'open' : `fret ${fret}`}`}
                aria-pressed={isOn}
                onClick={() => props.onPick?.(place)}
                data-testid={`place-${string}-${fret}`}
              >
                {(isOn || isMissed) && (
                  <span class="fret-dot">
                    {isMissed ? '✗' : props.labels ? noteWord(midiAt(place) % 12) : ''}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      ))}
      <div class="fret-row fret-numbers" aria-hidden="true">
        <span />
        {FRETS.map((fret) => (
          <span>{fret}</span>
        ))}
      </div>
    </div>
  );
}

/** The tuner's needle: the middle is the note, the ends half a semitone under and over it. */
export function TunerDial(props: { cents: number | null; isInTune: boolean }) {
  const { cents } = props;
  const at = cents === null ? 50 : 50 + Math.max(-50, Math.min(50, cents));
  return (
    <div
      class={`tuner-dial${cents === null ? ' idle' : ''}${props.isInTune ? ' in-tune' : ''}`}
      data-testid="tuner-dial"
      data-cents={cents === null ? '' : Math.round(cents)}
    >
      <div class="tuner-scale" aria-hidden="true">
        <span class="tuner-zone" />
        <span class="tuner-needle" style={{ left: `${at}%` }} />
      </div>
      <div class="tuner-ends" aria-hidden="true">
        <span>too low</span>
        <span>in tune</span>
        <span>too high</span>
      </div>
    </div>
  );
}

/** A bar of strumming: what is counted, and under it the way the hand goes. A faint arrow is a swing past the strings. */
export function StrumChart(props: { swings: readonly Swing[]; current?: number | null }) {
  const words = props.swings.map((swing) => (swing.sounds ? swing.way : 'miss')).join(', ');
  return (
    <div class="strum-chart" role="img" aria-label={`One bar: ${words}.`} data-testid="strum-chart">
      {props.swings.map((swing, i) => (
        <span
          class={`strum-swing ${swing.way}${swing.sounds ? '' : ' miss'}${i === props.current ? ' now' : ''}`}
        >
          <span class="strum-count">{swing.count}</span>
          <svg class="strum-arrow" viewBox="0 0 16 30" aria-hidden="true">
            <path d="M8 3v23M2.5 18.5L8 26l5.5-7.5" />
          </svg>
        </span>
      ))}
    </div>
  );
}
