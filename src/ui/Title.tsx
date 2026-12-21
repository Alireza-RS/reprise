/**
 * A heading's words with the last one marked as the stressed word, so that a
 * look can set it apart: the Folio looks print it in italic gold, the plain
 * looks leave it as it is.
 */
export function Stressed(props: { text: string }) {
  const text = props.text.trim();
  const cut = text.lastIndexOf(' ');
  return (
    <>
      {cut < 0 ? '' : text.slice(0, cut + 1)}
      <em>{cut < 0 ? text : text.slice(cut + 1)}</em>
    </>
  );
}

/** The title of a page. It is one ordinary heading, whatever the look does with its last word. */
export function Title(props: { text: string }) {
  return (
    <h1>
      <Stressed text={props.text} />
    </h1>
  );
}
