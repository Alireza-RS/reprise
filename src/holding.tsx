import { render } from 'preact';
import { APP_NAME, APP_TAGLINE, APP_VERSION } from './app/brand';
import './styles/base.css';

/** What the public link shows while the app is being built: nothing to try yet. */
function Holding() {
  return (
    <main class="boot" data-testid="holding">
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
render(<Holding />, document.getElementById('app')!);
