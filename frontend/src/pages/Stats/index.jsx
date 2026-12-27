import { useCallback, useEffect, useState } from 'react';
import { AlertCircle, BarChart3, Heart, Loader2, LogOut, Users } from 'lucide-react';
import AppHeader from '../../components/AppHeader';
import PlexLoginButton from '../../components/PlexLoginButton';
import { getStatsUsers, getViewing, getWishes } from '../../api';
import { useAuth } from '../../auth';
import { Avatar, Card, Pills } from './parts';
import Viewing from './Viewing';
import Wishes from './Wishes';

const VIEWS = [
  { id: 'wishes', label: 'Wünsche', icon: Heart },
  { id: 'viewing', label: 'Geschaut', icon: BarChart3 },
];
const RANGES = [
  { id: 7, label: 'Woche' },
  { id: 30, label: 'Monat' },
  { id: 365, label: 'Jahr' },
];

function UserStrip({ users, value, onChange }) {
  const all = [{ id: 'all', name: 'Alle' }, ...users];
  return (
    <div className="flex gap-2 overflow-x-auto -mx-4 px-4 pt-1 quiz-chipstrip" role="group" aria-label="Nutzer wählen">
      {all.map((u) => (
        <button key={u.id} type="button" aria-pressed={value === u.id} onClick={() => onChange(u.id)} className="w-16 shrink-0 flex flex-col items-center gap-1">
          <span className={`rounded-full p-0.5 ${value === u.id ? 'bg-amber-400' : 'bg-transparent'}`}>
            {u.id === 'all'
              ? <span className="w-11 h-11 rounded-full bg-zinc-800 flex items-center justify-center"><Users className="w-5 h-5 text-zinc-200" /></span>
              : <Avatar user={u} className="w-11 h-11" />}
          </span>
          <span className={`text-[11px] max-w-full truncate ${value === u.id ? 'text-zinc-100 font-semibold' : 'text-zinc-500'}`}>{u.name}</span>
        </button>
      ))}
    </div>
  );
}

function StatsBody({ user, onExpired }) {
  const [view, setView] = useState('wishes');
  const [days, setDays] = useState(30);
  const [users, setUsers] = useState([]);
  const [selected, setSelected] = useState(user.id);
  const [result, setResult] = useState({ key: null });
  const [retry, setRetry] = useState(0);
  const key = `${view}-${selected}-${view === 'viewing' ? days : ''}`;

  useEffect(() => {
    if (user.is_admin) getStatsUsers().then((r) => setUsers(r.users)).catch(() => {});
  }, [user.is_admin]);

  useEffect(() => {
    let alive = true;
    const request = view === 'wishes' ? getWishes(selected) : getViewing(selected, days);
    request
      .then((data) => { if (alive) setResult({ key, data }); })
      .catch((e) => {
        if (!alive) return;
        if (e.status === 401) onExpired();
        else setResult({ key, error: e.message || 'Laden fehlgeschlagen' });
      });
    return () => { alive = false; };
  }, [view, selected, days, key, retry, onExpired]);

  const ready = result.key === key;
  return (
    <div className="space-y-4">
      {users.length > 0 && <UserStrip users={users} value={selected} onChange={setSelected} />}
      <Pills label="Ansicht" options={VIEWS} value={view} onChange={setView} />
      {view === 'viewing' && <Pills label="Zeitraum" options={RANGES} value={days} onChange={setDays} />}
      {!ready && <div className="py-24 flex justify-center"><Loader2 className="w-8 h-8 text-amber-400 animate-spin" aria-label="Lädt" /></div>}
      {ready && result.error && (
        <Card className="text-center py-10">
          <AlertCircle className="w-8 h-8 mx-auto text-amber-400" />
          <p className="mt-3 text-zinc-300">{result.error}</p>
          <button type="button" onClick={() => { setResult({ key: null }); setRetry(retry + 1); }} className="mt-4 min-h-[44px] px-5 rounded-xl bg-amber-400 text-zinc-950 font-semibold">Nochmal</button>
        </Card>
      )}
      {ready && result.data && view === 'wishes' && <Wishes key={selected} data={result.data} showUser={selected === 'all'} />}
      {ready && result.data && view === 'viewing' && <Viewing key={key} data={result.data} person={selected === user.id ? 'Du' : users.find((u) => u.id === selected)?.name} onSelectUser={setSelected} />}
    </div>
  );
}

export default function Stats() {
  const { user, loading, setUser, logout } = useAuth();
  const onExpired = useCallback(() => setUser(null), [setUser]);
  const right = user && (
    <button type="button" onClick={logout} aria-label="Abmelden" title={`${user.name} abmelden`} className="w-11 h-11 rounded-full bg-zinc-900 flex items-center justify-center text-zinc-400 active:text-zinc-100 lg:mr-0">
      <LogOut className="w-5 h-5" />
    </button>
  );
  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 pb-8">
      <AppHeader product="stats" rightSlot={right} />
      {loading && <div className="py-24 flex justify-center"><Loader2 className="w-8 h-8 text-amber-400 animate-spin" /></div>}
      {!loading && !user && (
        <Card className="mt-6 py-12 text-center">
          <div className="flex justify-center items-end gap-1.5 h-20 mb-6" aria-hidden="true">
            {[38, 62, 46, 80, 55].map((h, i) => <span key={h} className={`w-5 rounded-t ${i === 3 ? 'bg-amber-400' : 'bg-zinc-700'}`} style={{ height: h }} />)}
          </div>
          <PlexLoginButton onLogin={setUser} />
        </Card>
      )}
      {!loading && user && <StatsBody key={user.id} user={user} onExpired={onExpired} />}
    </div>
  );
}
