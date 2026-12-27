import { useState, useEffect, useCallback, useRef } from 'react';
import { Loader2, Check, AlertCircle, Settings as SettingsIcon } from 'lucide-react';
import { getSettings } from '../../api';
import { usePlexConnection } from './usePlexConnection';
import GeneralSection from './GeneralSection';
import PlexSection from './PlexSection';
import LibrariesSection from './LibrariesSection';
import QuizSection from './QuizSection';
import ServicesPanel from '../../components/ServicesPanel';
import AboutSection from './AboutSection';

export default function Settings({ onConnected, section = 'plex', setSection }) {
  const [loaded, setLoaded] = useState(false);
  const [ui, setUi] = useState({});
  const [toast, setToast] = useState(null);
  const toastTimer = useRef(null);

  const showToast = useCallback((type, msg) => {
    setToast({ type, msg });
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 3200);
  }, []);

  const copyText = useCallback((text) => {
    if (!navigator.clipboard) { showToast('error', 'Kopieren nicht verfügbar'); return; }
    navigator.clipboard.writeText(text).then(
      () => showToast('success', 'Kopiert'),
      () => showToast('error', 'Kopieren fehlgeschlagen'),
    );
  }, [showToast]);

  const plex = usePlexConnection({ section, setSection, onConnected, showToast });
  const { hydrate } = plex;

  useEffect(() => {
    (async () => {
      try {
        const s = await getSettings();
        hydrate(s.plex || {});
        setUi(s.ui || {});
      } catch {
        /* first run */
      } finally {
        setLoaded(true);
      }
    })();
  }, [hydrate]);

  return (
    <div className="min-h-full bg-zinc-950 text-zinc-100">
      {toast && (
        // Bottom-anchored, centred — never under the notch/Dynamic Island. The offset clears the
        // mobile bottom tab bar (nav height = 54px base + env(safe-area-inset-bottom), App.jsx) plus
        // a 1.25rem gap so it floats just above the bar and the home indicator. z-[60] keeps it over
        // the nav (z-40). On desktop the bottom nav is hidden, so it simply floats near the bottom.
        <div
          className={`fixed left-1/2 -translate-x-1/2 z-[60] px-4 py-2.5 rounded-xl text-sm font-semibold shadow-lg flex items-center gap-2 text-white ${toast.type === 'success' ? 'bg-emerald-500' : 'bg-rose-500'}`}
          style={{ bottom: 'calc(env(safe-area-inset-bottom) + 54px + 1.25rem)' }}
        >
          {toast.type === 'success' ? <Check className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
          {toast.msg}
        </div>
      )}

      <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-[calc(env(safe-area-inset-bottom)+5rem)] lg:pb-12">
        <div className="flex items-center gap-3 mb-5">
          <div className="w-10 h-10 rounded-2xl bg-amber-400 flex items-center justify-center shadow-lg shadow-amber-400/20">
            <SettingsIcon className="w-5 h-5 text-zinc-950" strokeWidth={2.5} />
          </div>
          <h1 className="font-display text-3xl lg:text-4xl tracking-tight">Einstellungen</h1>
        </div>

        {!loaded && (
          <div className="flex items-center gap-2 text-zinc-400 text-sm"><Loader2 className="w-4 h-4 animate-spin" /> Lädt…</div>
        )}

        {loaded && section === 'allgemein' && (
          <GeneralSection ui={ui} setUi={setUi} setSection={setSection} showToast={showToast} />
        )}
        {loaded && section === 'plex' && <PlexSection plex={plex} copyText={copyText} />}
        {loaded && section === 'dienste' && <ServicesPanel />}
        {loaded && section === 'bibliotheken' && <LibrariesSection plex={plex} />}
        {loaded && section === 'quiz' && <QuizSection />}
        {loaded && section === 'ueber' && <AboutSection copyText={copyText} />}
      </div>
    </div>
  );
}
