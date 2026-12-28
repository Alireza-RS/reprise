// The licences of other people's work, as a screen: a plugin has no web address to link their files at.

import nastaliq from '../../public/licences/avaz-nastaliq-OFL.txt?raw';
import zar from '../../public/licences/avaz-zar-OFL.txt?raw';
import cormorant from '../../public/licences/cormorant-garamond-OFL.txt?raw';
import dmMono from '../../public/licences/dm-mono-OFL.txt?raw';
import playfair from '../../public/licences/playfair-display-OFL.txt?raw';

import { registerScreen } from '../screens/registry';
import { PageTop } from '../ui/PageTop';

/** The build puts the list here once the finished file shows whose code is in it (vite.obsidian.config.ts). */
const THIRD_PARTY = '%%THIRD-PARTY-LICENCES%%';

const TEXTS: Record<string, { title: string; text: string }> = {
  'third-party': { title: 'Parts written by other people', text: THIRD_PARTY },
  'cormorant-garamond-OFL': { title: 'Cormorant Garamond', text: cormorant },
  'playfair-display-OFL': { title: 'Playfair Display', text: playfair },
  'dm-mono-OFL': { title: 'DM Mono', text: dmMono },
  'avaz-nastaliq-OFL': { title: 'IranNastaliq', text: nastaliq },
  'avaz-zar-OFL': { title: 'IRZar', text: zar },
};

function LicenceScreen({ args }: { args: string[] }) {
  const found = TEXTS[args[0] ?? ''] ?? TEXTS['third-party']!;
  return (
    <main class="page wide" data-testid="licence">
      <PageTop title={found.title} above="about" />
      <pre class="licence">{found.text}</pre>
    </main>
  );
}

registerScreen('licences', LicenceScreen, 'Licence');
