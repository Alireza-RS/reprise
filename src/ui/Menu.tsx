// The menu: every part of the app by its name, in the order of the home page.
// Beside the page where there is room for it, as a sheet over the page where
// there is not.

import { computed, signal } from '@preact/signals';
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { APP_NAME } from '../app/brand';
import { go, href, route, type Route } from '../app/router';
import { APP_PLACES, doorOf, nameOf, SECTIONS, THE_APP, type Place } from '../content/places';
import { backTo } from './back';
import { useFarsi } from './farsi';
import { Logo } from './Logo';
import { Nastaliq } from './Nastaliq';
import { PlayerBar, useCover } from './PlayerBar';

/** The search for a song: the same box on the home page, in the menu, and on the page of what it finds. */
export function FindBox(props: { isSmall?: boolean; onGone?: () => void }) {
  const { isSmall = false } = props;
  const [words, setWords] = useState('');
  return (
    <form
      class={`find-box${isSmall ? ' is-small' : ''}${route.value.name === 'add' ? ' is-here' : ''}`}
      role="search"
      onSubmit={(event) => {
        event.preventDefault();
        const said = words.trim();
        go(said ? `add/${encodeURIComponent(said)}` : 'add');
        props.onGone?.();
      }}
    >
      <svg class="lens" viewBox="0 0 24 24" aria-hidden="true">
        <path d="M10.5 4a6.5 6.5 0 1 1 0 13 6.5 6.5 0 0 1 0-13ZM15.4 15.4 20.5 20.5" />
      </svg>
      <input
        type="search"
        value={words}
        onInput={(event) => setWords(event.currentTarget.value)}
        placeholder={isSmall ? nameOf('add') : 'Name of a song'}
        aria-label={nameOf('add')}
        autocomplete="off"
        enterkeyhint="search"
        data-testid="find-box"
      />
      {!isSmall && <button type="submit">Find it</button>}
    </form>
  );
}

/** What is done when something in the menu has been pressed: over the page it closes. */
type Gone = { onGone?: (() => void) | undefined };

function Entry({ place, onGone }: { place: Place } & Gone) {
  const isHere = doorOf(route.value) === place.path;
  return (
    <li>
      <a
        href={href(place.path)}
        title={place.says}
        class={place.farsi ? 'is-farsi' : undefined}
        aria-current={isHere ? 'page' : undefined}
        onClick={onGone}
        data-testid={`menu-${place.path}`}
      >
        {place.farsi && (
          <span lang="fa" dir="rtl" class="nastaliq">
            <Nastaliq text={place.farsi} />
          </span>
        )}
        <span>{place.name}</span>
      </a>
    </li>
  );
}

function Lists(props: Gone) {
  return (
    <nav class="menu-lists" aria-label="Everything in the app">
      {SECTIONS.map((section) => (
        <section class={`menu-part tone-${section.tone}`}>
          <h2>{section.name}</h2>
          <ul>
            {section.places.map((place) => (
              <Entry place={place} onGone={props.onGone} />
            ))}
          </ul>
        </section>
      ))}
      <section class="menu-part is-app">
        <h2>{THE_APP}</h2>
        <ul>
          {APP_PLACES.map((place) => (
            <Entry place={place} onGone={props.onGone} />
          ))}
        </ul>
      </section>
    </nav>
  );
}

/** The name of the app leads home from everywhere. */
function Name({ onGone }: Gone) {
  const home = backTo('');
  return (
    <a
      class="menu-name"
      href={home.href}
      onClick={(event) => {
        home.onClick(event);
        onGone?.();
      }}
      title="Home"
      data-testid="menu-home"
    >
      <Logo size={30} />
      <span>{APP_NAME}</span>
    </a>
  );
}

/** Whether the menu stands beside the page now. Then no button is needed that opens it. */
export const isBeside = signal(false);

export function SideMenu() {
  const box = useRef<HTMLElement>(null);
  // Where one is, is to be seen in it, by whatever way one has come.
  const door = doorOf(route.value);
  useLayoutEffect(() => {
    const menu = box.current!;
    const marked = menu.querySelector('[aria-current]')?.getBoundingClientRect();
    const { top, bottom } = menu.getBoundingClientRect();
    if (marked && (marked.top < top || marked.bottom > bottom))
      menu.scrollTop += (marked.top + marked.bottom - top - bottom) / 2;
  }, [door]);
  return (
    <aside class="side-menu" ref={box} data-testid="side-menu">
      <Name />
      <FindBox isSmall />
      <Lists />
    </aside>
  );
}

/** The page it was opened over, and the button that did it. On another page it is closed. */
const opened = signal<{ over: Route; by: HTMLElement } | null>(null);
export const isMenuOpen = computed(() => opened.value?.over === route.value);

function close(): void {
  const by = opened.value?.by;
  opened.value = null;
  // (The button is in reach again once the page has been drawn without the menu.)
  requestAnimationFrame(() => by?.focus({ preventScroll: true }));
}

/** The button that opens it over the page. */
export function MenuButton() {
  return (
    <button
      type="button"
      class="menu-button"
      onClick={(event) => (opened.value = { over: route.value, by: event.currentTarget })}
      aria-haspopup="dialog"
      aria-label="Menu"
      data-testid="open-menu"
    >
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M4 6.5h16M4 12h16M4 17.5h16" />
      </svg>
      {useFarsi() ? 'منو' : 'Menu'}
    </button>
  );
}

/** The menu over the page. The page beneath it is out of reach meanwhile (Frame in app/start.tsx). */
export function MenuSheet() {
  const panel = useRef<HTMLDivElement>(null);
  useCover();
  useLayoutEffect(() => panel.current?.focus({ preventScroll: true }), []);
  return (
    <div
      class="menu-over"
      role="dialog"
      aria-modal="true"
      aria-label="Menu"
      tabIndex={-1}
      ref={panel}
      onKeyDown={(event) => event.key === 'Escape' && close()}
      data-testid="menu"
    >
      <div class="menu-sheet">
        <div class="menu-top">
          <Name onGone={close} />
          <button type="button" onClick={close} data-testid="close-menu">
            Close
          </button>
        </div>
        <FindBox isSmall onGone={close} />
        <Lists onGone={close} />
        <PlayerBar onSheet />
      </div>
    </div>
  );
}
