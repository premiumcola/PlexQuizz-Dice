import { useEffect, useState } from 'react';
import { BarChart3, Check, Heart, Loader2, Unplug } from 'lucide-react';
import { detectServices, getSettings, saveSettings, testService } from '../api';

const SERVICES = [
  { id: 'tautulli', name: 'Tautulli', icon: BarChart3, hint: 'Einstellungen › Web Interface › API Key' },
  { id: 'seerr', name: 'Seerr', icon: Heart, hint: 'Einstellungen › Allgemein › API-Schlüssel' },
];
const FIELD = 'w-full min-h-[44px] px-3 rounded-xl bg-zinc-950 text-base text-zinc-100 placeholder-zinc-500 outline-none focus:ring-2 focus:ring-amber-400/60';

function ServiceCard({ service, stored, detected }) {
  const [url, setUrl] = useState(stored.url || detected || '');
  const [key, setKey] = useState('');
  const [connected, setConnected] = useState(Boolean(stored.url && stored.keySet));
  const [version, setVersion] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const run = async (action) => {
    setBusy(true);
    setError('');
    try {
      await action();
    } catch (e) {
      setError(e.message || 'Verbindung fehlgeschlagen');
    } finally {
      setBusy(false);
    }
  };

  // Test first: only a connection that works is stored.
  const connect = () => run(async () => {
    const config = { url: url.trim().replace(/\/+$/, ''), api_key: key.trim() };
    const res = await testService(service.id, config);
    await saveSettings({ [service.id]: config });
    setUrl(config.url);
    setKey('');
    setVersion(res.version);
    setConnected(true);
  });

  const disconnect = () => run(async () => {
    await saveSettings({ [service.id]: { url: '' } });
    setUrl(detected || '');
    setKey('');
    setVersion('');
    setConnected(false);
  });

  return (
    <form onSubmit={(e) => { e.preventDefault(); connect(); }} className="rounded-3xl bg-zinc-900 p-4 sm:p-5 space-y-3">
      <div className="flex items-center gap-3 min-h-[44px]">
        <service.icon className="w-6 h-6 text-amber-400" />
        <h2 className="text-lg font-bold text-zinc-100">{service.name}</h2>
        {connected && (
          <span className="flex items-center gap-1 text-sm text-emerald-400"><Check className="w-4 h-4" />Verbunden{version && ` · ${version}`}</span>
        )}
        {connected && (
          <button type="button" onClick={disconnect} disabled={busy} aria-label={`${service.name} trennen`} title="Trennen" className="ml-auto w-11 h-11 flex items-center justify-center rounded-xl text-zinc-400 active:bg-zinc-800">
            <Unplug className="w-5 h-5" />
          </button>
        )}
      </div>
      <input type="text" inputMode="url" autoCapitalize="none" autoCorrect="off" aria-label={`${service.name} Adresse`} value={url} onChange={(e) => setUrl(e.target.value)} placeholder="Adresse eingeben" className={FIELD} />
      <input type="password" autoComplete="off" aria-label={`${service.name} API-Schlüssel`} value={key} onChange={(e) => setKey(e.target.value)} placeholder={connected ? '•••••••• gespeichert' : 'API-Schlüssel'} className={FIELD} />
      <div className="flex items-center justify-between gap-3">
        <span className="text-xs text-zinc-500">{service.hint}</span>
        <button type="submit" disabled={busy || !url.trim() || (!key.trim() && !connected)} className="shrink-0 min-h-[44px] px-5 rounded-xl bg-amber-400 text-zinc-950 font-semibold flex items-center gap-2 disabled:opacity-40 active:scale-[0.98] transition-transform">
          {busy && <Loader2 className="w-4 h-4 animate-spin" />}
          {connected ? 'Prüfen & speichern' : 'Verbinden'}
        </button>
      </div>
      {error && <p role="alert" className="text-sm text-rose-300">{error}</p>}
    </form>
  );
}

// Settings > Dienste: the admin connects Tautulli and Seerr once, for everyone.
export default function ServicesPanel() {
  const [settings, setSettings] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    // Found addresses only prefill the form, so a failed search is no error.
    Promise.all([getSettings(), detectServices().catch(() => ({}))])
      .then(([s, found]) => setSettings({ ...s, found }))
      .catch((e) => setError(e.message || 'Laden fehlgeschlagen'));
  }, []);
  if (error) return <p role="alert" className="text-sm text-rose-300">{error}</p>;
  if (!settings) return <Loader2 className="w-8 h-8 mx-auto my-16 text-amber-400 animate-spin" />;
  return (
    <div className="grid md:grid-cols-2 gap-4">
      {SERVICES.map((s) => <ServiceCard key={s.id} service={s} stored={settings[s.id] || {}} detected={settings.found[s.id]} />)}
    </div>
  );
}
