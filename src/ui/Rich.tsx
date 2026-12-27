/** Text in which *stars* mark a stressed word. */
export function Rich(props: { text: string }) {
  return <>{props.text.split('*').map((part, i) => (i % 2 === 1 ? <em>{part}</em> : part))}</>;
}
