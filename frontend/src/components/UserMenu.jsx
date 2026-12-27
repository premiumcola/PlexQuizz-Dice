import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { LogOut, Settings as SettingsIcon, UserRound } from 'lucide-react';
import PlexLoginButton from './PlexLoginButton';
import { Avatar } from '../pages/Stats/parts';
import { useAuth } from '../auth';
import { navigate } from '../router';

const ITEM = 'w-full min-h-[48px] px-4 rounded-2xl flex items-center gap-3 font-semibold text-zinc-100 active:bg-white/10 lg:hover:bg-white/10 transition-colors';

// The profile picture at the top right, as in the Plex app: who is signed in, the way to the
// settings (owner only) and the sign-out. The menu lives in <body>, above every page layer.
export default function UserMenu() {
  const { user, loading, canManage, setUser, logout } = useAuth();
  const [place, setPlace] = useState(null);
  const button = useRef(null);
  const close = () => setPlace(null);

  useEffect(() => {
    if (!place) return undefined;
    const onKey = (e) => {
      if (e.key !== 'Escape') return;
      close();
      button.current?.focus();
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('resize', close);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', close);
    };
  }, [place]);

  const open = () => {
    const box = button.current.getBoundingClientRect();
    setPlace({ top: box.bottom + 8, right: document.documentElement.clientWidth - box.right });
  };

  return (
    <>
      <button
        ref={button}
        type="button"
        onClick={open}
        aria-label={user ? `Profil von ${user.name}` : 'Anmelden'}
        aria-expanded={Boolean(place)}
        className="shrink-0 w-11 h-11 rounded-full active:scale-95 transition-transform"
      >
        {user
          ? <Avatar user={user} className="w-11 h-11" />
          : <span className="w-11 h-11 rounded-full bg-zinc-800 text-zinc-300 flex items-center justify-center"><UserRound className="w-6 h-6" /></span>}
      </button>
      {place && createPortal(
        <>
          <button type="button" aria-label="Menü schließen" onClick={close} className="fixed inset-0 z-[70] bg-black/50" />
          <div role="dialog" aria-label="Profil" className="fixed z-[71] w-64 p-2 rounded-3xl bg-zinc-800 text-zinc-100 shadow-2xl shadow-black/60" style={place}>
            {user && (
              <div className="flex items-center gap-3 px-3 py-3">
                <Avatar user={user} className="w-12 h-12" />
                <span className="min-w-0 truncate text-lg font-bold">{user.name}</span>
              </div>
            )}
            {!user && !loading && <div className="px-2 py-4 text-center"><PlexLoginButton onLogin={setUser} /></div>}
            {canManage && (
              <button type="button" className={ITEM} onClick={() => { close(); navigate('/settings'); }}>
                <SettingsIcon className="w-5 h-5 text-zinc-400" /> Einstellungen
              </button>
            )}
            {user && (
              <button type="button" className={ITEM} onClick={() => { close(); logout(); }}>
                <LogOut className="w-5 h-5 text-zinc-400" /> Abmelden
              </button>
            )}
          </div>
        </>,
        document.body,
      )}
    </>
  );
}
