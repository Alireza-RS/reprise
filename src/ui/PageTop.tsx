import { href } from '../app/router';
import { SchemeButton } from './SchemeButton';
import { Title } from './Title';

/** The colour a part of the app has on the home page. Its own pages carry it on. */
export type Tone = 'main' | 'gilt' | 'rust' | 'sage' | 'slate';

/**
 * The top of a page: the way back, and where that leads; the part of the app
 * the page belongs to; its title; and light or dark.
 */
export function PageTop(props: {
  title: string;
  /** The part of the app this page belongs to. */
  label?: string;
  tone?: Tone;
  /** The path the way back leads to, and what is there. The home page unless said otherwise. */
  back?: string;
  backTo?: string;
}) {
  return (
    <header class={`page-top tone-${props.tone ?? 'gilt'}`}>
      <a class="back" href={href(props.back ?? '')} data-testid="page-back">
        <span aria-hidden="true">←</span>
        <span class="back-to">{props.backTo ?? 'Home'}</span>
      </a>
      <div class="page-name">
        {props.label && <p class="label">{props.label}</p>}
        <Title text={props.title} />
      </div>
      <SchemeButton />
    </header>
  );
}
