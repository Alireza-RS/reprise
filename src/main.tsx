// The app as a web page of its own.

import pianoAt from '../borrowed/piano/piano.flac?url';
import { APP_NAME } from './app/brand';
import { configureHost } from './app/host';
import { WebNotices } from './app/Notices';
import { initPwa } from './app/pwa';
import { mountApp } from './app/start';
import { dropOlder, webFile, webSounds, type WebFiles } from './app/webfiles';
import './styles/fonts.css';
import './styles/page.css';
import './styles/base.css';
import './styles/board.css';
import './styles/songs.css';
import './styles/voice.css';
import './styles/taste.css';
import './styles/ear.css';
import './styles/charts.css';
import './styles/recording.css';
import './styles/hands.css';
import './styles/chords.css';
import './styles/guitar.css';
import './styles/freestyle.css';
import './styles/skills.css';
import './styles/farsi.css';
import './styles/works.css';
import './styles/menu.css';

/** Where each of the other instruments lies beside the page (build/instruments.ts). */
declare const __INSTRUMENTS__: WebFiles;

configureHost({
  // The piano's recordings lie beside the page, and in the copy of the page that a browser keeps.
  piano: async () => (await fetch(pianoAt)).arrayBuffer(),
  // The other instruments lie beside the page too. Each is fetched when a piece first needs it.
  instrument: (name) => webFile(__INSTRUMENTS__, name),
  sounds: webSounds(__INSTRUMENTS__),
});
document.title = APP_NAME;
initPwa();
mountApp(document.getElementById('app')!, <WebNotices />);
void dropOlder(__INSTRUMENTS__).catch(() => undefined);
