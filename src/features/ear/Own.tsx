// Ear games with the learner's own records: from openings that were kept on
// this device, or with the record put on. Nothing is marked right or wrong.
// The answer is set beside what the app measured, and where the two differ
// the ear gets something to decide it with.

import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { useDocs } from '../../app/hooks';
import { listenToKeys } from '../../app/host';
import { href } from '../../app/router';
import { learner, record, store, today } from '../../app/state';
import { playRecording, type Playing } from '../../audio/engine';
import { nameOf } from '../../content/places';
import { gameFor, type Piece } from '../../engine/ear/games';
import { TAPS } from '../../engine/ear/groove';
import {
  agreement,
  measured,
  OWN_ANSWERS,
  ownRound,
  paceSays,
  turnsFor,
  type Ask,
  type Opening,
  type OwnAnswer,
  type Turn,
} from '../../engine/ear/own';
import { paceWord, tapTempo } from '../../engine/listen/tempo';
import { homeName } from '../../engine/listen/tonic';
import type { TrackVerdicts } from '../../engine/listen/verdicts';
import { dice } from '../../engine/random';
import { taps } from '../../input/hub';
import { backTo, stepBack } from '../../ui/back';
import { PageTop } from '../../ui/PageTop';
import { TapPad } from '../../ui/TapPad';
import { allClips, type Clip } from '../listening/clips';
import { anySeed } from './Choose';
import { HearButton, Told, Waves } from './parts';
import { usePlayer } from './sound';

const ASKS: Readonly<Record<Ask, string>> = {
  pace: 'Is the beat slower or faster than 100 a minute?',
  mode: 'Is it in major or in minor?',
  swing: 'Is it straight, or does it swing?',
  busy: 'Is there less going on than in most of your records, or more?',
  bright: 'Does it sound darker than most of your records, or brighter?',
};

const NAMES: Readonly<Record<string, string>> = {
  slower: 'Slower',
  faster: 'Faster',
  major: 'Major',
  minor: 'Minor',
  straight: 'Straight',
  swung: 'It swings',
  calmer: 'Less',
  busier: 'More',
  darker: 'Darker',
  brighter: 'Brighter',
};

/** What the learner said, inside a sentence. */
const SAID: Readonly<Record<string, string>> = {
  major: 'major',
  minor: 'minor',
  straight: 'straight',
  swung: 'swung',
  calmer: 'less than in most',
  busier: 'more than in most',
  darker: 'darker than most',
  brighter: 'brighter than most',
};

type Asked = { song: Opening; turn: Turn };

/** The page of the games with one's own records: a round over kept openings, or all questions about one song. */
export function Own({ songKey }: { songKey: string | undefined }) {
  const verdicts = useDocs<TrackVerdicts>('verdict');
  const [clips, setClips] = useState<readonly Clip[] | null>(null);
  const [round, setRound] = useState<readonly Asked[] | null>(null);
  const [turn, setTurn] = useState(0);
  useEffect(() => void allClips().then(setClips), []);
  useEffect(() => {
    if (!verdicts || !clips) return;
    const all = measured(verdicts.map((one) => one.data));
    const song = all.find((one) => one.key === songKey);
    if (songKey) return setRound(song ? turnsFor(song, all).map((t) => ({ song, turn: t })) : []);
    const kept = all.filter((one) => clips.some((clip) => clip.key === one.key));
    setRound(ownRound(kept, all, dice(anySeed())));
    // What is answered meanwhile changes nothing about the round in hand.
  }, [verdicts === null, clips, songKey, turn]);

  return (
    <main class="page" data-testid="ear-own">
      <PageTop
        title={songKey && round?.[0] ? round[0].song.title : 'Your own records'}
        label="Ear games"
        above="ear"
        brief
      />
      {round?.length === 0 && (
        <div class="card" data-testid="nothing-to-ask">
          <p>
            {songKey
              ? 'The app has not listened along with this song yet, so it has nothing to set your answers beside.'
              : 'No opening of a record is kept on this device yet.'}
          </p>
          <div class="row">
            <a class="button primary" href={href('listen')}>
              {nameOf('listen')}
            </a>
            <a class="button" {...backTo(stepBack('ear'))}>
              Back
            </a>
          </div>
        </div>
      )}
      {round && round.length > 0 && clips && (
        <Game
          key={turn}
          round={round}
          clips={clips}
          onAgain={songKey ? undefined : () => setTurn(turn + 1)}
        />
      )}
    </main>
  );
}

type Phase = 'put' | 'ask' | 'tap' | 'told' | 'end';

function Game(props: {
  round: readonly Asked[];
  clips: readonly Clip[];
  onAgain: (() => void) | undefined;
}) {
  const { round, clips } = props;
  const player = usePlayer();
  const [at, setAt] = useState(0);
  const { song, turn } = round[at]!;
  const clip = clips.find((one) => one.key === song.key);
  const [phase, setPhase] = useState<Phase>(clip ? 'ask' : 'put');
  const [said, setSaid] = useState('');
  /** What the answer was set beside. */
  const [beside, setBeside] = useState('');
  const [bpm, setBpm] = useState<number | null>(null);
  const [count, setCount] = useState(0);
  const [given, setGiven] = useState<readonly OwnAnswer[]>([]);
  const [isOn, setOn] = useState(false);
  const opening = useRef<Playing | null>(null);
  /** Counts the starts, so that a recording that was still loading does not begin after a later one. */
  const starts = useRef(0);
  const times = useRef<number[]>([]);
  const main = useRef<HTMLButtonElement>(null);

  const hush = () => {
    starts.current += 1;
    opening.current?.stop();
    opening.current = null;
    setOn(false);
  };
  const hearIt = async () => {
    if (!clip) return;
    player.stop();
    hush();
    const mine = starts.current;
    setOn(true);
    const sound = await store.getBlob(clip.id);
    if (!sound || mine !== starts.current) return;
    const playing = await playRecording(sound.blob, () => setOn(false));
    if (mine === starts.current) opening.current = playing;
    else playing.stop();
  };
  const hearPiece = (piece: Piece) => {
    hush();
    void player.play(piece);
  };

  useEffect(() => {
    if (phase === 'ask') void hearIt();
    return hush;
  }, [at]);

  const keep = (answer: string, against: string) => {
    const one: OwnAnswer = {
      day: today(),
      song: song.key,
      ask: turn.ask,
      said: answer,
      beside: against,
    };
    setBeside(against);
    setGiven([...given, one]);
    setPhase('told');
    void record('own-ear', one);
  };

  const answer = (one: string) => {
    if (phase !== 'ask') return;
    setSaid(one);
    if (turn.app !== null) return keep(one, turn.app);
    if (song.tapped !== null) return judgePace(one, song.tapped);
    // Nobody knows the speed yet: the learner's own hand finds it out.
    times.current = [];
    setCount(0);
    setPhase('tap');
    if (clip) void hearIt();
  };
  const judgePace = (one: string, tapped: number) => {
    setBpm(tapped);
    keep(
      one,
      paceSays(one, { bpm: tapped }) === 'border' ? one : tapped > 100 ? 'faster' : 'slower',
    );
  };

  // Attached before the first paint, so that no tap is lost.
  useLayoutEffect(
    () =>
      taps.subscribe((event) => {
        if (phase !== 'tap') return;
        times.current.push(event.t);
        setCount(times.current.length);
        const read = tapTempo(times.current);
        if (times.current.length >= TAPS && read?.steady) judgePace(said, read.bpm);
      }),
    [phase, said, at],
  );
  useLayoutEffect(
    () =>
      listenToKeys((event) => {
        const one = OWN_ANSWERS[turn.ask][Number(event.key) - 1];
        if (one && !event.repeat) answer(one);
      }),
    [phase, at],
  );
  useEffect(() => {
    if (phase === 'told' || phase === 'put') main.current?.focus({ preventScroll: true });
  }, [phase, at]);

  const next = () => {
    player.stop();
    hush();
    if (at + 1 >= round.length) return setPhase('end');
    setSaid('');
    setBpm(null);
    // The next song has an opening that was kept, or it is this one, and the needle is on it.
    setPhase('ask');
    setAt(at + 1);
  };

  if (phase === 'end') {
    const same = given.filter((one) => one.said === one.beside).length;
    return (
      <div class="card" data-testid="own-end">
        <h2>
          {same} of {given.length} the same
        </h2>
        <p>
          {same === given.length
            ? 'You and the app heard the same in every question. What you can hear and name, you can look for in other music.'
            : 'Where you and the app differ, neither has the last word. Hear those openings again on another day, with your answer in mind.'}
        </p>
        <Agreed />
        <div class="row">
          {props.onAgain && (
            <button type="button" class="primary" onClick={props.onAgain} data-testid="again">
              Another round
            </button>
          )}
          <a class="button" {...backTo(stepBack('ear'))}>
            Back
          </a>
        </div>
      </div>
    );
  }

  return (
    <div
      class="drill ear"
      data-testid="own-game"
      data-phase={phase}
      data-ask={turn.ask}
      data-song={song.key}
      data-turn={at + 1}
      data-same={phase === 'told' ? (said === beside ? 'yes' : 'no') : undefined}
    >
      <p class="small muted">
        {at + 1} of {round.length}
        {/* Whose opening it is gives nothing away, and an ear likes to know what it is listening to. */}
        : “{song.title}”{song.artist ? `, ${song.artist}` : ''}
      </p>
      {phase === 'put' ? (
        <>
          <p class="prompt">Put the record on.</p>
          <p class="left">
            You will be asked {round.length === 1 ? 'one question' : `${round.length} questions`}{' '}
            about how it begins. Set the needle back as often as you like.
          </p>
          <button
            type="button"
            class="primary big"
            ref={main}
            onClick={() => setPhase('ask')}
            data-testid="it-plays"
          >
            It is playing
          </button>
        </>
      ) : (
        <>
          <p class="prompt">{ASKS[turn.ask]}</p>
          {clip && (
            <button
              type="button"
              class={`ear-hear${isOn ? ' on' : ''}`}
              onClick={() => void hearIt()}
              data-testid="hear"
            >
              <Waves />
              {isOn ? 'Listen' : 'Hear the opening'}
            </button>
          )}
          <div class="answers two">
            {OWN_ANSWERS[turn.ask].map((one) => (
              <button
                type="button"
                class={`choice wide${one === said ? ' picked' : ''}`}
                aria-pressed={one === said}
                disabled={phase !== 'ask'}
                onClick={() => answer(one)}
                data-testid={`answer-${one}`}
              >
                {NAMES[one]}
              </button>
            ))}
          </div>
        </>
      )}
      {phase === 'tap' && (
        <>
          <p role="status" data-testid="tap-status">
            {count === 0
              ? 'Now find out: tap along with the beat.'
              : count < TAPS
                ? `Good. ${TAPS - count} more.`
                : 'A little more evenly, and it can be read.'}
          </p>
          <TapPad />
        </>
      )}
      {phase === 'told' && (
        <Told testId="own-told">
          <Beside turn={turn} said={said} bpm={bpm} />
          <Settle turn={turn} hear={hearPiece} />
          <button type="button" class="primary" ref={main} onClick={next} data-testid="go-on">
            {at + 1 < round.length ? 'Next question' : 'Finish'}
          </button>
        </Told>
      )}
    </div>
  );
}

/** The answer beside what was measured, and how far that can be believed. */
function Beside(props: { turn: Turn; said: string; bpm: number | null }) {
  const { turn, said, bpm } = props;
  if (turn.ask === 'pace' && bpm !== null) {
    const is = paceSays(said, { bpm });
    return (
      <p>
        By your taps it goes at <strong>{Math.round(bpm)}</strong>, {paceWord(bpm)}.{' '}
        {is === 'border'
          ? 'That is so near to 100 that either answer will do.'
          : is === 'right'
            ? `So it is ${said} than 100, as you said.`
            : `So it is ${said === 'faster' ? 'slower' : 'faster'} than 100. If you felt every other beat this time, your first answer was as good.`}
      </p>
    );
  }
  const isSame = said === turn.app;
  const trust =
    turn.trust === null
      ? ''
      : turn.trust >= 90
        ? ` On made-up records it was right in ${turn.trust} of 100 such cases.`
        : ` It is not sure: on made-up records it was right in ${turn.trust} of 100 such cases.`;
  return (
    <p>
      {isSame ? (
        <>
          You and the app say the same: <strong>{SAID[said]}</strong>.
        </>
      ) : (
        <>
          You say {SAID[said]}, the app says <strong>{SAID[turn.app!]}</strong>.
        </>
      )}
      {trust}
      {turn.ask === 'busy' &&
        ` It counted ${turn.value!.toFixed(1)} notes and hits a second, and ${turn.middle!.toFixed(1)} in the middle one of your other records.`}
      {turn.ask === 'bright' &&
        ` The balance point of this opening lies at ${Math.round(turn.value! / 10) * 10} Hz, and at ${Math.round(turn.middle! / 10) * 10} Hz in the middle one of your other records.`}
    </p>
  );
}

/** Something to hold beside the record, so that the ear decides and not a number. */
function Settle(props: { turn: Turn; hear: (piece: Piece) => void }) {
  const { turn, hear } = props;
  if (turn.ask === 'mode' && turn.home !== undefined) {
    const low = 55 + ((turn.home - 55 + 120) % 12);
    const chord = (third: number): Piece => [
      { at: 0, dur: 0.4, midi: low },
      { at: 0.4, dur: 0.4, midi: low + third },
      { at: 0.8, dur: 0.4, midi: low + 7 },
      { at: 1.2, dur: 1.5, midi: [low, low + third, low + 7] },
    ];
    return (
      <>
        <p class="small muted">
          The home note it found is {homeName(turn.home)}. Hear both chords on it, then the opening
          again: one of them belongs to it.
        </p>
        <div class="row">
          <HearButton testId="settle-major" onClick={() => hear(chord(4))}>
            Major
          </HearButton>
          <HearButton testId="settle-minor" onClick={() => hear(chord(3))}>
            Minor
          </HearButton>
        </div>
      </>
    );
  }
  if (turn.ask === 'swing') {
    const sample = (kind: string) =>
      hear(gameFor({ game: 'swing' })!.make(1, kind, dice(anySeed())).piece);
    return (
      <div class="row">
        {(['straight', 'swung'] as const).map((kind) => (
          <HearButton testId={`settle-${kind}`} onClick={() => sample(kind)}>
            Something {kind}
          </HearButton>
        ))}
      </div>
    );
  }
  return null;
}

/** How often the learner and the app have heard the same lately. */
export function Agreed() {
  const { of, same } = agreement(learner().ownEar);
  if (of < 5) return null;
  return (
    <p class="small muted" data-testid="agreed" data-same={same} data-of={of}>
      In your last {of} answers about your own records you and the app said the same {same} times.
    </p>
  );
}
