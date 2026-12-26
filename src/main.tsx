// The app as a web page of its own.

import pianoAt from '../borrowed/piano/piano.mp3?url';
import { APP_NAME } from './app/brand';
import { configureHost } from './app/host';
import { WebNotices } from './app/Notices';
import { initPwa } from './app/pwa';
import { mountApp } from './app/start';
import './styles/fonts.css';
import './styles/page.css';
import './styles/base.css';
import './styles/board.css';
import './styles/songs.css';
import './styles/voice.css';
import './styles/taste.css';
import './styles/ear.css';
import './styles/flow.css';
import './styles/charts.css';
import './styles/recording.css';
import './styles/chords.css';
import './styles/skills.css';

configureHost({
  // The piano's recordings lie beside the page, and in the copy of the page that a browser keeps.
  piano: async () => (await fetch(pianoAt)).arrayBuffer(),
});
document.title = APP_NAME;
initPwa();
mountApp(document.getElementById('app')!, <WebNotices />);
