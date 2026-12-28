// The keys under the learner's hands: which instrument they play, and which of
// them fit what the song does just now.

import { computed } from '@preact/signals';
import type { ComponentChildren, RefObject } from 'preact';
import { useEffect, useMemo, useRef } from 'preact/hooks';
import { barNow, isOn, position } from '../../app/player';
import { prefs } from '../../app/state';
import { changesIn, fitsIn, keyAround, shiftFor } from '../../engine/freestyle/fitting';
import type { Home } from '../../engine/player/piece';
import { Fold } from '../../ui/Fold';
import { Keyboard } from '../../ui/Keyboard';
import { chordText } from '../charts/words';
import { Cable } from '../instruments/Cable';
import { FAMILIES, type Playable, wordFor } from '../instruments/families';
import { HeldKey } from '../instruments/HeldKey';
import { KeysTop, reachFor, useKeysShown } from '../instruments/keys';
import { canGrow, useLive, useRecordings } from '../instruments/live';
import { chosenAs, saveChoice, type Desk } from './desk';
import { pageOf } from './way';
import { StepBack, WhoseTurn } from './Where';
import { keyCalled, keyKept, keyRead, KEYS } from './words';

/** The key of a long song is looked for anew every so many bars. */
const NEAR = 8;

const capital = (words: string) => words.charAt(0).toUpperCase() + words.slice(1);

/** A list of all instruments, by family. */
export function ChooseInstrument(props: {
  is: Playable;
  onIs: (name: Playable) => void;
  called: string;
  testId: string;
}) {
  return (
    <select
      value={props.is}
      aria-label={props.called}
      onChange={({ currentTarget }) => props.onIs(currentTarget.value as Playable)}
      data-testid={props.testId}
    >
      {FAMILIES.map((family) => (
        <optgroup label={family.name} key={family.name}>
          {family.of.map((one) => (
            <option value={one} key={one}>
              {capital(wordFor(one))}
            </option>
          ))}
        </optgroup>
      ))}
    </select>
  );
}

/** In which key the song is in the learner's bars, which chord sounds, and which comes next. */
function useHarmony(desk: Desk) {
  const base = desk.base.value;
  const harmony = desk.harmony.value;
  const { plan } = desk.round.value;
  const { home } = desk.into.value;
  const name = pageOf(home);
  const own = keyRead(prefs.value.freestyle.keys[home]);
  const isAll = plan.bars.every(({ isOpen }) => isOpen);
  const around = useMemo(
    () => (isAll ? harmony.key : keyAround(base, harmony, plan.legs)),
    [base, harmony, plan],
  );
  // A long piece may wander off into other keys, and the dots go with it.
  const eighth = useMemo(
    () => computed(() => (isAll && isOn(name) ? Math.floor(barNow.value / NEAR) : -1)),
    [plan, name],
  ).value;
  const near = useMemo(() => {
    const from = plan.bars[eighth * NEAR];
    if (eighth < 0 || !from) return around;
    const to = plan.bars[(eighth + 1) * NEAR]?.at ?? plan.seconds;
    return keyAround(base, harmony, [{ from: from.at, long: to - from.at }]);
  }, [eighth, around]);
  const changes = useMemo(
    () => changesIn(plan, harmony, base.isRound ? base.seconds : undefined),
    [plan, harmony],
  );
  const at = useMemo(
    () =>
      computed(() =>
        isOn(name) ? changes.findLastIndex((one) => one.at <= position.value + 0.08) : -1,
      ),
    [changes, name],
  ).value;
  return {
    /** Whether the key was written down with the song, or is only heard in it. */
    isWritten: Boolean(base.harmony?.key),
    /** The key the whole of it is in, and the one it is in just now. */
    key: own ?? around,
    keyNow: own ?? near,
    /** What the app has found out by itself. */
    heard: around,
    chord: changes[at]?.chord ?? null,
    next: at < 0 ? null : ((changes[at + 1] ?? (plan.isRound ? changes[0] : null))?.chord ?? null),
  };
}

/** The children stand between the keys and what is said of the cable. */
export function Keys(props: {
  desk: Desk;
  page: RefObject<HTMLElement | null>;
  children: ComponentChildren;
}) {
  const { desk, page } = props;
  const { fits, black, mute, keys } = prefs.value.freestyle;
  const { home } = desk.into.value;
  const name = chosenAs();
  const { key, keyNow, heard, isWritten, chord, next } = useHarmony(desk);
  const shift = black && key ? shiftFor(key) : 0;
  const shifted = useRef(0);
  shifted.current = shift;
  const { held, delay, hands } = useLive({
    box: page,
    plays: chosenAs,
    shift: () => shifted.current,
    isMute: () => prefs.peek().freestyle.mute,
    onNote: (note) => desk.round.peek().press(note),
  });
  useEffect(() => hands.letAllGo(), [name, shift, mute]);
  const { fetched, again } = useRecordings(name);
  const shown = useKeysShown(page, name);
  const [reachLow, reachHigh] = reachFor(name);
  const tones = black ? null : (chord?.tones ?? null);
  const fit = useMemo(() => fitsIn(black ? key : keyNow, tones), [black, key, keyNow, tones]);
  const word = wordFor(name);
  const setKey = (text: string) => {
    const { [home]: _gone, ...others } = keys;
    saveChoice({ keys: text ? { ...others, [home]: text } : others });
  };

  return (
    <>
      <section class="card" data-testid="free-keys" data-state={fetched} data-shift={shift}>
        <div class="free-row">
          <label class="free-choice">
            <span>Your instrument</span>
            <ChooseInstrument
              is={name}
              onIs={(as) => saveChoice({ as })}
              called="Your instrument"
              testId="free-as"
            />
          </label>
          <StepBack desk={desk} />
        </div>
        {fetched === 'coming' && (
          <p>
            <span class="pill">
              Fetching the recordings of the {word}. The piano plays until they are here.
            </span>
          </p>
        )}
        {fetched === 'missing' && (
          <p data-testid="free-missing">
            <span class="pill bad">The recordings of the {word} could not be fetched.</span>{' '}
            <button type="button" onClick={again}>
              Try again
            </button>
          </p>
        )}
        <div class="free-harmony">
          <label class="free-key">
            <span>The song is in</span>
            <select
              value={keyRead(keys[home]) ? keys[home] : ''}
              aria-label="The key of the song"
              onChange={({ currentTarget }) => setKey(currentTarget.value)}
              data-testid="free-key"
            >
              <option value="">
                {heard
                  ? `${keyCalled(heard)}, as ${isWritten ? 'it is written' : 'the app hears it'}`
                  : 'choose its key'}
              </option>
              {KEYS.map((one: Home) => (
                <option value={keyKept(one)} key={keyKept(one)}>
                  {keyCalled(one)}
                </option>
              ))}
            </select>
          </label>
          {desk.harmony.value.chords.length > 0 && (
            <p class="free-chords" aria-live="off" data-testid="free-chords">
              {chord && (
                <>
                  Now <strong>{chordText(chord.symbol)}</strong>
                  {next && next.symbol !== chord.symbol && (
                    <span class="muted"> then {chordText(next.symbol)}</span>
                  )}
                </>
              )}
            </p>
          )}
        </div>
        <KeysTop shown={shown}>
          <button
            type="button"
            class={`chip${fits ? ' on' : ''}`}
            aria-pressed={fits}
            onClick={() => saveChoice({ fits: !fits })}
            data-testid="free-fits"
          >
            Show what fits
          </button>
          <button
            type="button"
            class={`chip${black ? ' on' : ''}`}
            aria-pressed={black}
            onClick={() => saveChoice({ black: !black })}
            disabled={!key}
            data-testid="free-black"
          >
            Black keys always fit
          </button>
        </KeysTop>
        <div class="free-again">
          <strong>
            <WhoseTurn desk={desk} />
          </strong>
        </div>
        <Keyboard
          low={shown.from}
          high={shown.to}
          sound={false}
          hints={prefs.value.keyLetters}
          sounding={held}
          {...(fits && key ? { fit: (midi: number) => fit(midi + shift) } : {})}
          beyond={(midi) => midi + shift < reachLow || midi + shift > reachHigh}
          onSlide={canGrow(name) ? hands.slide : undefined}
        />
        <Legend
          isShown={fits}
          isBlack={black}
          chord={tones && chord ? chordText(chord.symbol) : null}
          keyName={key ? keyCalled(black ? key : (keyNow ?? key)) : null}
        />
        {canGrow(name) && (
          <Fold name="held-key" class="fold">
            <summary>What a held key does</summary>
            <HeldKey of={name} />
          </Fold>
        )}
      </section>
      {props.children}
      <Cable delay={delay}>
        <label class="check">
          <input
            type="checkbox"
            checked={mute}
            onChange={() => saveChoice({ mute: !mute })}
            data-testid="free-mute"
          />
          I hear my own keyboard, so let the app be silent when I play. What I play is written down
          all the same.
        </label>
      </Cable>
    </>
  );
}

/** What the dots on the keys say. */
function Legend(props: {
  isShown: boolean;
  isBlack: boolean;
  chord: string | null;
  keyName: string | null;
}) {
  const { isShown, isBlack, chord, keyName } = props;
  if (!keyName)
    return (
      <p class="small muted free-legend" data-testid="free-legend">
        The app cannot tell the key of this song. Choose it above, and the keys that fit are marked.
        Some streaming apps show it beside a song.
      </p>
    );
  if (isBlack)
    return (
      <p class="small muted free-legend" data-testid="free-legend">
        The keyboard is moved so that its five black keys are five notes of {keyName} that go with
        nearly everything in it. Play only those, in any order.
      </p>
    );
  if (!isShown) return null;
  return (
    <p class="small muted free-legend" data-testid="free-legend">
      <i class="fit-dot best" aria-hidden="true" />{' '}
      {chord
        ? `The notes of ${chord}, which sounds now.`
        : `Five notes that go with nearly everything in ${keyName}.`}{' '}
      <i class="fit-dot good" aria-hidden="true" /> The other notes of {keyName}: good to pass
      through.
    </p>
  );
}
