// The licences of other people's work, as a screen: a plugin has no web address to link their files at.

import cormorant from '../../public/licences/cormorant-garamond-OFL.txt?raw';
import dmMono from '../../public/licences/dm-mono-OFL.txt?raw';
import playfair from '../../public/licences/playfair-display-OFL.txt?raw';
import { href } from '../app/router';
import { registerScreen } from '../screens/registry';
import { Title } from '../ui/Title';

/** The build puts the list here once the finished file shows whose code is in it (vite.obsidian.config.ts). */
const THIRD_PARTY = '%%THIRD-PARTY-LICENCES%%';

const TEXTS: Record<string, { title: string; text: string }> = {
  'third-party': { title: 'Parts written by other people', text: THIRD_PARTY },
  'cormorant-garamond-OFL': { title: 'Cormorant Garamond', text: cormorant },
  'playfair-display-OFL': { title: 'Playfair Display', text: playfair },
  'dm-mono-OFL': { title: 'DM Mono', text: dmMono },
};

registerScreen('licences', ({ args }) => {
  const found = TEXTS[args[0] ?? ''] ?? TEXTS['third-party']!;
  return (
    <main class="page wide" data-testid="licence">
      <div class="topbar">
        <a class="back" href={href('about')} aria-label="Back">
          ←
        </a>
        <Title text={found.title} />
      </div>
      <pre class="licence">{found.text}</pre>
    </main>
  );
});
