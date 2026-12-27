import { Database, Trash2 } from 'lucide-react';
import { saveSettings, clearAiCache } from '../../api';
import Toggle from '../../components/Toggle';
import ThemeEnrichmentPanel from '../../components/ThemeEnrichmentPanel';
import SeriesCoveragePanel from '../../components/SeriesCoveragePanel';

// `ui` = the stored ui settings ({start_tab, reduce_motion}), owned by the Settings page.
export default function GeneralSection({ ui, setUi, setSection, showToast }) {
  const startTab = ui.start_tab || 'last';
  const change = (patch) => {
    setUi((prev) => ({ ...prev, ...patch }));
    saveSettings({ ui: patch }).catch(() => {});
  };

  const changeStartTab = (v) => {
    // Keep the home.js cache fresh so the logo "home" tap honours the new choice without a reload.
    try { localStorage.setItem('plexdice:startTab', v); } catch { /* storage unavailable */ }
    change({ start_tab: v });
  };

  const clearAi = async () => {
    try {
      const res = await clearAiCache();
      showToast('success', `AI-Cache geleert (${res.cleared || 0})`);
    } catch {
      showToast('error', 'Cache leeren fehlgeschlagen');
    }
  };

  return (
    <section className="space-y-4">
      <div className="rounded-2xl bg-zinc-900 ring-1 ring-zinc-800 p-4">
        <h3 className="text-sm font-semibold text-zinc-200 mb-1">Startseite</h3>
        <p className="text-xs text-zinc-500 mb-3">Welche Seite öffnen beim Start?</p>
        <div className="grid grid-cols-2 gap-2">
          {[
            { v: 'stats', label: 'Stats' },
            { v: 'dice', label: 'Würfeln' },
            { v: 'quiz', label: 'Quiz' },
            { v: 'last', label: 'Zuletzt genutzt' },
          ].map(({ v, label }) => {
            const on = startTab === v;
            return (
              <button
                key={v}
                type="button"
                onClick={() => changeStartTab(v)}
                className={`min-h-[44px] px-2 py-2.5 rounded-xl text-sm font-medium active:scale-[0.97] transition-colors ${on ? 'bg-amber-400 text-zinc-950' : 'bg-zinc-800 text-zinc-300'}`}
              >
                {label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="rounded-2xl bg-zinc-900 ring-1 ring-zinc-800 p-4">
        <h3 className="text-sm font-semibold text-zinc-200 mb-3">Animationen</h3>
        <div className="flex items-center justify-between gap-4">
          <div className="min-w-0">
            <div className="text-sm text-zinc-200">Bewegungen reduzieren</div>
            <div className="text-xs text-zinc-500 mt-0.5">Schaltet Konfetti, Feuerwerk und den animierten Würfel-Hintergrund ab.</div>
          </div>
          <Toggle checked={Boolean(ui.reduce_motion)} onChange={(v) => change({ reduce_motion: v })} />
        </div>
      </div>

      <ThemeEnrichmentPanel />

      <SeriesCoveragePanel />

      <div className="rounded-2xl bg-zinc-900 ring-1 ring-zinc-800 p-4">
        <h3 className="text-sm font-semibold text-zinc-200 mb-3">Caches</h3>
        <div className="space-y-2">
          <button
            type="button"
            onClick={clearAi}
            className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-zinc-800 text-zinc-100 text-sm font-medium flex items-center justify-center gap-2 active:scale-[0.98] transition-transform"
          >
            <Trash2 className="w-4 h-4" /> AI-Plot-Cache leeren
          </button>
          <button
            type="button"
            onClick={() => setSection('bibliotheken')}
            className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-zinc-800 text-zinc-100 text-sm font-medium flex items-center justify-center gap-2 active:scale-[0.98] transition-transform"
          >
            <Database className="w-4 h-4" /> Library-Cache neu aufbauen
          </button>
        </div>
      </div>
    </section>
  );
}
