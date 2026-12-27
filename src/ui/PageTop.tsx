import type { Both } from '../app/farsi';
import { goBackTo, href, trail } from '../app/router';
import { nameOfPage } from '../screens/registry';
import { useFarsi } from './farsi';
import { SettingsButton } from './Gear';
import { SchemeButton } from './SchemeButton';
import { Title } from './Title';

/** The colour a part of the app has on the home page. Its own pages carry it on. */
export type Tone = 'main' | 'gilt' | 'rust' | 'sage' | 'slate';

function House() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M3.2 11.6 12 4l8.8 7.6M5.8 9.6V20h12.4V9.6M10 20v-5.6h4V20" />
    </svg>
  );
}

function ArrowBack() {
  return (
    <svg class="arrow-back" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M20.5 12H4M10.8 5.2 4 12l6.8 6.8" />
    </svg>
  );
}

/**
 * Where one step back leads: to the page the learner came from, which may be
 * the home page. A page that was opened by its address has none before it.
 * Then it is the page it belongs to.
 */
export const stepBack = (above = ''): string => trail.value.at(-1) ?? above;

/** What makes a link go back to a page. A click that asks for something else, such as a new tab, is left to the browser. */
export function backTo(path: string) {
  return {
    href: href(path),
    onClick(event: MouseEvent) {
      if (event.ctrlKey || event.metaKey || event.shiftKey) return;
      event.preventDefault();
      goBackTo(path);
    },
  };
}

/** The two ways out of a page: straight to the home page, and one step back. Where these are the same there is one button. */
function WaysOut({ above }: { above: string | undefined }) {
  const before = stepBack(above);
  const isFarsi = useFarsi();
  return (
    <nav class="ways-out" aria-label="Ways out of this page">
      <a class="back" {...backTo('')} aria-label="Home" title="Home" data-testid="page-home">
        <House />
        {!before && <span class="back-to">{nameOfPage('', isFarsi)}</span>}
      </a>
      {before && (
        <a class="back" {...backTo(before)} title={nameOfPage(before)} data-testid="page-back">
          <ArrowBack />
          <span class="back-to">{nameOfPage(before, isFarsi)}</span>
        </a>
      )}
    </nav>
  );
}

/**
 * The top of a page: the ways out of it; the part of the app the page belongs
 * to; its title; the way to the settings; and light or dark.
 */
export function PageTop(props: {
  title: string;
  /** The part of the app this page belongs to. */
  label?: string;
  tone?: Tone;
  /** The path of the page this one belongs to, where that is not the home page. */
  above?: string;
  /** What is on the page says by itself what it is. On a phone, where that needs the room, the title is left out. */
  brief?: boolean;
  /** The page is the settings. */
  isSettings?: boolean;
}) {
  return (
    <header class={`page-top tone-${props.tone ?? 'gilt'}${props.brief ? ' brief' : ''}`}>
      <div class="page-row">
        <WaysOut above={props.above} />
        <div class="page-corner">
          {!props.isSettings && <SettingsButton />}
          <SchemeButton />
        </div>
        <div class="page-name">
          {props.label && <p class="label">{props.label}</p>}
          <Title text={props.title} />
        </div>
      </div>
    </header>
  );
}

/** The top of a page that is read in Farsi: the same from right to left, and what is said beside the title stands under it. */
export function FarsiTop(props: {
  title: string;
  /** What the title says in English, the part of the app the page belongs to, or where on the page one is. */
  under: Both | string;
  above: string;
}) {
  const { title, under, above } = props;
  const [fa, en] = typeof under === 'string' ? ['', under] : under;
  return (
    <header class="page-top tone-sage">
      <div class="page-row">
        <WaysOut above={above} />
        <div class="page-corner">
          <SettingsButton />
          <SchemeButton />
        </div>
        <div class="page-name">
          <Title text={title} />
          <p>
            {fa && <span class="fa">{fa}</span>}{' '}
            <span class="cap" lang="en" dir="ltr">
              {en}
            </span>
          </p>
        </div>
      </div>
    </header>
  );
}
