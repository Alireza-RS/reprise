// What meets somebody who comes to the pages of avaz: a singer they know of, at a
// moment that stays with whoever hears it. Nothing is asked of YouTube before the
// press. Then its own player plays the film from that moment on.

import { useSignalEffect } from '@preact/signals';
import { useRef } from 'preact/hooks';
import { clock, type Both } from '../../app/farsi';
import { filmPage } from '../../app/host';
import { showWhole } from '../../app/scroll';
import { now, pause } from '../../app/player';
import { useSwitch } from '../../ui/demos/kit';
import { Beyt, Lines, Named, spoken } from '../../ui/farsi';
import { useLeft } from '../../ui/Fold';
import { Nastaliq } from '../../ui/Nastaliq';
import { ToLesson } from './Course';
import { MOMENTS, ownPage, type Moment } from './famous';
import { minutes } from './words';

/** What a frame of Obsidian's own may do for a film in a note, and no more: it cannot take the whole page away. */
const MAY =
  'allow-forms allow-modals allow-popups allow-popups-to-escape-sandbox allow-presentation allow-same-origin allow-scripts';

const nameOf = ({ who, what }: Moment): Both => [`${who[0]}: ${what[0]}`, `${who[1]}: ${what[1]}`];

export function Moments() {
  const [chosen, choose] = useLeft('moment', 0);
  // (It ends when something else on the page is to be heard.)
  const [isOn, turn, off] = useSwitch();
  const screen = useRef<HTMLDivElement>(null);
  const one = MOMENTS[chosen] ?? MOMENTS[0];
  // Nor are the film and a song in the bar of the page heard together.
  useSignalEffect(() => {
    if (now.value && !now.value.isPaused) off();
  });
  const show = (which: number) => {
    pause();
    choose(which);
    if (!isOn) turn();
    if (screen.current) showWhole(screen.current);
  };
  return (
    <section class="great" data-testid="great">
      <h2>
        <Named of={['لحظه‌های ماندگار', 'Unforgettable moments']} />
      </h2>
      <div class="screen" ref={screen} data-testid="screen">
        {isOn ? (
          <iframe
            key={one.film}
            src={filmPage(one.film, one.from)}
            title={spoken(nameOf(one))}
            sandbox={MAY}
            allow="autoplay; encrypted-media; fullscreen; picture-in-picture"
            // (YouTube shows a film only where it is told which site asks for it: the site, and not which page of it.)
            referrerpolicy="strict-origin-when-cross-origin"
            allowFullScreen
            data-testid="film"
          />
        ) : (
          <button type="button" onClick={() => show(chosen)} data-testid="show">
            <span class="nastaliq">
              <Nastaliq text={one.who[0]} />
            </span>
            <span class="fa">{one.what[0]}</span>
            <span class="cap" lang="en" dir="ltr">
              {nameOf(one)[1]}
            </span>
            <span class="from">
              <Named
                of={
                  one.from
                    ? [`از ${clock(one.from)} پخشش کن`, `Play it from ${minutes(one.from)}`]
                    : ['از اول پخشش کن', 'Play it from the beginning']
                }
              />
            </span>
          </button>
        )}
      </div>
      <div class="under-screen">
        {isOn && <Named of={nameOf(one)} />}
        <a href={ownPage(one)} target="_blank" rel="noopener noreferrer" data-testid="own-page">
          <Named of={['صفحه خود ویدیو', 'The film on its own page']} />
        </a>
      </div>
      <Lines of={one.says} />
      {one.poem && <Beyt of={one.poem} />}
      <div class="asks" data-testid="asks">
        <h3>
          <Named of={['با این سؤال گوش کن', 'Listen with this question']} />
        </h3>
        <Lines of={one.asks} />
        <ToLesson id={one.lesson} />
      </div>
      <ul class="singers">
        {MOMENTS.map((it, k) => (
          <li key={it.film}>
            <button
              type="button"
              class={k === chosen ? 'here' : ''}
              aria-current={k === chosen ? 'true' : undefined}
              onClick={() => show(k)}
              data-testid={`moment-${k + 1}`}
            >
              <span class="nastaliq">
                <Nastaliq text={it.who[0]} />
              </span>
              <span class="fa">{it.what[0]}</span>
              <span class="cap" lang="en" dir="ltr">
                {nameOf(it)[1]}
              </span>
              <span class="at">{it.from ? clock(it.from) : 'از اول'}</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
