import { useEffect } from 'react';

// Keep the screen on while mounted. The browser drops the lock whenever the page is hidden → take it
// again.
export function useWakeLock() {
  useEffect(() => {
    let lock = null;
    let alive = true;
    const acquire = async () => {
      if (document.visibilityState !== 'visible') return;
      try {
        lock = await navigator.wakeLock.request('screen');
        if (!alive) await lock.release();
      } catch {
        /* unsupported or denied */
      }
    };
    acquire();
    document.addEventListener('visibilitychange', acquire);
    return () => {
      alive = false;
      document.removeEventListener('visibilitychange', acquire);
      lock?.release().catch(() => {});
    };
  }, []);
}
