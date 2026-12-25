// The app as a web page of its own.

import { APP_NAME } from './app/brand';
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

document.title = APP_NAME;
initPwa();
mountApp(document.getElementById('app')!, <WebNotices />);
