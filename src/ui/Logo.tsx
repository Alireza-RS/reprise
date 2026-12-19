/**
 * The app's mark, drawn in the colours of the current look: three reviews spaced
 * wider and wider, ending on a note. The icon files in public/icons show the
 * same shapes in fixed colours.
 */
export function Logo({ size = 72 }: { size?: number }) {
  return (
    <svg
      class="logo"
      viewBox="60 60 400 380"
      width={size}
      height={Math.round((size * 380) / 400)}
      aria-hidden="true"
    >
      <circle class="logo-dot" cx="94" cy="396" r="20" opacity="0.5" />
      <circle class="logo-dot" cx="158" cy="372" r="25" opacity="0.72" />
      <circle class="logo-dot" cx="254" cy="322" r="32" />
      <ellipse
        class="logo-note"
        cx="384"
        cy="238"
        rx="58"
        ry="43"
        transform="rotate(-22 384 238)"
      />
      <rect class="logo-note" x="422" y="88" width="20" height="146" rx="10" />
    </svg>
  );
}
