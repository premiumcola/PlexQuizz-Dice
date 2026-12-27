import { useEffect, useState } from 'react';
import {
  Loader2, Clipboard, ExternalLink, Github, Activity, ShieldCheck, ChevronDown,
} from 'lucide-react';
import { getPersistence, getBuildInfo } from '../../api';
import DieIcon from '../../components/DieIcon';
import ShellDiag from './ShellDiag';
import { APP_VERSION, BUILD_HASH, BUILD_TIME } from './build';

const COMMIT_URL = 'https://github.com/premiumcola/PlexDice/commit/';

// "Online seit" — process/container start as a German relative + absolute value, e.g.
// "3 Std. (09.06. 12:44)". Honest about being process start (also resets on a manual restart).
function formatOnlineSince(startedAt) {
  if (!startedAt) return '';
  const start = new Date(startedAt);
  if (Number.isNaN(start.getTime())) return '';
  const mins = Math.max(0, Math.floor((Date.now() - start.getTime()) / 60000));
  let rel;
  if (mins < 1) rel = 'gerade eben';
  else if (mins < 60) rel = `${mins} Min.`;
  else if (mins < 1440) rel = `${Math.floor(mins / 60)} Std.`;
  else rel = `${Math.floor(mins / 1440)} Tg.`;
  const p = (n) => String(n).padStart(2, '0');
  const abs = `${p(start.getDate())}.${p(start.getMonth() + 1)}. ${p(start.getHours())}:${p(start.getMinutes())}`;
  return `${rel} (${abs})`;
}

// About-screen source rows; links restricted to the real public domains.
const ABOUT_SOURCES = [
  { text: 'Plex (api.plex.tv) — Bibliothek + Metadaten', href: 'https://api.plex.tv' },
  { text: 'Plex python-plexapi', href: null },
  { text: 'The Movie Database (TMDb) — wenn Poster fehlen', href: 'https://www.themoviedb.org' },
  { text: 'Anthropic Claude API — KI-Plot-Anreicherung (optional)', href: 'https://www.anthropic.com' },
];

export default function AboutSection({ copyText }) {
  const [persist, setPersist] = useState(null);
  const [persistLoading, setPersistLoading] = useState(false);
  const [buildInfo, setBuildInfo] = useState(null);
  const [diagOpen, setDiagOpen] = useState(false);

  const runPersistenceCheck = async () => {
    setPersistLoading(true);
    try {
      setPersist(await getPersistence());
    } catch (e) {
      setPersist({ error: e.message || 'Fehler' });
    } finally {
      setPersistLoading(false);
    }
  };

  // Container/process start time for the About tab's "Online seit" — best-effort, silent on error.
  useEffect(() => {
    getBuildInfo().then(setBuildInfo).catch(() => {});
  }, []);

  return (
    <section className="space-y-4">
      <div className="rounded-2xl bg-zinc-900 ring-1 ring-zinc-800 p-4">
        {/* Top row: icon + name + version pill only. The long commit SHA used to live here
            in a flex sibling and collapsed the title/description column — it now lives on its
            own line(s) in the meta block below, so nothing overlaps on a 393px iPhone. */}
        <div className="flex items-center gap-3">
          <DieIcon className="w-10 h-10 shrink-0" />
          <div className="flex-1 min-w-0 font-extrabold text-2xl text-zinc-100 leading-none truncate">PlexDice</div>
          <span className="shrink-0 text-xs font-mono text-zinc-300 px-2 py-1 rounded-lg bg-zinc-800">v{APP_VERSION}</span>
        </div>
        {/* Description on its own full-width line — never squeezed into a narrow flex column. */}
        <p className="text-sm text-zinc-400 mt-2">Plex Companion fürs Filmwürfeln und Quizzen.</p>

        {/* Build/deploy meta — its own block (darker zinc-950 step for depth). The commit is
            shown SHORT as a GitHub link with a copy button for the full SHA, so a long token
            can never collapse a neighbour again. */}
        <div className="mt-4 rounded-xl bg-zinc-950/60 p-3 space-y-2 text-xs">
          <div className="flex items-center gap-2">
            <span className="text-zinc-500 shrink-0 w-20">Commit</span>
            {BUILD_HASH === 'local' ? (
              <span className="font-mono text-zinc-300">local</span>
            ) : (
              <>
                <a
                  href={`${COMMIT_URL}${BUILD_HASH}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-mono text-amber-300 active:text-amber-200 truncate"
                >
                  {BUILD_HASH.slice(0, 10)}
                </a>
                <button
                  type="button"
                  onClick={() => copyText(BUILD_HASH)}
                  aria-label="Vollständige Commit-SHA kopieren"
                  title="Kopieren"
                  className="shrink-0 p-3 -my-2 rounded-lg text-zinc-400 active:text-amber-300 active:scale-95"
                >
                  <Clipboard className="w-4 h-4" />
                </button>
              </>
            )}
          </div>
          {BUILD_TIME && (
            <div className="flex items-center gap-2">
              <span className="text-zinc-500 shrink-0 w-20">Build</span>
              <span className="font-mono text-zinc-300">{BUILD_TIME}</span>
            </div>
          )}
          <div className="flex items-center gap-2">
            <span className="text-zinc-500 shrink-0 w-20">Online seit</span>
            <span className="font-mono text-zinc-300">{formatOnlineSince(buildInfo?.started_at) || '–'}</span>
          </div>
        </div>
      </div>

      <div className="rounded-2xl bg-zinc-900 ring-1 ring-zinc-800 p-4">
        <h3 className="text-sm font-semibold text-zinc-200 mb-3">Quellen & Bibliotheken</h3>
        <ul className="space-y-2 text-sm text-zinc-400">
          {ABOUT_SOURCES.map((s) => (
            <li key={s.text}>
              {s.href ? (
                <a href={s.href} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 text-zinc-300 hover:text-amber-300 active:text-amber-300">
                  {s.text} <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                </a>
              ) : (
                <span>{s.text}</span>
              )}
            </li>
          ))}
          <li className="flex flex-wrap items-center gap-x-1.5">
            <span>Frontend:</span>
            <a href="https://react.dev" target="_blank" rel="noopener noreferrer" className="text-zinc-300 hover:text-amber-300 active:text-amber-300 underline decoration-zinc-700">React</a>
            <span className="text-zinc-600">·</span>
            <a href="https://vitejs.dev" target="_blank" rel="noopener noreferrer" className="text-zinc-300 hover:text-amber-300 active:text-amber-300 underline decoration-zinc-700">Vite</a>
            <span className="text-zinc-600">·</span>
            <a href="https://tailwindcss.com" target="_blank" rel="noopener noreferrer" className="text-zinc-300 hover:text-amber-300 active:text-amber-300 underline decoration-zinc-700">Tailwind</a>
            <span className="text-zinc-600">·</span>
            <a href="https://lucide.dev" target="_blank" rel="noopener noreferrer" className="text-zinc-300 hover:text-amber-300 active:text-amber-300 underline decoration-zinc-700">lucide-react</a>
          </li>
        </ul>
      </div>

      <div className="rounded-2xl bg-zinc-900 ring-1 ring-zinc-800 p-4">
        <h3 className="text-sm font-semibold text-zinc-200 mb-3 flex items-center gap-2"><ShieldCheck className="w-4 h-4 text-emerald-400" /> Datenschutz</h3>
        <ul className="space-y-2 text-sm text-zinc-400 list-disc pl-5">
          <li>Plex-Token wird ausschließlich auf diesem Server gespeichert und nie an Dritte weitergegeben.</li>
          <li>Keine Telemetrie, keine Analytics.</li>
          <li>AI-Plot-Texte werden ggf. anonymisiert an Anthropic gesendet, Filmtitel + Jahr — nichts darüber hinaus.</li>
        </ul>
      </div>

      <div className="rounded-2xl bg-zinc-900 ring-1 ring-zinc-800 p-4">
        <h3 className="text-sm font-semibold text-zinc-200 mb-3">Code</h3>
        <a href="https://github.com/premiumcola/PlexDice" target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 text-sm text-zinc-300 hover:text-amber-300 active:text-amber-300">
          <Github className="w-4 h-4" /> github.com/premiumcola/PlexDice
        </a>
      </div>

      <div className="rounded-2xl bg-zinc-900 ring-1 ring-zinc-800 p-4">
        <h3 className="text-sm font-semibold text-zinc-200 mb-3">Diagnostics</h3>
        <button
          type="button"
          onClick={runPersistenceCheck}
          disabled={persistLoading}
          className="min-h-[44px] px-4 py-2.5 rounded-xl bg-zinc-800 text-zinc-100 text-sm font-medium flex items-center gap-2 active:scale-[0.98] transition-transform disabled:opacity-40"
        >
          {persistLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Activity className="w-4 h-4" />} Persistenz-Check
        </button>
        {persist && (
          <pre className="mt-3 p-3 rounded-xl bg-zinc-950 ring-1 ring-zinc-800 font-mono text-xs text-zinc-400 overflow-x-auto whitespace-pre-wrap break-all">
            {JSON.stringify(persist, null, 2)}
          </pre>
        )}
      </div>

      {/* Diagnose — the shell-geometry readout, collapsed by default so it never clutters the
          header. Plain useState toggle (no hover-only behaviour); 44px+ tap target. */}
      <div className="rounded-2xl bg-zinc-900 ring-1 ring-zinc-800 overflow-hidden">
        <button
          type="button"
          onClick={() => setDiagOpen((o) => !o)}
          aria-expanded={diagOpen}
          className="w-full min-h-[44px] px-4 py-3 flex items-center justify-between gap-2 text-sm font-semibold text-zinc-200 active:bg-zinc-800/50 transition-colors"
        >
          <span className="flex items-center gap-2"><Activity className="w-4 h-4 text-zinc-400" /> Diagnose</span>
          <ChevronDown className={`w-4 h-4 text-zinc-400 transition-transform ${diagOpen ? 'rotate-180' : ''}`} />
        </button>
        {diagOpen && (
          <div className="px-4 pb-4">
            <ShellDiag />
          </div>
        )}
      </div>
    </section>
  );
}
