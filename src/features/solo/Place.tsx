// Where a recording of the learner's own belongs: a stretch of it, or all of
// it, is put in a dastgah or an avaz, and stands there as one more voice. The
// app does not guess which one that is. The learner hears it, or reads it on
// the record, and says so.

import { useMemo, useState } from 'preact/hooks';
import { clock, digits, type Both } from '../../app/farsi';
import { goBackTo, href } from '../../app/router';
import { solos } from '../../app/state';
import type { Span } from '../../engine/solo/phrases';
import { roomAt, stretchIn, type Stretch } from '../../engine/solo/places';
import type { Solo } from '../../engine/solo/solo';
import { InFarsi, Lines, Named, spoken } from '../../ui/farsi';
import { FarsiTop } from '../../ui/PageTop';
import { AT_ONCE, BreathRows, breathsOfTake, useSome } from './Breaths';
import { AVAZES, choose, DASTGAHS, studied, wholeOf, type Daramad } from './daramad';
import { dropSolo, pageOf, placedFrom, placeSolo } from './keep';
import { useKnown, Waiting } from './known';
import { Listen, Missing } from './Passage';
import { useLatest, useSounding } from './sounding';
import type { Take } from './takes';
import { minutes, NAME } from './words';

/** What this page is called behind the name of a recording, and to somebody who reads it. */
export const WHERE = 'where';
export const WHERE_IS_IT: Both = ['جاش کجاست؟', 'Where does it belong?'];

const soloOf = (id: string): Solo | undefined => solos.value.find((one) => one.id === id)?.solo;

const fromTo = ([from, to]: Span): Both => [
  `از ${clock(from)} تا ${clock(to)}`,
  `from ${minutes(from)} to ${minutes(to)}`,
];

/** The stretches of a recording that have a place, each a button that leads there. */
function InPlace({ id }: { id: string }) {
  return (
    <div class="row" data-testid="in-place">
      {placedFrom(id).map(({ id: its, span, in: where }) => {
        const one = studied(where);
        const [fa, en] = fromTo(span);
        return (
          <a class="button" key={its} href={href(pageOf(its))}>
            {one && <Named of={[`${one.name[0]}، ${fa}`, `${one.name[1]}, ${en}`]} />}
          </a>
        );
      })}
    </div>
  );
}

/** On the page of a recording: where its stretches stand, and the way to give one a place. */
export function ItsPlace({ id }: { id: string }) {
  const isNew = placedFrom(id).length === 0;
  return (
    <section class="card" data-testid="its-place">
      <h2>
        <Named of={WHERE_IS_IT} />
      </h2>
      {isNew ? (
        <Lines
          of={[
            'اگه می‌دونی توی کدوم دستگاه خونده شده، بذارش همون‌جا: همه‌ش رو، یا یه تیکه‌ش رو. اون وقت کنار بقیه صداهای همون دستگاه می‌شنویش.',
            'If you know in which dastgah it is sung, put it there: all of it, or a stretch of it. Then you hear it beside the other voices of that dastgah.',
          ]}
        />
      ) : (
        <InPlace id={id} />
      )}
      <div class="row">
        <a class="button" href={href(`${pageOf(id)}/${WHERE}`)} data-testid="give-place">
          <Named
            of={
              isNew
                ? ['بذارش توی یه دستگاه', 'Put it in a dastgah']
                : ['یه تیکه دیگه‌ش رو هم بذار', 'Put another stretch of it somewhere']
            }
          />
        </a>
      </div>
    </section>
  );
}

/** On the page of such a stretch: what it is from, and the way to change that. */
export function PutHere({ id }: { id: string }) {
  const placed = soloOf(id)?.placed;
  const whole = placed && wholeOf(placed);
  if (!placed || !whole) return null;
  const [fa, en] = fromTo(placed.span);
  return (
    <>
      <Lines
        of={[
          `این رو خودت اینجا گذاشتی: «${whole.title}»، ${fa}.`,
          `You have put this here yourself: “${whole.title}”, ${en}.`,
        ]}
      />
      <div class="row">
        <a class="button" href={href(`${pageOf(id)}/${WHERE}`)} data-testid="change-place">
          <Named of={['جاش رو عوض کن یا درش بیار', 'Move it or take it out']} />
        </a>
        <a class="button" href={href(pageOf(placed.of))} data-testid="to-whole">
          <Named of={['همه این فایل', 'The whole recording']} />
        </a>
      </div>
    </>
  );
}

// ---- the page on which it gets one ---------------------------------------------------------

/** So long a name still stands on a button. */
const LONGEST_NAME = 40;

function Placing({ id, take }: { id: string; take: Take }) {
  const voice = useSounding();
  const breaths = useMemo(() => breathsOfTake(take), [take]);
  const { shown, more } = useSome(breaths);
  const own = soloOf(id)?.placed;
  const others = placedFrom(take.id).filter((one) => one.id !== id);
  const isTaken = breaths.map(({ sung }) =>
    others.some(({ span }) => sung[0] < span[1] && sung[1] > span[0]),
  );
  const [stretch, setStretch] = useState<Stretch | null>(() =>
    own ? stretchIn(breaths, own.span) : roomAt(isTaken.indexOf(false), isTaken),
  );
  const [where, setWhere] = useState<Daramad | undefined>(() => own && studied(own.in));
  const [by, setBy] = useState(own?.by ?? others.at(-1)?.by ?? '');
  /** The breath that was pressed last, counted from 0. */
  const [pressed, setPressed] = useState(-1);
  const begins = useMemo(() => breaths.map(({ span }) => span[0]), [breaths]);
  const passed = useLatest(voice, begins);
  if (!stretch)
    return (
      <section class="card">
        <Lines of={['همه نفس‌هاش دیگه جایی دارن:', 'Every breath of it has a place already:']} />
        <InPlace id={take.id} />
      </section>
    );
  const [first, last] = stretch;
  const isAll = first === 0 && last === breaths.length - 1;
  const span: Span = [breaths[first]!.span[0], breaths[last]!.span[1]];
  const long = span[1] - span[0];
  /** The breath that the two buttons speak of: the one that sounds, or that sounded last. */
  const here = voice.on === 'stretch' ? passed : pressed;
  const room = roomAt(here, isTaken);
  const mark = (to: Stretch) => {
    voice.stop();
    setPressed(here);
    setStretch(to);
  };
  const [fa, en] = fromTo(span);
  const put = async (to: Daramad) => {
    const its = await placeSolo(id, take, { span, in: to.from, by: by.trim() });
    choose({ name: to.name, from: its });
    goBackTo(pageOf(its));
  };
  return (
    <>
      <section class="card">
        <h2>
          <Named of={['۱. کدوم تیکه‌ش؟', '1. Which part of it?']} />
        </h2>
        <Lines
          of={[
            'هر جا خواننده نفس گرفته، خط قطع شده. این فقط علامته: خود فایل بریده نشده. روی یه نفس بزن تا بشنویش، بعد بگو تیکه‌ت با همون شروع بشه یا با همون تموم بشه. اگه چیزی نگی، همه‌ش رو می‌ذاره.',
            'Wherever the singer took a breath, the line is parted. That is only a mark: the file itself is not cut. Press a breath to hear it, then say whether your stretch begins with it or ends with it. If you say nothing, all of it is taken.',
          ]}
        />
        <BreathRows
          take={take}
          breaths={shown}
          now={voice.on === null ? -1 : here}
          voice={voice}
          stretch={stretch}
          onHear={(k, from, isHeld) => {
            setPressed(k);
            voice.play(`breath/${k}`, take, breaths[k]!.span, { from, isHeld });
          }}
        />
        {more}
        <div class="row stretch-heard">
          {(long <= AT_ONCE || voice.on !== null) && (
            <Listen of={voice} isMain={false} hear={() => voice.play('stretch', take, span)} />
          )}
          <div data-testid="stretch">
            <Named
              of={
                isAll
                  ? [
                      `همه‌ش: ${digits(breaths.length)} نفس، ${clock(long)}`,
                      `All of it: ${breaths.length} breaths, ${minutes(long)}`,
                    ]
                  : first === last
                    ? [`نفس ${digits(first + 1)}، ${fa}`, `Breath ${first + 1}, ${en}`]
                    : [
                        `نفس ${digits(first + 1)} تا ${digits(last + 1)}، ${fa}`,
                        `Breaths ${first + 1} to ${last + 1}, ${en}`,
                      ]
              }
            />
          </div>
        </div>
        <div class="row">
          <button
            type="button"
            class="chip"
            disabled={!room}
            onClick={() => room && mark([here, last < here || last > room[1] ? room[1] : last])}
            data-testid="begin-here"
          >
            <Named
              of={
                here < 0
                  ? ['از اینجا', 'From here']
                  : [`با نفس ${digits(here + 1)} شروع بشه`, `Begin with breath ${here + 1}`]
              }
            />
          </button>
          <button
            type="button"
            class="chip"
            disabled={!room}
            onClick={() => room && mark([first > here || first < room[0] ? room[0] : first, here])}
            data-testid="end-here"
          >
            <Named
              of={
                here < 0
                  ? ['تا اینجا', 'Up to here']
                  : [`با نفس ${digits(here + 1)} تموم بشه`, `End with breath ${here + 1}`]
              }
            />
          </button>
          {!isAll && others.length === 0 && (
            <button
              type="button"
              class="chip"
              onClick={() => mark([0, breaths.length - 1])}
              data-testid="take-all"
            >
              <Named of={['همه‌ش', 'All of it']} />
            </button>
          )}
        </div>
        <Missing of={voice} />
        {others.length > 0 && (
          <>
            <Lines
              of={[
                'این تیکه‌هاش دیگه جایی دارن، و هر نفس فقط یه جا می‌ره:',
                'These stretches of it have a place already, and a breath goes to one place only:',
              ]}
            />
            <InPlace id={take.id} />
          </>
        )}
      </section>
      <section class="card">
        <h2>
          <Named of={['۲. کدوم دستگاهه؟', '2. Which dastgah is it?']} />
        </h2>
        <Lines
          of={[
            'معمولا روی خود آلبوم یا توی اسم فایل نوشته. مطمئن نیستی؟ بذارش هر جا که به گوشت نزدیک‌تره. بعدا هم می‌شه جاش رو عوض کرد.',
            'The album or the name of the file usually says so. Not sure? Put it where it sounds closest to you. You can move it later.',
          ]}
        />
        {(
          [
            [DASTGAHS, ['۷ دستگاه', '7 dastgah']],
            [AVAZES, ['۵ آواز: شاخه‌های کوچیک‌تر', '5 avaz: smaller branches of them']],
          ] as const
        ).map(([all, name]) => (
          <div class="modes" role="group" aria-label={name.join(' / ')} key={name[1]}>
            <span class="head">
              <Named of={name} />
            </span>
            {all.map((one) => (
              <button
                type="button"
                class={`chip${one === where ? ' on' : ''}`}
                aria-pressed={one === where}
                key={one.from}
                onClick={() => setWhere(one)}
                data-testid={`put-${one.from}`}
              >
                <Named of={one.name} />
              </button>
            ))}
          </div>
        ))}
      </section>
      <section class="card">
        <h2>
          <Named of={['۳. کی می‌خونه؟', '3. Who sings?']} />
        </h2>
        <Lines
          of={[
            'این اسم روی دکمه صداش نوشته می‌شه.',
            'This name will stand on the button for the voice.',
          ]}
        />
        <input
          type="text"
          class="sung-by"
          dir="auto"
          aria-label={spoken(['اسم خواننده', 'The singer’s name'])}
          value={by}
          maxLength={LONGEST_NAME}
          onInput={({ currentTarget }) => setBy(currentTarget.value)}
          data-testid="sung-by"
        />
        <div class="row">
          <button
            type="button"
            class="primary big"
            disabled={!where}
            onClick={() => where && void put(where)}
            data-testid="put-there"
          >
            <Named
              of={
                !where
                  ? ['اول دستگاهش رو انتخاب کن', 'Choose its dastgah first']
                  : own?.in === where.from
                    ? ['همین‌طوری نگهش دار', 'Keep it like this']
                    : [`بذارش توی ${where.name[0]}`, `Put it in ${where.name[1]}`]
              }
            />
          </button>
          {own && (
            <button
              type="button"
              onClick={() => void dropSolo(id, soloOf(id)!).then(() => goBackTo(pageOf(take.id)))}
              data-testid="take-out"
            >
              <Named of={['از دستگاهش درش بیار', 'Take it out of its dastgah']} />
            </button>
          )}
        </div>
        {where && (
          <Lines
            of={[
              `اون وقت یکی از صداهای ${where.name[0]} می‌شه، با نقشه و جمله‌هاش. خود فایل همین‌جا می‌مونه، و هر وقت خواستی می‌تونی این تیکه رو جابه‌جا کنی یا از اونجا درش بیاری.`,
              `Then it is one of the voices of ${where.name[1]}, with its map and its phrases. The recording itself stays here, and you can move this stretch or take it out again whenever you like.`,
            ]}
          />
        )}
      </section>
    </>
  );
}

export function PlacePage({ id }: { id: string }) {
  const own = soloOf(id);
  const whole = own?.placed?.of ?? id;
  const solo = soloOf(whole);
  const { known, share } = useKnown(whole, solo);
  const take = useMemo(
    () => (solo && known && known !== 'missing' ? { id: whole, solo, known } : null),
    [known],
  );
  return (
    <InFarsi isPage data-testid="place">
      <FarsiTop
        title={WHERE_IS_IT[0]}
        under={[solo?.title ?? NAME[0], WHERE_IS_IT[1]]}
        above={solo ? pageOf(id) : 'avaz'}
      />
      {take ? (
        <Placing id={id} take={take} />
      ) : (
        <Waiting known={solo ? known : 'missing'} share={share} />
      )}
    </InFarsi>
  );
}
