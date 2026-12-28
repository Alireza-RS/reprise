// What is read in Farsi first, with the English under it: the pages of avaz
// and the lessons that belong to it. A part that these share with other pages
// gives its words in both languages. There only the English of them is shown.

import { createContext, type ComponentChildren } from 'preact';
import { useContext } from 'preact/hooks';
import type { Both, Verse } from '../app/farsi';
import { Nastaliq, widthOf } from './Nastaliq';
import { Rich } from './Rich';

const FarsiFirst = createContext(false);

/** Whether Farsi is read first here. */
export const useFarsi = (): boolean => useContext(FarsiFirst);

/** A page that is read in Farsi, or a part of one: it runs from right to left, and so does all that is on it. */
export function InFarsi(props: {
  /** It is a page of its own. */
  isPage?: boolean;
  class?: string;
  children: ComponentChildren;
  [data: `data-${string}`]: string | undefined;
}) {
  const { isPage = false, class: own = '', children, ...data } = props;
  const about = { ...data, lang: 'fa', dir: 'rtl' as const };
  return (
    <FarsiFirst.Provider value={true}>
      {isPage ? (
        <main class={`page in-farsi ${own}`} {...about}>
          {children}
        </main>
      ) : (
        <div class={`in-farsi ${own}`} {...about}>
          {children}
        </div>
      )}
    </FarsiFirst.Provider>
  );
}

/** The same page, or part of one, in Farsi or in English alone, as what is on it was brought. */
export function ReadIn(props: { isFarsi: boolean } & Parameters<typeof InFarsi>[0]) {
  const { isFarsi, ...rest } = props;
  if (isFarsi) return <InFarsi {...rest} />;
  const { isPage = false, class: own = '', children, ...data } = rest;
  return isPage ? (
    <main class={`page ${own}`} {...data}>
      {children}
    </main>
  ) : (
    <div class={own} {...data}>
      {children}
    </div>
  );
}

const ENGLISH = { lang: 'en', dir: 'ltr' } as const;

/** A paragraph. */
export function Lines(props: { of: Both | string; class?: string }) {
  const { of, class: own = '' } = props;
  const isFarsi = useFarsi() && typeof of !== 'string';
  const english = <Rich text={typeof of === 'string' ? of : of[1]} />;
  if (!isFarsi) return <p {...(own ? { class: own } : {})}>{english}</p>;
  return (
    <>
      <p class={`fa ${own}`}>
        <Rich text={of[0]} />
      </p>
      <p class={`en ${own}`} {...ENGLISH}>
        {english}
      </p>
    </>
  );
}

/** A name, on a button or over a part of a page: the English is set small under it. A whole sentence is set to be read. */
export function Named(props: { of: Both | string; isSentence?: boolean }) {
  const { of, isSentence = false } = props;
  const isFarsi = useFarsi() && typeof of !== 'string';
  const english = <Rich text={typeof of === 'string' ? of : of[1]} />;
  if (!isFarsi) return english;
  return (
    <span class="named">
      <span class="fa">
        <Rich text={of[0]} />
      </span>
      <span class={isSentence ? 'en' : 'cap'} {...ENGLISH}>
        {english}
      </span>
    </span>
  );
}

/** What a screen reader says of a drawing or a mark: it may speak either language. */
export const spoken = ([fa, en]: Both): string => `${fa} / ${en}`;
/** The same on a page that may be in English alone. */
export function useSpoken(): (of: Both) => string {
  const isFarsi = useFarsi();
  return (of) => (isFarsi ? spoken(of) : of[1]);
}

/** A line of a poet, as large as there is room for it. */
export function Beyt(props: {
  of: Verse;
  /** Which of its words is being sung, counted from 0. */
  now?: number;
  /** It was said elsewhere on the page what it means, and whose it is. */
  isBare?: boolean;
}) {
  const { now = -1, isBare = false } = props;
  const { halves, en, by } = props.of;
  const wide = halves.map(widthOf);
  const before = halves[0].split(' ').length;
  return (
    <figure class={now < 0 ? 'beyt' : 'beyt sings'} lang="fa" dir="rtl">
      <blockquote style={wide.includes(null) ? {} : { '--half': Math.max(...wide.map(Number)) }}>
        <span>
          <Nastaliq text={halves[0]} now={now} />
        </span>{' '}
        <span>
          <Nastaliq text={halves[1]} now={now - before} />
        </span>
      </blockquote>
      {!isBare && (
        <figcaption>
          <p class="en" {...ENGLISH}>
            {en}
          </p>
          <p class="by">
            <span class="fa">{by[0]}</span>{' '}
            <span class="cap" {...ENGLISH}>
              {by[1]}
            </span>
          </p>
        </figcaption>
      )}
    </figure>
  );
}
