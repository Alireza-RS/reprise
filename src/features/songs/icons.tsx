// The small pictures on the editor's buttons.

const PATHS = {
  undo: 'M9.5 5.5 4.5 10.5l5 5M5 10.5h9a5 5 0 0 1 0 10h-4',
  redo: 'm14.5 5.5 5 5-5 5M19 10.5h-9a5 5 0 0 0 0 10h4',
  play: 'M8 5.5v13l10.5-6.5Z',
  stop: 'M7 7h10v10H7Z',
  takeOut: 'M9 6h11v12H9l-6-6Zm3 3.5 5 5m0-5-5 5',
  back: 'm14.5 5.5-6.5 6.5 6.5 6.5',
  on: 'm9.5 5.5 6.5 6.5-6.5 6.5',
  ear: 'M12 3.5a3 3 0 0 0-3 3v5a3 3 0 0 0 6 0v-5a3 3 0 0 0-3-3ZM5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3',
} as const;

export function Icon({ name }: { name: keyof typeof PATHS }) {
  return (
    <svg class="icon" viewBox="0 0 24 24" aria-hidden="true">
      <path d={PATHS[name]} />
    </svg>
  );
}
