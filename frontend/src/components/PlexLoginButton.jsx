import { useEffect, useRef, useState } from 'react';
import { Loader2, LogIn } from 'lucide-react';
import { authCheckPin, authCreatePin } from '../api';

const POLL_INTERVAL = 2000;
const LOGIN_TIMEOUT = 5 * 60 * 1000;

// "Mit Plex anmelden" for everyone: signs a person in to this app. It never touches the server's
// own Plex connection, which only Settings > Plex changes.
export default function PlexLoginButton({ onLogin }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const timer = useRef(null);
  const attempt = useRef(0);
  const popupRef = useRef(null);

  const stop = () => {
    attempt.current += 1;
    clearTimeout(timer.current);
  };
  useEffect(() => stop, []);

  const cancel = () => {
    stop();
    try { popupRef.current?.close(); } catch { /* cross-origin */ }
    setBusy(false);
  };

  const start = async () => {
    stop();
    const mine = attempt.current;
    setError('');
    // Must open inside the click: after an await Safari blocks the window.
    const popup = window.open('about:blank', 'plexlogin', 'width=560,height=720');
    if (!popup) {
      setError('Bitte Popups für diese Seite erlauben');
      return;
    }
    popupRef.current = popup;
    setBusy(true);
    const finish = (message = '') => {
      cancel();
      setError(message);
    };
    try {
      const pin = await authCreatePin();
      if (mine !== attempt.current) return;
      const params = [
        `clientID=${encodeURIComponent(pin.client_id)}`,
        `code=${encodeURIComponent(pin.code)}`,
        `context[device][product]=${encodeURIComponent('Plex Stats, Dice & Quiz')}`,
      ].join('&');
      popup.location.href = `https://app.plex.tv/auth#?${params}`;
      const deadline = Date.now() + LOGIN_TIMEOUT;
      const poll = async () => {
        try {
          const res = await authCheckPin(pin.id);
          if (mine !== attempt.current) return;
          if (res.user) {
            finish();
            onLogin(res.user);
            return;
          }
        } catch (e) {
          if (mine !== attempt.current) return;
          // 4xx is a verdict (no access to this server, expired PIN); anything else may pass.
          if (e.status >= 400 && e.status < 500) {
            finish(e.message);
            return;
          }
        }
        if (Date.now() > deadline) finish('Zeitüberschreitung – bitte erneut versuchen');
        else timer.current = setTimeout(poll, POLL_INTERVAL);
      };
      timer.current = setTimeout(poll, POLL_INTERVAL);
    } catch (e) {
      if (mine === attempt.current) finish(e.message || 'Anmeldung fehlgeschlagen');
    }
  };

  return (
    <div>
      <button type="button" onClick={start} disabled={busy} className="inline-flex items-center gap-2 min-h-[48px] px-6 rounded-2xl bg-amber-400 text-zinc-950 font-bold disabled:opacity-60 active:scale-[0.98] transition-transform">
        {busy ? <Loader2 className="w-5 h-5 animate-spin" /> : <LogIn className="w-5 h-5" />}
        Mit Plex anmelden
      </button>
      {busy && (
        <button type="button" onClick={cancel} className="block mx-auto mt-2 min-h-[44px] px-4 text-sm font-semibold text-zinc-400 active:text-zinc-200">
          Abbrechen
        </button>
      )}
      {error && <p role="alert" className="mt-3 text-sm text-rose-300">{error}</p>}
    </div>
  );
}
