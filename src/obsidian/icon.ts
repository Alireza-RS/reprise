/**
 * The app's mark for the strip on the left, in the 100 by 100 box Obsidian
 * gives an icon: three reviews spaced wider and wider, ending on a note. The
 * shapes are larger than in the logo, because the icon is drawn 18 pixels
 * wide. The dots take the colour of the icons around them; the note is gold
 * (styles.css), so that it can be found among them.
 */
export const RIBBON_ICON = `<g fill="currentColor" stroke="none">
<circle cx="10" cy="87" r="6.5"/><circle cx="29" cy="79" r="8.5"/><circle cx="52" cy="65" r="11"/>
<g class="reprise-gold"><ellipse cx="78" cy="42" rx="18" ry="13" transform="rotate(-22 78 42)"/>
<rect x="87.5" y="1" width="8" height="38" rx="4"/></g></g>`;
