import { RefreshCw, Loader2, Check, AlertCircle, Library, Database, Tv } from 'lucide-react';

export default function LibrariesSection({ plex }) {
  const {
    user, hostname, testing, testError, doTest, sections, tvSections, selectedLibraries, toggleLibrary,
    syncing, syncResult, syncError, doSync,
  } = plex;
  return (
    <section>
      <h2 className="text-lg font-semibold mb-1">Plex Bibliotheken</h2>
      <p className="text-sm text-zinc-400 mb-4">Wähle die Film-Bibliotheken, aus denen PlexDice würfeln soll, und synchronisiere sie.</p>

      {!user && (
        <div className="p-4 rounded-2xl bg-amber-500/15 text-amber-100 text-sm flex items-center gap-2">
          <AlertCircle className="w-4 h-4" /> Bitte zuerst im Plex-Tab anmelden.
        </div>
      )}

      {user && !testing && testError && (
        <div className="mb-3 p-3 rounded-xl bg-rose-500/15 text-rose-200 text-sm flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" /> {testError}
        </div>
      )}

      {user && testing && (
        <div className="flex items-center gap-2 text-zinc-400 text-sm mb-3"><Loader2 className="w-4 h-4 animate-spin" /> Bibliotheken werden geladen…</div>
      )}

      {user && !testing && sections.length === 0 && (
        <button
          onClick={doTest}
          disabled={!hostname}
          className="w-full p-4 rounded-2xl bg-zinc-900/60 ring-1 ring-zinc-800 text-zinc-300 text-sm flex items-center justify-center gap-2 active:scale-[0.99] transition-transform disabled:opacity-40"
        >
          <RefreshCw className="w-4 h-4" /> Bibliotheken vom Server laden
        </button>
      )}

      {user && sections.length > 0 && (
        <>
          <div className="grid grid-cols-2 gap-3">
            {sections.map((sec) => {
              const on = selectedLibraries.includes(sec.id);
              return (
                <button
                  key={sec.id}
                  onClick={() => toggleLibrary(sec.id)}
                  className={`p-4 rounded-2xl text-left transition-colors active:scale-[0.98] ${on ? 'bg-amber-400/15 border-2 border-amber-400' : 'bg-zinc-900/60 border-2 border-zinc-800'}`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <Library className={`w-5 h-5 ${on ? 'text-amber-400' : 'text-zinc-500'}`} />
                    {on && <Check className="w-4 h-4 text-amber-400" />}
                  </div>
                  <div className="mt-2 font-medium text-zinc-100 truncate">{sec.title}</div>
                  <div className="text-xs text-zinc-500">ID {sec.id}</div>
                </button>
              );
            })}
          </div>

          <button
            onClick={doSync}
            disabled={syncing || selectedLibraries.length === 0}
            className="w-full mt-5 py-3 rounded-xl bg-amber-400 text-zinc-950 font-semibold flex items-center justify-center gap-2 disabled:opacity-40 active:scale-[0.98] transition-transform shadow-lg shadow-amber-400/20"
          >
            {syncing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Database className="w-4 h-4" />}
            {syncing ? 'Synchronisiere…' : 'Bibliotheken synchronisieren'}
          </button>
          <p className="text-xs text-zinc-500 mt-2 text-center">
            Nach Update der Server-URL bitte synchronisieren — sonst zeigen ältere Filme noch alte Deep-links.
          </p>
        </>
      )}

      {user && tvSections.length > 0 && (
        <div className="mt-6">
          <h3 className="text-sm font-semibold text-zinc-200 mb-1 flex items-center gap-2">
            <Tv className="w-4 h-4 text-amber-400" /> Serien-Bibliotheken
          </h3>
          <p className="text-xs text-zinc-500 mb-3">
            Werden automatisch für das Serien-Themen-Quiz gescannt (keine Auswahl nötig).
          </p>
          <div className="grid grid-cols-2 gap-3">
            {tvSections.map((sec) => (
              <div key={sec.id} className="p-4 rounded-2xl bg-zinc-900/60 border-2 border-zinc-800">
                <Tv className="w-5 h-5 text-zinc-500" />
                <div className="mt-2 font-medium text-zinc-100 truncate">{sec.title}</div>
                <div className="text-xs text-zinc-500">ID {sec.id}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {syncResult && (
        <div className="mt-3 p-3 rounded-xl bg-emerald-500/15 text-emerald-200 text-sm flex items-center gap-2">
          <Check className="w-4 h-4" /> {syncResult.count} Filme synchronisiert
        </div>
      )}
      {syncError && (
        <div className="mt-3 p-3 rounded-xl bg-rose-500/15 text-rose-200 text-sm flex items-center gap-2">
          <AlertCircle className="w-4 h-4" /> {syncError}
        </div>
      )}
    </section>
  );
}
