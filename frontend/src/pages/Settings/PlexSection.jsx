import {
  Server, RefreshCw, Loader2, Check, AlertCircle, Save, Plug, LogOut, Clipboard,
} from 'lucide-react';
import Toggle from '../../components/Toggle';
import { DEFAULT_PORT } from './usePlexConnection';

function Row({ label, children }) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4 py-3">
      <div className="sm:w-56 shrink-0 text-sm font-medium text-zinc-200">{label}</div>
      <div className="flex-1 min-w-0">{children}</div>
    </div>
  );
}

function ServerFields({ plex, copyText }) {
  const {
    hostname, setHostname, port, setPort, ssl, setSsl, manualUrl, setManualUrl, connInfo,
    servers, selectedServer, onSelectServer, discovering, discoverError, doDiscover,
  } = plex;
  return (
    <div className="rounded-2xl bg-zinc-900/60 ring-1 ring-zinc-800 px-4 divide-y divide-zinc-800/60">
      <Row label="Server">
        <div className="flex gap-2">
          <select
            onChange={(e) => onSelectServer(e.target.value)}
            value={selectedServer}
            className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-zinc-950 text-zinc-100 outline-none focus:ring-2 focus:ring-amber-400/60"
          >
            <option value="" disabled>{servers.length ? 'Server wählen' : 'Server werden geladen…'}</option>
            {servers.map((s) => (
              <option key={s.name} value={s.name}>{s.name}</option>
            ))}
          </select>
          <button
            onClick={doDiscover}
            disabled={discovering}
            className="px-3 py-2 rounded-xl bg-amber-400 text-zinc-950 font-medium flex items-center gap-1.5 disabled:opacity-40 active:scale-[0.97] transition-transform"
            title="Verfügbare Server neu laden"
          >
            {discovering ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
          </button>
        </div>
        {discoverError && <p className="text-xs text-rose-300 mt-1.5">{discoverError}</p>}
      </Row>

      <Row label="Hostname oder IP-Adresse">
        <div className="flex rounded-xl bg-zinc-950 overflow-hidden focus-within:ring-2 focus-within:ring-amber-400/60">
          <span className="px-3 py-2 bg-zinc-800 text-zinc-400 text-sm select-none">{ssl ? 'https://' : 'http://'}</span>
          <input
            type="text"
            value={hostname}
            onChange={(e) => setHostname(e.target.value)}
            placeholder="192.168.1.10"
            className="flex-1 min-w-0 px-3 py-2 bg-transparent text-zinc-100 placeholder-zinc-500 outline-none"
          />
        </div>
      </Row>

      <Row label="Port">
        <input
          type="text"
          inputMode="numeric"
          value={port}
          onChange={(e) => setPort(e.target.value.replace(/[^0-9]/g, ''))}
          placeholder={DEFAULT_PORT}
          className="w-32 px-3 py-2 rounded-xl bg-zinc-950 text-zinc-100 placeholder-zinc-500 outline-none focus:ring-2 focus:ring-amber-400/60"
        />
      </Row>

      <Row label="SSL verwenden">
        <Toggle checked={ssl} onChange={setSsl} />
      </Row>

      <Row label="Server-URL (manuell)">
        <input
          type="url"
          value={manualUrl}
          onChange={(e) => setManualUrl(e.target.value)}
          placeholder="https://192.168.178.10:32400"
          className="w-full px-3 py-2 rounded-xl bg-zinc-950 text-zinc-100 placeholder-zinc-500 outline-none focus:ring-2 focus:ring-amber-400/60"
        />
        <p className="text-xs text-zinc-500 mt-1.5">
          Lass leer für automatische Plex-Erkennung. Manuell setzen wenn plex.direct DNS nicht funktioniert.
        </p>
        {connInfo?.url && (
          <div className="text-xs font-mono text-zinc-500 mt-1.5 truncate">
            Aktiv: <span className={connInfo.reachable ? 'text-emerald-400' : 'text-rose-300'}>{connInfo.url}</span>
            <span className="text-zinc-600"> · {connInfo.mode === 'manual' ? 'manuell' : 'automatisch'}</span>
          </div>
        )}
        {connInfo?.link_base && (
          <div className="text-xs font-mono text-zinc-500 mt-1 flex items-center gap-1">
            <span className="truncate">Deep-link Basis: <span className="text-zinc-300">{connInfo.link_base}</span></span>
            <button
              type="button"
              onClick={() => copyText(connInfo.link_base)}
              aria-label="Deep-link Basis kopieren"
              title="Kopieren"
              className="shrink-0 p-3.5 -my-2 rounded-lg text-zinc-400 active:text-amber-300 active:scale-95"
            >
              <Clipboard className="w-4 h-4" />
            </button>
          </div>
        )}
      </Row>
    </div>
  );
}

export default function PlexSection({ plex, copyText }) {
  const {
    user, login, doLogout, hostname, testing, testResult, testError, doTest, saving, saved, doSave,
  } = plex;
  const { polling, loginError, startLogin, cancelLogin } = login;
  return (
    <section>
      <h2 className="text-lg font-semibold mb-1">Plex Einstellungen</h2>
      <p className="text-sm text-zinc-400 mb-4">Melde dich mit deinem Plex-Account an und wähle deinen Server.</p>

      {!user ? (
        <div className="py-8 flex flex-col items-center text-center">
          {!polling ? (
            <button
              onClick={startLogin}
              className="h-12 px-8 rounded-xl bg-amber-400 text-white font-semibold text-base flex items-center justify-center gap-2 active:scale-[0.98] transition-transform shadow-lg shadow-amber-400/20"
            >
              <Plug className="w-5 h-5" /> Mit Plex anmelden
            </button>
          ) : (
            <>
              <button disabled className="h-12 px-8 rounded-xl bg-amber-400/80 text-white font-semibold text-base flex items-center justify-center gap-2">
                <Loader2 className="w-5 h-5 animate-spin" /> Warte auf Anmeldung…
              </button>
              <button onClick={cancelLogin} className="mt-3 text-sm text-zinc-400 active:text-zinc-200">Abbrechen</button>
            </>
          )}
          {!polling && !loginError && <p className="text-sm text-zinc-400 mt-3">Du wirst kurz zu plex.tv weitergeleitet.</p>}
          {!polling && loginError && (
            <div className="mt-4 w-full max-w-xs p-3 rounded-xl bg-rose-500/15 text-rose-200 text-sm flex flex-col items-center gap-2">
              <div className="flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{loginError}</span>
              </div>
              <button onClick={startLogin} className="font-semibold text-amber-400 active:text-amber-300">
                Erneut versuchen
              </button>
            </div>
          )}
        </div>
      ) : (
        <>
          <div className="flex items-center gap-3 p-4 rounded-xl bg-zinc-900 mb-5">
            {user.thumb ? (
              <img src={user.thumb} alt="" referrerPolicy="no-referrer" className="w-12 h-12 rounded-full object-cover bg-zinc-800 shrink-0" />
            ) : (
              <div className="w-12 h-12 rounded-full bg-amber-400/20 flex items-center justify-center text-amber-400 font-bold shrink-0">
                {(user.username || '?').slice(0, 1).toUpperCase()}
              </div>
            )}
            <div className="min-w-0 flex-1">
              <div className="font-semibold text-zinc-100 truncate">{user.username || 'Plex User'}</div>
              {user.email && <div className="text-xs text-zinc-500 truncate">{user.email}</div>}
            </div>
            <button onClick={doLogout} className="text-zinc-400 active:text-zinc-200 text-sm flex items-center gap-1.5 shrink-0">
              <LogOut className="w-4 h-4" /> Abmelden
            </button>
          </div>

          <ServerFields plex={plex} copyText={copyText} />

          {testResult && testResult.ok && (
            <div className="mt-4 p-3 rounded-xl bg-emerald-500/15 text-emerald-200 text-sm flex items-center gap-2">
              <Check className="w-4 h-4" /> Verbunden mit <span className="font-semibold">{testResult.server_name}</span> (v{testResult.version}) · {testResult.library_sections?.length || 0} Film-Bibliotheken
            </div>
          )}
          {testError && (
            <div className="mt-4 p-3 rounded-xl bg-rose-500/15 text-rose-200 text-sm flex items-center gap-2">
              <AlertCircle className="w-4 h-4" /> {testError}
            </div>
          )}

          <div className="flex flex-wrap gap-2 mt-5">
            <button
              onClick={doTest}
              disabled={!hostname || testing}
              className="px-4 py-2.5 rounded-xl bg-zinc-800 text-zinc-100 font-medium flex items-center gap-2 disabled:opacity-40 active:scale-[0.98] transition-transform"
            >
              {testing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Server className="w-4 h-4" />} Verbindung testen
            </button>
            <button
              onClick={doSave}
              disabled={saving || !hostname}
              className="px-4 py-2.5 rounded-xl bg-amber-400 text-zinc-950 font-semibold flex items-center gap-2 disabled:opacity-40 active:scale-[0.98] transition-transform shadow-lg shadow-amber-400/20"
            >
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : saved ? <Check className="w-4 h-4" /> : <Save className="w-4 h-4" />}
              {saved ? 'Gespeichert' : 'Speichern'}
            </button>
          </div>
        </>
      )}
    </section>
  );
}
