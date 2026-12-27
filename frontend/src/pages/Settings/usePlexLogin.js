import { useCallback, useEffect, useRef, useState } from 'react';
import { createPlexPin, checkPlexPin, ensurePlexClientId } from '../../api';

const POLL_INTERVAL = 2000;
const LOGIN_TIMEOUT = 5 * 60 * 1000;

function loginErrorMessage(e) {
  // The backend returns a specific German reason for connection/timeout/HTTP
  // errors; prefer it, then fall back to status-based wording.
  if (e?.detail) return e.detail;
  if (e?.status === 504) return 'Zeitüberschreitung beim Plex-Login';
  if (e?.status === 502) return 'plex.tv nicht erreichbar — DNS-Problem?';
  return e?.message || 'Login fehlgeschlagen';
}

// Plex OAuth PIN login: opens the plex.tv popup and polls the PIN until it is claimed, cancelled or
// timed out. `onSuccess(user)` fires once per completed login.
export function usePlexLogin({ showToast, onSuccess }) {
  const [clientId, setClientId] = useState('');
  const [polling, setPolling] = useState(false);
  const [loginError, setLoginError] = useState('');

  const pollRef = useRef(null);
  const timeoutRef = useRef(null);
  const popupRef = useRef(null);
  const loginRef = useRef(0); // current login attempt; anything older is void

  const stopPolling = useCallback(() => {
    loginRef.current += 1;
    if (pollRef.current) { clearInterval(pollRef.current); pollRef.current = null; }
    if (timeoutRef.current) { clearTimeout(timeoutRef.current); timeoutRef.current = null; }
    setPolling(false);
  }, []);

  const closePopup = () => {
    try { popupRef.current?.close(); } catch { /* cross-origin */ }
    popupRef.current = null;
  };

  // Single failure path for the login flow: stop polling, tear down the
  // "Verbinde mit Plex …" popup (every branch — it must never hang), and surface
  // the reason BOTH as a toast and as a persistent inline message under the button.
  const failLogin = (message) => {
    stopPolling();
    closePopup();
    setLoginError(message);
    showToast('error', message);
  };

  const startLogin = async () => {
    setLoginError('');

    // Open the popup synchronously inside the click handler. Browsers (Safari
    // most strictly) only let window.open bypass the popup blocker when it runs
    // synchronously in a user gesture; any await before it drops that trust and
    // the call silently returns null. So we open about:blank now and navigate it
    // to the real Plex URL once the async PIN request returns.
    const popup = window.open('about:blank', 'plexlogin', 'width=560,height=720');
    if (!popup) {
      failLogin('Popup blockiert. Bitte Popups für diese Seite erlauben und nochmal versuchen.');
      return;
    }
    popupRef.current = popup;
    stopPolling();
    const attempt = loginRef.current;
    const stale = () => attempt !== loginRef.current; // cancelled, restarted or page left
    setPolling(true); // right away, so a second tap can't start a parallel login
    try {
      popup.document.write(
        '<!doctype html><meta charset="utf-8"><title>Plex</title>'
        + '<body style="margin:0;display:flex;align-items:center;justify-content:center;'
        + 'position:fixed;inset:0;background:#09090b;color:#a1a1aa;font:16px system-ui,sans-serif">'
        + 'Verbinde mit Plex …</body>',
      );
    } catch { /* popup already navigated cross-origin */ }

    // settings.json may have lost its client_id (fresh container, corrupt or
    // manual write); an empty clientID makes plex.tv silently reject the auth
    // URL. Make sure the backend has one before we build the URL.
    let id = clientId;
    if (!id) {
      try {
        const res = await ensurePlexClientId();
        if (stale()) return;
        id = res.client_id;
        setClientId(id);
      } catch {
        if (!stale()) failLogin('Backend nicht erreichbar');
        return;
      }
    }

    let pin;
    try {
      pin = await createPlexPin();
    } catch (e) {
      if (!stale()) failLogin(loginErrorMessage(e));
      return;
    }
    if (stale()) return;

    // Past this point any unexpected throw (popup gone, etc.) must still tear the
    // popup down, so the whole tail is guarded by failLogin too.
    try {
      const params = [
        `clientID=${encodeURIComponent(id)}`,
        `code=${encodeURIComponent(pin.code)}`,
        `context[device][product]=${encodeURIComponent(pin.product)}`,
      ].join('&');
      popup.location.href = `https://app.plex.tv/auth#?${params}`;

      pollRef.current = setInterval(async () => {
        try {
          const res = await checkPlexPin(pin.id);
          if (!res.ok || stale()) return;
          stopPolling();
          closePopup();
          onSuccess(res.user);
        } catch {
          /* transient network error — keep polling */
        }
      }, POLL_INTERVAL);

      timeoutRef.current = setTimeout(
        () => failLogin('Zeitüberschreitung – bitte erneut versuchen'),
        LOGIN_TIMEOUT,
      );
    } catch (e) {
      failLogin(loginErrorMessage(e));
    }
  };

  const cancelLogin = () => {
    stopPolling();
    closePopup();
  };

  // Clean up timers on unmount.
  useEffect(() => () => stopPolling(), [stopPolling]);

  return { setClientId, polling, loginError, startLogin, cancelLogin };
}
