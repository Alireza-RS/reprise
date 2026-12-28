// Practice for the signs around the notes. A sign is first shown and heard, with
// it and without it. Then it is asked for in three ways that take turns: what
// this sign asks, which sign asks this, and which of the signs is heard. What
// sends whoever plays elsewhere on a page is practised by finding the way.

import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { learner } from '../../app/state';
import { lineWith, lineWithout, signById, type Sign, type WaySign } from '../../content/signs';
import { Outcome } from '../../drills/common';
import type { DrillProps, DrillResult } from '../../drills/types';
import { shuffled } from '../../engine/random';
import { gradeAnswer } from '../../engine/session/grade';
import { Choice, useStage, type Stage } from '../../ui/demos/kit';
import { stopped } from '../../ui/demos/signs';
import { Notation } from '../../ui/Notation';
import { SignButton } from '../../ui/Sign';
import { LineOfNotes } from './Blocks';
import { lineOf, useLine, type Played } from './line';
import { Walk } from './Walk';

type Form = 'meaning' | 'picture' | 'heard';

/** The ways in which a sign can be asked for. */
export const formsOf = ({ near, apart }: Sign): Form[] => [
  'meaning',
  ...(near.length >= 3 ? (['picture'] as const) : []),
  ...(apart ? (['heard'] as const) : []),
];

/** A line with a sign as it sounds. Where the sign stops the clock, it is held for a beat longer. */
export function heardWith(sign: Sign, on: Sign = sign): Played {
  const line = lineOf(lineWith(sign, on.on), sign.who);
  const { at } = on.on;
  return sign.id === 'fermata' && at !== 'all' ? stopped(line, at, line.beats[1]!.at) : line;
}

/** The right one among three others, in an order of its own each time. */
export function optionsFor<T>(right: T, others: readonly T[], seed: number): T[] {
  const three = shuffled(others.length, seed).map((i) => others[i]!);
  const four = [right, ...three.slice(0, 3)];
  return shuffled(four.length, seed + 1).map((i) => four[i]!);
}
const anySeed = () => Math.floor(Math.random() * 2 ** 31);

/** The notes with their sign, and what becomes of them. */
function Shown({ sign, on, line, stage }: { sign: Sign; on?: Sign; line: Played; stage?: Stage }) {
  const abc = lineWith(sign, (on ?? sign).on);
  if (sign.isSilent)
    return (
      <div class="sign-line">
        <Notation abc={abc} label={sign.name} size={1.3} />
      </div>
    );
  return (
    <LineOfNotes
      {...{ abc, line, now: stage?.at ?? -1 }}
      {...(sign.id === 'fermata' ? { own: { beats: 5.2 } } : {})}
      label={`Notes with: ${sign.name}`}
      says={sign.asks}
    />
  );
}

function Teach({ sign, onReady }: { sign: Sign; onReady: () => void }) {
  const [isWith, setIsWith] = useState(true);
  const stage = useStage();
  const { play, stop, isComing } = useLine(stage);
  const line = useMemo(
    () => (isWith ? heardWith(sign) : lineOf(lineWithout(sign), sign.who)),
    [sign, isWith],
  );
  return (
    <div class="drill sign-drill" data-testid="drill-sign" data-phase="teach">
      <p class="prompt" data-testid="teach">
        New: {sign.name}
      </p>
      {!sign.isSilent && (
        <Choice
          label="With the sign or without it"
          options={[
            { value: 'with', label: 'With it' },
            { value: 'without', label: 'Without it' },
          ]}
          value={isWith ? 'with' : 'without'}
          onPick={(next) => {
            stop();
            setIsWith(next === 'with');
          }}
        />
      )}
      {isWith ? (
        <Shown {...{ sign, line, stage }} />
      ) : (
        <LineOfNotes
          {...{ abc: lineWithout(sign), line, now: stage.at }}
          label="The same notes without the sign"
          says="How long each of them sounds"
        />
      )}
      <p>
        <strong>{sign.asks}</strong> <span class="muted">In books: {sign.book}.</span>
      </p>
      <div class="row">
        {!sign.isSilent && (
          <SignButton
            disabled={isComing}
            onClick={() => void play(line, sign.who)}
            sign="play"
            says="Hear it"
            data-testid="hear"
          />
        )}
        <button type="button" class="primary" onClick={onReady} data-testid="try-it">
          Got it, ask me
        </button>
      </div>
    </div>
  );
}

const PROMPTS: Readonly<Record<Form, string>> = {
  meaning: 'What does this sign ask of you?',
  picture: 'Which of the signs asks this?',
  heard: 'Listen. Which of the signs do you hear?',
};

export function ReadSign({ def, fresh, onDone }: DrillProps) {
  const sign = signById(def.params.sign) as Sign;
  const [isTaught, setIsTaught] = useState(!fresh);
  const forms = formsOf(sign);
  const [form, setForm] = useState<Form>(
    () => forms[(learner().get(def.id)?.attempts ?? 0) % forms.length]!,
  );
  const [seed] = useState(anySeed);
  const [picked, setPicked] = useState<string | null>(null);
  const [end, setEnd] = useState<DrillResult | null>(null);
  const began = useRef(performance.now());
  const stage = useStage();
  const { play, stop, isComing } = useLine(stage);
  const line = useMemo(() => heardWith(sign), [sign]);

  const others = ((form === 'heard' && sign.apart) || sign.near).map((id) => signById(id) as Sign);
  const signs = useMemo(() => optionsFor(sign, others, seed), [form, seed]);
  const texts = useMemo(
    () => optionsFor(sign.asks, sign.wrong ?? sign.near.map((id) => signById(id)!.asks), seed),
    [seed],
  );
  const right = form === 'meaning' ? sign.asks : sign.id;
  const options = form === 'meaning' ? texts : signs.map(({ id }) => id);

  useEffect(() => {
    if (!isTaught) return;
    began.current = performance.now();
    if (form === 'heard') void play(line, sign.who);
  }, [isTaught, form]);

  if (!isTaught) return <Teach sign={sign} onReady={() => setIsTaught(true)} />;

  const answer = (said: string) => {
    if (end) return;
    const correct = said === right;
    const ms = performance.now() - began.current;
    setPicked(said);
    setEnd({
      correct,
      grade: gradeAnswer(correct, ms, learner().medianMs('read-sign')),
      ms,
      source: 'screen',
      ...(correct ? {} : { expected: sign.id, got: said }),
    });
    if (!sign.isSilent) void play(line, sign.who);
  };
  /** The other sign that was picked, by its picture or by what it asks. */
  const wrong = [...signs, ...others].find(
    (one) => one.id !== sign.id && (one.id === picked || one.asks === picked),
  );
  const looks = (one: string) =>
    `choice wide${end && one === right ? ' right' : ''}${end && one === picked && one !== right ? ' wrong' : ''}`;
  return (
    <div class="drill sign-drill" data-testid="drill-sign" data-phase={form} data-sign={sign.id}>
      <p class="prompt">{PROMPTS[form]}</p>
      {form === 'meaning' && !end && (
        <div class="sign-line">
          <Notation abc={lineWith(sign)} label={sign.name} size={1.3} />
        </div>
      )}
      {form === 'picture' && <p class="sign-asks">{sign.asks}</p>}
      {form === 'heard' && !end && (
        <SignButton
          disabled={isComing}
          onClick={() => void play(line, sign.who)}
          sign="play"
          says="Hear it again"
          data-testid="hear"
        />
      )}
      <div class={form === 'meaning' ? 'answers' : 'sign-answers'}>
        {options.map((one) => (
          <button
            type="button"
            class={looks(one)}
            disabled={!!end}
            onClick={() => answer(one)}
            data-testid={`answer-${one === right ? 'right' : options.indexOf(one)}`}
          >
            {form === 'meaning' ? (
              one
            ) : (
              <Notation
                abc={lineWith(signById(one) as Sign, sign.on)}
                label={(signById(one) as Sign).name}
                size={1.25}
              />
            )}
          </button>
        ))}
      </div>
      {form === 'heard' && !end && (
        <button
          type="button"
          class="quiet small"
          onClick={() => {
            stop();
            setForm('meaning');
          }}
          data-testid="cannot-listen"
        >
          I can’t listen now
        </button>
      )}
      {end && (
        <Outcome result={end} auto={false} onNext={() => onDone(end)}>
          <p>
            <strong>{sign.name}</strong>, {sign.book}: {sign.asks}
          </p>
          <Shown {...{ sign, line, stage }} />
          {wrong && (
            <p class="small">
              {form === 'meaning'
                ? `What you picked is asked by another sign: ${wrong.name}.`
                : `You took it for: ${wrong.name}. ${wrong.asks}`}
            </p>
          )}
        </Outcome>
      )}
    </div>
  );
}

/** The way through a page with signs that lead elsewhere: every bar is pressed as it comes. */
export function PageWay({ def, fresh, onDone }: DrillProps) {
  const sign = signById(def.params.sign) as WaySign;
  const [isTaught, setIsTaught] = useState(!fresh);
  const [end, setEnd] = useState<DrillResult | null>(null);
  const began = useRef(performance.now());
  const tries = learner().get(def.id)?.attempts ?? 0;
  const [bars] = useState(() => sign.pages[tries % sign.pages.length]!);
  return (
    <div class="drill sign-drill" data-testid="drill-way" data-phase={isTaught ? 'ask' : 'teach'}>
      <p class="prompt" data-testid={isTaught ? 'prompt' : 'teach'}>
        {isTaught ? 'Press the bars in the order in which they are played.' : `New: ${sign.name}`}
      </p>
      {!isTaught && (
        <>
          <p>
            <strong>{sign.asks}</strong>
          </p>
          <Walk key="shown" bars={sign.pages[0]!} canPlay />
          <button
            type="button"
            class="primary"
            onClick={() => {
              began.current = performance.now();
              setIsTaught(true);
            }}
            data-testid="try-it"
          >
            Got it, ask me
          </button>
        </>
      )}
      {isTaught && (
        <Walk
          key="asked"
          bars={bars}
          onEnd={(slips) => {
            const ms = performance.now() - began.current;
            const correct = slips === 0;
            const grade = gradeAnswer(correct, ms, learner().medianMs('page-way'));
            setEnd({ correct, grade, ms, source: 'screen' });
          }}
        />
      )}
      {end && (
        <Outcome result={end} auto={false} onNext={() => onDone(end)}>
          {end.correct
            ? 'The whole way, without a wrong step.'
            : 'There, with a wrong step on the way. This page comes again.'}
        </Outcome>
      )}
    </div>
  );
}
