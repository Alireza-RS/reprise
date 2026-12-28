// What can be told of a whole avaz once all of its breaths lie side by side:
// how each of them comes to its end, how high each of them climbs, and which
// notes the singer has shown so far.

import { useMemo, useState } from 'preact/hooks';
import { digits, type Both } from '../../app/farsi';
import { rungAt, type Rung } from '../../engine/solo/heights';
import { homecomingIn, topOf } from '../../engine/solo/places';
import type { Span } from '../../engine/solo/phrases';
import { Choice } from '../../ui/demos/kit';
import { Lines, Named, spoken } from '../../ui/farsi';
import { BreathRows, breathsOfTake, ENDS_AT_HOME } from './Breaths';
import type { Daramad } from './daramad';
import { sungOn } from './keep';
import { Ladder } from './Ladder';
import { Fetched, Listen, Missing } from './Passage';
import { useLatest, useSounding } from './sounding';
import { useTake, type Take } from './takes';
import { keysIn } from './words';

const breathsIn = (take: Take | undefined) => (take ? breathsOfTake(take) : []);

/** Every breath of an opening, or its first ones, and all of them in a row. */
export function AllBreaths({ of, count }: { of: Daramad; count?: number }) {
  const { take } = useTake(of);
  const voice = useSounding();
  const breaths = useMemo(() => breathsIn(take).slice(0, count), [take]);
  const passed = useLatest(
    voice,
    useMemo(() => breaths.map(({ span }) => span[0]), [breaths]),
  );
  const isAll = voice.on === 'all';
  const end = breaths.at(-1)?.span[1];
  return (
    <>
      {take && (
        <BreathRows
          take={take}
          breaths={breaths}
          now={isAll ? passed : Number(voice.on ?? -1)}
          voice={voice}
          onPress={(k) =>
            voice.on === String(k) ? voice.stop() : voice.play(String(k), of, breaths[k]!.span)
          }
        />
      )}
      <Listen
        isOn={isAll}
        says={['همه‌ش رو گوش کن', 'Hear all of it']}
        onClick={() =>
          isAll
            ? voice.stop()
            : voice.play('all', of, (all) => [
                0,
                end ?? breathsOfTake(all).slice(0, count).at(-1)!.span[1],
              ])
        }
      />
      <Missing of={voice} />
      <Fetched all={[of]} />
    </>
  );
}

/** How its breaths come home, one after the other: the last step of each that ends on the home note. */
export function Endings({ of }: { of: Daramad }) {
  const { take } = useTake(of);
  const voice = useSounding();
  const breaths = useMemo(() => breathsIn(take), [take]);
  const endings = useMemo(
    () => breaths.map((one) => (take ? homecomingIn(one, take.known.home) : null)),
    [breaths],
  );
  const now = voice.on === null ? -1 : Number(voice.on);
  /** Sounds one of them, and those after it if it is one of a row. */
  const hear = (k: number, isRow: boolean) => {
    const next = endings.findIndex((one, i) => i > k && one !== null);
    const span = endings[k] ?? breaths[k]!.span;
    const then = isRow && next > 0 ? () => hear(next, true) : undefined;
    voice.play(String(k), of, span, then ? { then } : {});
  };
  return (
    <>
      {take && (
        <BreathRows
          take={take}
          breaths={breaths}
          now={now}
          voice={voice}
          onPress={(k) => (k === now ? voice.stop() : hear(k, false))}
          marked={(_, k) => endings[k] !== null}
          says={ENDS_AT_HOME}
        />
      )}
      <Listen
        isOn={voice.on !== null}
        {...(take
          ? { says: ['آخر جمله‌ها رو پشت سر هم گوش کن', 'Hear the ends of the phrases in a row'] }
          : {})}
        onClick={() =>
          voice.on !== null
            ? voice.stop()
            : take
              ? hear(
                  endings.findIndex((one) => one !== null),
                  true,
                )
              : voice.play('0', of, ({ solo }) => [0, Math.min(10, solo.seconds)])
        }
      />
      <Missing of={voice} />
      <Fetched all={[of]} />
    </>
  );
}

/** How high each breath climbs: a column for each, with the highest note that is held in it. */
export function Tops({ of }: { of: Daramad }) {
  const { take } = useTake(of);
  const voice = useSounding();
  const breaths = useMemo(() => breathsIn(take), [take]);
  const heights = breaths.map((one) => {
    const top = topOf(one);
    return top && take ? Math.round(100 * (top.midi - take.known.home)) : 0;
  });
  const most = Math.max(100, ...heights);
  return (
    <>
      {take && (
        <div class="tops" dir="ltr" data-testid="tops">
          {breaths.map(({ span }, k) => {
            const isOn = voice.on === String(k);
            const keys = keysIn(heights[k]!);
            return (
              <button
                key={k}
                type="button"
                class={`top${isOn ? ' on' : ''}`}
                aria-pressed={isOn}
                aria-label={spoken([
                  `نفس ${digits(k + 1)}: تا ${digits(keys)} کلید پیانو بالاتر از نت اصلی`,
                  `Breath ${k + 1}: up to ${keys} piano keys above the home note`,
                ])}
                style={{ '--high': Math.max(0, heights[k]!) / most }}
                onClick={() => (isOn ? voice.stop() : voice.play(String(k), of, span))}
                data-testid={`top-${k + 1}`}
              >
                <span class="top-keys">{keys > 0.4 ? digits(keys) : ''}</span>
                <i />
                <span class="top-number">{digits(k + 1)}</span>
              </button>
            );
          })}
        </div>
      )}
      {!take && (
        <Listen
          isOn={voice.on !== null}
          onClick={() =>
            voice.on === null
              ? voice.play('0', of, (all) => breathsOfTake(all)[0]!.span)
              : voice.stop()
          }
        />
      )}
      <Missing of={voice} />
      <Fetched all={[of]} />
    </>
  );
}

// ---- the notes of a singer ------------------------------------------------------------------

const TOUCH: Both = [
  'روی هر نت بزن تا از خود خواننده بشنوی. کلیدهای پیانو کنارشه.',
  'Press a note to hear it from the singer. Beside it are the keys of a piano.',
];
const singOf =
  ({ id, solo, known }: Take) =>
  (rung: Rung) =>
    sungOn(id, solo, known, rung);

/** How the notes of an opening arrive: a breath sounds, and then all the notes stand there that were held up to its end. */
export function Arriving({ of, count, reach }: { of: Daramad; count: number; reach: Span }) {
  const { take } = useTake(of);
  const voice = useSounding();
  const [shown, show] = useState(-1);
  const arrived = useMemo(() => {
    if (!take) return [];
    const { rungs } = take.known;
    let before = new Set<number>();
    return breathsOfTake(take)
      .slice(0, count)
      .map(({ notes }) => {
        const all = new Set([...before, ...notes.map(({ midi }) => rungAt(rungs, midi))]);
        const own = { rungs: rungs.filter((_, i) => all.has(i)), before };
        before = all;
        return own;
      });
  }, [take]);
  const hear = (k: number) => {
    show(-1);
    voice.play(String(k), of, (all) => breathsOfTake(all)[k]!.span, { then: () => show(k) });
  };
  const own = arrived[shown];
  return (
    <>
      <div class="row">
        {Array.from({ length: count }, (_, k) => (
          <button
            key={k}
            type="button"
            class={`chip${voice.on === String(k) || (voice.on === null && shown === k) ? ' on' : ''}`}
            aria-pressed={voice.on === String(k)}
            onClick={() => (voice.on === String(k) ? voice.stop() : hear(k))}
            data-testid={`arrive-${k + 1}`}
          >
            <Named of={[`نفس ${digits(k + 1)}`, `Breath ${k + 1}`]} />
          </button>
        ))}
      </div>
      {take && own && (
        <Ladder
          key={shown}
          rungs={own.rungs}
          home={take.known.home}
          moved={0}
          reach={reach}
          marked={(rung) => shown > 0 && !own.before.has(take.known.rungs.indexOf(rung))}
          says={TOUCH}
          sing={singOf(take)}
        />
      )}
      <Missing of={voice} />
      <Fetched all={[of]} />
    </>
  );
}

/** The notes of an opening, or those of two of them in turn, on the same keys. */
export function Notes({ of, reach }: { of: readonly Daramad[]; reach: Span }) {
  const [at, setAt] = useState(0);
  const one = of[at]!;
  const { take } = useTake(one);
  const voice = useSounding();
  const near = take?.known.rungs.filter(({ midi }) => {
    const cents = 100 * (midi - take.known.home);
    return cents > reach[0] - 50 && cents < reach[1] + 50;
  });
  return (
    <>
      {of.length > 1 && (
        <Choice
          label={spoken(['کدوم دستگاه', 'Which dastgah'])}
          options={of.map(({ name }, k) => ({ value: k, label: <Named of={name} /> }))}
          value={at}
          onPick={setAt}
        />
      )}
      {take && near ? (
        <Ladder
          key={one.from}
          rungs={near}
          home={take.known.home}
          moved={0}
          reach={reach}
          says={TOUCH}
          sing={singOf(take)}
        />
      ) : (
        <Listen
          isOn={voice.on !== null}
          onClick={() =>
            voice.on === null
              ? voice.play('0', one, (all) => breathsOfTake(all)[0]!.span)
              : voice.stop()
          }
        />
      )}
      <Fetched all={[one]} />
    </>
  );
}

// ---- all of them ----------------------------------------------------------------------------

/** The beginnings of many openings, to be heard one after the other: each is fetched when it is wanted. */
export function Beginnings(props: { groups: readonly { name: Both; all: readonly Daramad[] }[] }) {
  const voice = useSounding();
  const every = props.groups.flatMap(({ all }) => all);
  const [last, setLast] = useState<Daramad | null>(null);
  return (
    <>
      {props.groups.map(({ name, all }) => (
        <div class="modes" key={name[1]}>
          <p class="head">
            <Named of={name} />
          </p>
          {all.map((one) => {
            const isOn = voice.on === one.from;
            return (
              <button
                key={one.from}
                type="button"
                class={`chip${isOn ? ' on' : ''}`}
                aria-pressed={isOn}
                onClick={() => {
                  setLast(one);
                  if (isOn) voice.stop();
                  else voice.play(one.from, one, (take) => breathsOfTake(take)[0]!.span);
                }}
                data-testid="beginning"
              >
                <Named of={one.name} />
              </button>
            );
          })}
        </div>
      ))}
      <Missing of={voice} />
      {last ? (
        <Fetched all={[last]} />
      ) : (
        <Lines
          class="small muted"
          of={[
            `هر کدوم بار اول دانلود می‌شه: از ${digits(Math.min(...every.map(({ size }) => size)))} تا ${digits(Math.max(...every.map(({ size }) => size)))} MB.`,
            `Each is downloaded the first time: from ${Math.min(...every.map(({ size }) => size))} to ${Math.max(...every.map(({ size }) => size))} MB.`,
          ]}
        />
      )}
    </>
  );
}
