import { useState } from 'react';
import { AlertCircle, CircleCheck, CirclePlay, EyeOff, Hourglass, Sparkles } from 'lucide-react';
import { Avatar, Card, PlayLink, Poster, shortDays } from './parts';

// Order = the journey of a wish. `ready` leads because it is the reason to open the page.
const STATES = [
  { id: 'ready', label: 'Bereit', icon: Sparkles, color: '#f5a623' },
  { id: 'progress', label: 'Angefangen', icon: CirclePlay, color: '#3987e5' },
  { id: 'watched', label: 'Gesehen', icon: CircleCheck, color: '#199e70' },
  { id: 'waiting', label: 'Unterwegs', icon: Hourglass, color: '#a1a1aa' },
  { id: 'removed', label: 'Weg', icon: EyeOff, color: '#52525b' },
];

const WAITS = [
  { label: '1 T', max: 1 },
  { label: '3 T', max: 3 },
  { label: '1 W', max: 7 },
  { label: '1 M', max: 30 },
  { label: 'länger', max: Infinity },
];

function Progress({ item }) {
  if (item.status !== 'progress' || !item.progress) return null;
  return (
    <div className="absolute inset-x-0 bottom-0 h-1.5 bg-black/60">
      <div className="h-full bg-[#3987e5]" style={{ width: `${Math.max(4, item.progress * 100)}%` }} />
    </div>
  );
}

function UpNext({ items }) {
  return (
    <section aria-label="Noch nicht geschaut">
      <div className="flex items-baseline gap-2 mb-3">
        <span className="text-5xl font-extrabold tracking-tight text-zinc-50 tabular-nums">{items.length}</span>
        <span className="text-base font-semibold text-zinc-400">{items.length === 1 ? 'Wunsch wartet auf dich' : 'Wünsche warten auf dich'}</span>
      </div>
      <div className="flex gap-3 overflow-x-auto snap-x snap-mandatory -mx-4 px-4 scroll-px-4 pb-1 quiz-chipstrip">
        {items.slice(0, 20).map((item) => (
          <div key={item.id} className="w-36 sm:w-44 shrink-0 snap-start">
            <Poster item={item} className="rounded-2xl">
              <PlayLink item={item} className="absolute right-2 bottom-2.5 w-12 h-12" />
              <Progress item={item} />
            </Poster>
            <div className="mt-2 text-sm font-semibold text-zinc-100 truncate">{item.title}</div>
            <div className="text-xs text-zinc-500 tabular-nums">
              {item.status === 'progress' && item.episodes_total
                ? `${item.episodes_seen} / ${item.episodes_total} Folgen`
                : item.year}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

function StateBar({ counts, value, onChange }) {
  const present = STATES.filter((s) => counts[s.id]);
  return (
    <Card>
      <div className="flex gap-0.5 h-3 mb-3" aria-hidden="true">
        {present.map((s) => (
          <div key={s.id} className="h-full first:rounded-l-full last:rounded-r-full min-w-[6px] transition-opacity" style={{ flexGrow: counts[s.id], flexBasis: 0, background: s.color, opacity: value && value !== s.id ? 0.3 : 1 }} />
        ))}
      </div>
      <div className="grid grid-cols-5 gap-1">
        {STATES.map((s) => (
          <button
            key={s.id}
            type="button"
            aria-pressed={value === s.id}
            disabled={!counts[s.id]}
            onClick={() => onChange(value === s.id ? null : s.id)}
            className={`min-h-[72px] rounded-2xl flex flex-col items-center justify-center gap-0.5 transition-colors disabled:opacity-30 ${value === s.id ? 'bg-zinc-800' : 'active:bg-zinc-800/60'}`}
          >
            <s.icon className="w-4 h-4" style={{ color: s.id === 'removed' ? '#a1a1aa' : s.color }} />
            <span className="text-lg leading-tight font-bold text-zinc-100 tabular-nums">{counts[s.id] || 0}</span>
            <span className="text-[10px] text-zinc-400">{s.label}</span>
          </button>
        ))}
      </div>
    </Card>
  );
}

function WaitCard({ items }) {
  const waits = items.map((i) => i.wait_days).filter((d) => d != null).sort((a, b) => a - b);
  if (!waits.length) return null;
  const median = waits[Math.floor(waits.length / 2)];
  let low = -Infinity;
  const buckets = WAITS.map((b) => {
    const n = waits.filter((d) => d > low && d <= b.max).length;
    low = b.max;
    return { ...b, n };
  });
  const max = Math.max(...buckets.map((b) => b.n));
  return (
    <Card title="Bis es da war">
      <div className="flex items-end gap-5">
        <div className="shrink-0">
          <div className="text-4xl font-extrabold text-zinc-50 tracking-tight">{shortDays(median)}</div>
          <div className="text-xs text-zinc-500 mt-1">typisch</div>
        </div>
        <div className="flex-1 grid grid-cols-5 gap-2">
          {buckets.map((b) => (
            <div key={b.label} className="flex flex-col items-center gap-1">
              <div className="h-20 w-full flex flex-col justify-end items-center">
                <span className="text-xs font-semibold text-zinc-300 tabular-nums mb-1">{b.n || ''}</span>
                <div className="w-full max-w-[24px] rounded-t bg-amber-400" style={{ height: `${(b.n / max) * 56}px`, minHeight: b.n ? 3 : 0 }} />
              </div>
              <span className="text-[10px] text-zinc-500">{b.label}</span>
            </div>
          ))}
        </div>
      </div>
    </Card>
  );
}

function WishTile({ item, showUser }) {
  const state = STATES.find((s) => s.id === item.status);
  const faded = item.status === 'removed' ? 'grayscale opacity-40' : item.status === 'waiting' ? 'opacity-60' : '';
  const days = item.status === 'waiting' ? item.waiting_days : item.wait_days;
  return (
    <div className="min-w-0">
      <div className="relative">
        <Poster item={item} className={faded}>
          <Progress item={item} />
        </Poster>
        <span className="absolute top-1.5 left-1.5 w-6 h-6 rounded-full bg-zinc-950/85 flex items-center justify-center" title={state.label}>
          <state.icon className="w-3.5 h-3.5" style={{ color: item.status === 'removed' ? '#d4d4d8' : state.color }} />
        </span>
        {showUser && item.user && <Avatar user={item.user} className="absolute top-1.5 right-1.5 w-6 h-6 !text-[10px]" />}
        {(item.status === 'ready' || item.status === 'progress') && (
          <PlayLink item={item} className="absolute right-1.5 bottom-2.5 w-11 h-11" />
        )}
      </div>
      <div className="mt-1.5 flex items-center justify-between gap-1 text-[11px]">
        <span className="truncate text-zinc-300">{item.title}</span>
        {days != null && item.status !== 'removed' && (
          <span className="shrink-0 text-zinc-500 tabular-nums">{shortDays(days)}</span>
        )}
      </div>
    </div>
  );
}

const PAGE = 24;

export default function Wishes({ data, showUser }) {
  const [filter, setFilter] = useState(null);
  const [limit, setLimit] = useState(PAGE);
  const items = data.items;
  const counts = items.reduce((acc, i) => ({ ...acc, [i.status]: (acc[i.status] || 0) + 1 }), {});
  const next = items.filter((i) => i.status === 'ready' || i.status === 'progress');
  // The carousel already shows what is ready; without a filter the grid holds only the rest.
  const carousel = next.length > 0 && !showUser;
  const rest = carousel ? items.filter((i) => !next.includes(i)) : items;
  const shown = filter ? items.filter((i) => i.status === filter) : rest;

  if (!items.length) {
    return (
      <Card className="py-14 text-center">
        <Sparkles className="w-10 h-10 mx-auto text-zinc-600" />
        <p className="mt-3 text-zinc-400">Noch keine Wünsche in Seerr</p>
      </Card>
    );
  }
  return (
    <div className="space-y-4">
      {data.notice && (
        <p role="status" className="flex items-center gap-2 text-sm text-zinc-400"><AlertCircle className="w-4 h-4 shrink-0 text-amber-400" />{data.notice}</p>
      )}
      {carousel && <UpNext items={next} />}
      <StateBar counts={counts} value={filter} onChange={(f) => { setFilter(f); setLimit(PAGE); }} />
      <WaitCard items={items} />
      <div className="grid grid-cols-3 sm:grid-cols-5 lg:grid-cols-6 gap-3">
        {shown.slice(0, limit).map((item) => <WishTile key={item.id} item={item} showUser={showUser} />)}
      </div>
      {shown.length > limit && (
        <button type="button" onClick={() => setLimit(limit + PAGE)} className="w-full min-h-[44px] rounded-2xl bg-zinc-900 text-sm font-semibold text-zinc-300 active:bg-zinc-800">
          {shown.length - limit} weitere
        </button>
      )}
    </div>
  );
}
