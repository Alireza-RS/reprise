import { isFarsi } from '../app/farsi';
import { heightOf, Nastaliq } from './Nastaliq';

/** The last word is the stressed one: what stands before it, and it. */
function parted(title: string): [before: string, last: string] {
  const text = title.trim();
  const cut = text.lastIndexOf(' ') + 1;
  return [text.slice(0, cut), text.slice(cut)];
}

/**
 * A heading's words with the last one marked as the stressed word, so that a
 * look can set it apart: the Folio looks print it in italic gold, the plain
 * looks leave it as it is.
 */
export function Stressed(props: { text: string }) {
  const [before, last] = parted(props.text);
  return (
    <>
      {before}
      <em>{last}</em>
    </>
  );
}

/**
 * The title of a page. It is one ordinary heading, whatever the look does with its last word. A
 * title in Farsi is written in Nastaliq, on every page: a song may have one too.
 */
export function Title(props: { text: string }) {
  if (isFarsi(props.text)) {
    const [before, last] = parted(props.text);
    const high = heightOf(props.text);
    return (
      <h1 class="nastaliq" lang="fa" style={high ? { '--high': high.toFixed(2) } : {}}>
        <span dir="rtl">
          {before && <Nastaliq text={before} />}
          {before && ' '}
          <em>
            <Nastaliq text={last} />
          </em>
        </span>
      </h1>
    );
  }
  // (On a page that runs from right to left its words still run from left to right.)
  return (
    <h1>
      <bdi>
        <Stressed text={props.text} />
      </bdi>
    </h1>
  );
}
