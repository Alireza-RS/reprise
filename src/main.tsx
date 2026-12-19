import { render } from 'preact';
import { APP_NAME, APP_TAGLINE, APP_VERSION } from './app/brand';
import { initPwa } from './app/pwa';
import './styles/base.css';

function Shell() {
  return (
    <main class="boot">
      <img src="./icons/icon.svg" alt="" width="96" height="96" />
      <h1>{APP_NAME}</h1>
      <p>{APP_TAGLINE}</p>
      <p class="muted" data-testid="build-note">
        This app is being built. Version {APP_VERSION}.
      </p>
    </main>
  );
}

document.title = APP_NAME;
initPwa();
render(<Shell />, document.getElementById('app')!);
