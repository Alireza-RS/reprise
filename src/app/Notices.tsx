import { useEffect } from 'preact/hooks';
import { applyUpdate, offlineReady, updateReady } from './pwa';
import { route } from './router';

/** A passing notice: it leaves by itself after a few seconds. */
function OfflineNotice() {
  useEffect(() => {
    const id = window.setTimeout(() => (offlineReady.value = false), 5000);
    return () => window.clearTimeout(id);
  }, []);
  return (
    <div class="toast" role="status" data-testid="offline-toast">
      Ready to work without a connection.
      <button type="button" onClick={() => (offlineReady.value = false)}>
        Fine
      </button>
    </div>
  );
}

/** What the web page has to say about itself: it now works offline, or a newer version is waiting. */
export function WebNotices() {
  // Notices wait for a calm screen: nothing pops up over a drill.
  const calm = ['', 'roadmap', 'settings', 'about'].includes(route.value.name);
  if (!calm) return null;
  if (updateReady.value)
    return (
      <div class="toast" role="status" data-testid="update-toast">
        A newer version is ready.
        <button type="button" onClick={() => applyUpdate()}>
          Use it now
        </button>
      </div>
    );
  return offlineReady.value ? <OfflineNotice /> : null;
}
