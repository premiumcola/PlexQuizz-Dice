import { useState, useEffect, useCallback } from 'react';
import { BarChart3, Dices, Target, AlertCircle, ArrowLeft, Lock } from 'lucide-react';
import Dice from './pages/Dice';
import Settings from './pages/Settings';
import Stats from './pages/Stats';
import QuizRouter from './pages/Quiz';
import { getSettings } from './api';
import { usePathname, navigate } from './router';
import { homePath } from './home';
import { useAuth } from './auth';
import { Card } from './pages/Stats/parts';
import PlexLoginButton from './components/PlexLoginButton';

const TABS = [
  { id: 'stats', label: 'Stats', icon: BarChart3, path: '/stats' },
  { id: 'dice', label: 'Dice', icon: Dices, path: '/' },
  { id: 'quiz', label: 'Quiz', icon: Target, path: '/quiz/setup' },
];

// Settings sub-sections — driven from the top nav (Settings.jsx no longer renders its own row).
const SETTINGS_TABS = [
  { id: 'allgemein', label: 'Allgemein' },
  { id: 'plex', label: 'Plex' },
  { id: 'dienste', label: 'Dienste' },
  { id: 'bibliotheken', label: 'Bibliotheken' },
  { id: 'quiz', label: 'Quiz' },
  { id: 'ueber', label: 'Über' },
];

function activeTab(pathname) {
  if (pathname.startsWith('/stats')) return 'stats';
  if (pathname.startsWith('/quiz')) return 'quiz';
  if (pathname.startsWith('/settings')) return 'settings';
  return 'dice';
}

function NavItem({ active, onClick, icon: Icon, label, vertical }) {
  const base = vertical
    ? 'flex-1 min-h-[56px] flex flex-col items-center justify-center gap-0.5 rounded-full text-xs font-semibold'
    : 'flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium';
  const activeTone = vertical ? 'bg-white/15 text-[#f5a623]' : 'bg-amber-400 text-zinc-950';
  return (
    <button
      type="button"
      onClick={onClick}
      aria-current={active ? 'page' : undefined}
      className={`${base} ${active ? activeTone : `${vertical ? 'text-zinc-100' : 'text-zinc-400'} active:text-zinc-200`} transition-colors`}
    >
      <Icon className={vertical ? 'w-6 h-6' : 'w-4 h-4'} strokeWidth={2} />
      <span>{label}</span>
    </button>
  );
}

export default function App() {
  const pathname = usePathname();
  const { user, loading: authLoading, canManage, setUser, refresh: refreshAuth } = useAuth();
  const [needSettings, setNeedSettings] = useState(false);
  const [launched, setLaunched] = useState(false);
  // Which settings sub-section is shown — lifted out of Settings.jsx so the top nav drives it.
  const [settingsSection, setSettingsSection] = useState('plex');
  const tab = activeTab(pathname);
  const inSettings = tab === 'settings';
  // "Back" out of the settings bar → return to the main bar (the last content tab).
  const leaveSettings = () => navigate(homePath());
  // Full-screen quiz play (normal + sound/series/mixed): hide the global nav so it never
  // overlaps the 100dvh play screen or clips its top-bar controls. The Auflösung/result pages
  // stay non-immersive (they scroll and keep the nav).
  const immersive = pathname.startsWith('/quiz/play') || pathname.startsWith('/quiz/sound');

  // On first load: to Settings if Plex isn't connected; otherwise honour the
  // start-tab preference when landing on the root.
  useEffect(() => {
    (async () => {
      try {
        const s = await getSettings();
        // Cache the Startseite preference so the logo "home" tap (home.js) resolves the same path.
        try { localStorage.setItem('plexdice:startTab', s?.ui?.start_tab || 'last'); } catch { /* storage unavailable */ }
        if (!(s?.plex?.tokenSet && s?.plex?.url)) {
          setNeedSettings(true);
          if (!window.location.pathname.startsWith('/settings')) navigate('/settings');
          return;
        }
        // A link to one film (/?movie=…) is a destination of its own.
        if (window.location.pathname === '/' && !window.location.search) {
          const dest = homePath();
          if (dest !== '/') navigate(dest, { replace: true });
        }
      } catch {
        setNeedSettings(true);
      } finally {
        setLaunched(true);
      }
    })();
  }, []);

  // Remember the last content tab (once the launch redirect has read the previous one) so "Zuletzt genutzt" can restore it next launch.
  useEffect(() => {
    if (launched && tab !== 'settings') {
      try { localStorage.setItem('plexdice:lastTab', tab); } catch { /* storage unavailable */ }
    }
  }, [tab, launched]);

  const handleNeedSettings = useCallback(() => {
    setNeedSettings(true);
    navigate('/settings');
  }, []);

  let page;
  if (tab === 'settings' && !canManage) {
    page = authLoading ? null : (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 pt-4">
        <Card className="py-12 text-center">
          <Lock className="w-10 h-10 mx-auto mb-5 text-zinc-500" />
          {user
            ? <p className="text-zinc-300">Nur für den Besitzer des Plex-Servers</p>
            : <PlexLoginButton onLogin={setUser} />}
        </Card>
      </div>
    );
  } else if (tab === 'stats') page = <Stats />;
  else if (tab === 'settings') page = <Settings onConnected={() => { setNeedSettings(false); refreshAuth().catch(() => {}); }} section={settingsSection} setSection={setSettingsSection} />;
  else if (tab === 'quiz') page = <QuizRouter pathname={pathname} />;
  else page = <Dice onNeedSettings={handleNeedSettings} />;

  const showBanner = needSettings && tab === 'settings';

  return (
    // Children mount DIRECTLY into #root (index.css: a flex column with the height of the full
    // screen) — no wrapper div, which can fail to fill #root on iOS. <main> is the only scroll area
    // and fills the screen; the mobile bar floats above it, and .nav-space keeps the last content
    // reachable.
    <>
      {/* Status-bar scrim — the STRONG top dark gradient: fully opaque black at the very top
          edge (0%) → an even linear fade to fully transparent exactly at the blue mark, the
          bottom of the Dynamic Island (height = safe-area-inset-top). Nothing renders below
          that mark. Own layer (translateZ) so it never jumps on iOS scroll. */}
      {!immersive && (
        <div
          aria-hidden="true"
          className="fixed top-0 inset-x-0 z-50 pointer-events-none"
          style={{
            height: 'env(safe-area-inset-top)',
            transform: 'translateZ(0)',
            background:
              'linear-gradient(to bottom, '
              + 'rgba(0, 0, 0, 1) 0%, '
              + 'rgba(0, 0, 0, 0) 100%)',
          }}
        />
      )}
      {showBanner && (
        <div className="safe-top shrink-0 z-50 bg-amber-400 text-zinc-950 text-sm font-semibold px-4 py-2 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" /> Bitte zuerst Plex verbinden
        </div>
      )}

      {/* Immersive quiz play locks itself to one 100dvh viewport, so main must NOT scroll there
          (otherwise the app-height overshoot below the dvh cap would add a scrollable strip). */}
      <main className={`flex-1 min-h-0 ${immersive ? 'overflow-hidden' : 'overflow-y-auto nav-space'} ${immersive || showBanner ? '' : 'safe-top'}`}>
        {/* Mobile: the settings sub-sections live in a top bar (the bottom bar keeps the main items).
            Desktop shows them in the morphed top-right nav instead (lg:hidden here). */}
        {inSettings && (
          <div className="lg:hidden max-w-3xl mx-auto px-4 sm:px-6 pt-4">
            <div className="flex items-center gap-1 overflow-x-auto p-1 rounded-2xl bg-zinc-900/60">
              <button
                type="button"
                onClick={leaveSettings}
                aria-label="Zurück"
                className="shrink-0 min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-zinc-400 active:text-zinc-200 transition-colors"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>
              {(canManage ? SETTINGS_TABS : []).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setSettingsSection(t.id)}
                  className={`shrink-0 min-h-[44px] px-4 rounded-xl text-sm font-medium whitespace-nowrap transition-colors ${settingsSection === t.id ? 'bg-amber-400 text-zinc-950' : 'text-zinc-400 active:text-zinc-200'}`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>
        )}
        {page}
      </main>

      {!immersive && (
        <>
          {/* Desktop (lg+): a VERTICAL nav stacked in the very top-right corner — no hairline
              border (depth via the translucent surface + shadow). Only at lg+, where the
              centered content column leaves a clear right gutter, so it never overlaps the
              header or the J1 mini-filters (which live right-aligned inside the column). */}
          <nav
            className="hidden lg:flex lg:flex-col fixed right-4 z-40 gap-1 p-1 rounded-2xl bg-zinc-900/90 backdrop-blur shadow-lg shadow-black/40"
            style={{ top: 'max(1rem, env(safe-area-inset-top))' }}
          >
            {inSettings ? (
              <>
                {/* The same bar, morphed: a back control + the settings sub-sections. */}
                <button
                  type="button"
                  onClick={leaveSettings}
                  className="flex items-center gap-2 px-4 py-2 min-h-[44px] rounded-xl text-sm font-medium text-zinc-400 active:text-zinc-200 transition-colors"
                >
                  <ArrowLeft className="w-4 h-4" /> Zurück
                </button>
                {(canManage ? SETTINGS_TABS : []).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setSettingsSection(t.id)}
                    className={`flex items-center gap-2 px-4 py-2 min-h-[44px] rounded-xl text-sm font-medium transition-colors ${settingsSection === t.id ? 'bg-amber-400 text-zinc-950' : 'text-zinc-400 active:text-zinc-200'}`}
                  >
                    {t.label}
                  </button>
                ))}
              </>
            ) : (
              TABS.map((t) => (
                <NavItem key={t.id} active={tab === t.id} onClick={() => navigate(t.path)} icon={t.icon} label={t.label} />
              ))
            )}
          </nav>

          {/* Mobile: a floating glass bar like the Plex app's. ABSOLUTE inside #root, not fixed: in an
              installed iOS app "fixed" follows the shorter layout viewport and would float too high. */}
          <nav className="floating-nav lg:hidden absolute inset-x-5 z-40 max-w-md mx-auto p-1 rounded-full flex">
            {TABS.map((t) => (
              <NavItem key={t.id} vertical active={tab === t.id} onClick={() => navigate(t.path)} icon={t.icon} label={t.label} />
            ))}
          </nav>
        </>
      )}
    </>
  );
}
