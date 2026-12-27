import { useState } from 'react';
import {
  CalendarDays, Clapperboard, Flame, Moon, MoonStar, Popcorn, Sun, Sunrise, TrendingDown, TrendingUp, Tv,
} from 'lucide-react';
import { Avatar, Card, hours, MOVIE, PlayLink, Poster, SHOW } from './parts';

const WEEKDAYS = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];

const TYPES = {
  morning: { label: 'Frühaufsteher', icon: Sunrise },
  day: { label: 'Tagträumer', icon: Sun },
  evening: { label: 'Feierabend-Gucker', icon: Moon },
  night: { label: 'Nachteule', icon: MoonStar },
};

function barLabel(date, bucket) {
  const d = new Date(`${date}T12:00:00`);
  if (bucket === 'month') return d.toLocaleDateString('de-DE', { month: 'short', year: '2-digit' });
  return d.toLocaleDateString('de-DE', { weekday: 'short', day: 'numeric', month: 'numeric' });
}

function Legend() {
  return (
    <div className="flex gap-3 text-xs text-zinc-400">
      <span className="flex items-center gap-1.5"><i className="w-2.5 h-2.5 rounded-sm" style={{ background: MOVIE }} />Filme</span>
      <span className="flex items-center gap-1.5"><i className="w-2.5 h-2.5 rounded-sm" style={{ background: SHOW }} />Serien</span>
    </div>
  );
}

function TimeCard({ data }) {
  const [picked, setPicked] = useState(null);
  const { bars, bucket, totals } = data;
  const max = Math.max(1, ...bars.map((b) => b.movie + b.show));
  const active = picked != null ? bars[picked] : null;
  const change = totals.previous_minutes ? Math.round((totals.minutes / totals.previous_minutes - 1) * 100) : null;
  const Trend = change >= 0 ? TrendingUp : TrendingDown;
  return (
    <Card>
      <div className="flex items-end justify-between gap-3">
        <div aria-live="polite">
          <div className="text-5xl font-extrabold tracking-tight text-zinc-50">
            {hours(active ? active.movie + active.show : totals.minutes)}
          </div>
          <div className="text-xs text-zinc-400 mt-1.5 flex items-center gap-1.5 h-4">
            {active && barLabel(active.date, bucket)}
            {!active && change != null && <><Trend className="w-4 h-4" />{change > 0 ? '+' : ''}{change} % zum Zeitraum davor</>}
          </div>
        </div>
        <Legend />
      </div>
      <div className="mt-4 flex items-end gap-0.5 h-32" onPointerLeave={() => setPicked(null)}>
        {bars.map((b, i) => (
          <button
            key={b.date}
            type="button"
            aria-label={`${barLabel(b.date, bucket)}: ${hours(b.movie + b.show)}`}
            onPointerEnter={() => setPicked(i)}
            onFocus={() => setPicked(i)}
            onBlur={() => setPicked(null)}
            className="flex-1 min-w-0 h-full flex flex-col justify-end items-center gap-0.5 outline-none"
            style={{ opacity: picked == null || picked === i ? 1 : 0.4 }}
          >
            {b.movie > 0 && <span className="w-full max-w-[24px] rounded-t" style={{ height: `${(b.movie / max) * 100}%`, background: MOVIE }} />}
            {b.show > 0 && <span className={`w-full max-w-[24px] ${b.movie > 0 ? '' : 'rounded-t'}`} style={{ height: `${(b.show / max) * 100}%`, background: SHOW }} />}
            {b.movie + b.show === 0 && <span className="w-full max-w-[24px] h-0.5 bg-zinc-800" />}
          </button>
        ))}
      </div>
      <div className="flex justify-between text-[10px] text-zinc-500 mt-1.5">
        <span>{barLabel(bars[0].date, bucket)}</span>
        <span>{barLabel(bars[bars.length - 1].date, bucket)}</span>
      </div>
    </Card>
  );
}

// 24-hour dial: midnight on top, each spoke is the time watched in that hour.
function ClockCard({ data }) {
  const max = Math.max(1, ...data.hours);
  const type = TYPES[data.viewer_type];
  const point = (hour, r) => {
    const a = (hour / 24) * 2 * Math.PI - Math.PI / 2;
    return [100 + r * Math.cos(a), 100 + r * Math.sin(a)];
  };
  return (
    <Card title="Uhrzeit">
      <div className="relative max-w-[260px] mx-auto">
        <svg viewBox="0 0 200 200" className="w-full" role="img" aria-label="Geschaute Zeit je Stunde des Tages">
          {data.hours.map((m, h) => {
            const [x0, y0] = point(h + 0.5, 42);
            const [x1, y1] = point(h + 0.5, 80);
            const [x2, y2] = point(h + 0.5, 42 + (m / max) * 38);
            return (
              <g key={h} strokeWidth="7" strokeLinecap="round">
                <title>{`${h}–${h + 1} Uhr: ${hours(m)}`}</title>
                <line x1={x0} y1={y0} x2={x1} y2={y1} stroke="#27272a" />
                {m > 0 && <line x1={x0} y1={y0} x2={x2} y2={y2} stroke={MOVIE} />}
              </g>
            );
          })}
          {[0, 6, 12, 18].map((h) => {
            const [x, y] = point(h, 93);
            return <text key={h} x={x} y={y} textAnchor="middle" dominantBaseline="central" fontSize="9" fill="#a1a1aa">{h}</text>;
          })}
        </svg>
        {type && <type.icon className="absolute inset-0 m-auto w-10 h-10 text-amber-400" />}
      </div>
      {type && <p className="text-center text-lg font-bold text-zinc-100 mt-1">{type.label}</p>}
    </Card>
  );
}

function WeekCard({ data }) {
  const max = Math.max(1, ...data.weekdays);
  const best = data.weekdays.indexOf(Math.max(...data.weekdays));
  return (
    <Card title="Wochentage">
      <div className="grid grid-cols-7">
        {data.weekdays.map((m, i) => (
          <div key={WEEKDAYS[i]} className="flex flex-col items-center" title={`${WEEKDAYS[i]}: ${hours(m)}`}>
            <div className="h-14 w-full flex items-center justify-center">
              {/* Area, not diameter, carries the value. */}
              <span className={`rounded-full ${i === best && m > 0 ? 'bg-amber-400' : 'bg-zinc-600'}`} style={{ width: `${Math.max(4, Math.sqrt(m / max) * 42)}px`, height: `${Math.max(4, Math.sqrt(m / max) * 42)}px` }} />
            </div>
            <span className="text-xs font-semibold text-zinc-300">{WEEKDAYS[i]}</span>
            <span className="text-[10px] text-zinc-500 tabular-nums">{m > 0 ? hours(m) : ' '}</span>
          </div>
        ))}
      </div>
    </Card>
  );
}

function Tiles({ totals }) {
  const tiles = [
    { icon: Clapperboard, n: totals.movies, label: 'Filme' },
    { icon: Tv, n: totals.episodes, label: 'Folgen' },
    { icon: CalendarDays, n: totals.active_days, label: 'Tage aktiv' },
    { icon: Flame, n: totals.streak, label: 'in Folge' },
  ];
  return (
    <div className="grid grid-cols-4 gap-2">
      {tiles.map((t) => (
        <div key={t.label} className="rounded-2xl bg-zinc-900 py-3 flex flex-col items-center">
          <t.icon className="w-5 h-5 text-amber-400" />
          <span className="text-2xl font-extrabold text-zinc-50 mt-1 tabular-nums">{t.n}</span>
          <span className="text-[10px] text-zinc-400">{t.label}</span>
        </div>
      ))}
    </div>
  );
}

function TopCard({ items }) {
  const max = items[0].minutes;
  return (
    <Card title="Meiste Zeit mit">
      <div className="space-y-2.5">
        {items.map((item) => (
          <div key={`${item.type}-${item.title}`} className="flex items-center gap-3">
            <Poster item={item} small className="w-11 shrink-0 !rounded-lg" />
            <div className="flex-1 min-w-0">
              <div className="flex justify-between gap-2 text-sm">
                <span className="truncate font-semibold text-zinc-100">{item.title}</span>
                <span className="shrink-0 text-zinc-400 tabular-nums">{hours(item.minutes)}</span>
              </div>
              <div className="mt-1.5 h-2 rounded-r" style={{ width: `${(item.minutes / max) * 100}%`, background: item.type === 'show' ? SHOW : MOVIE }} />
            </div>
          </div>
        ))}
      </div>
    </Card>
  );
}

function RecentCard({ items }) {
  return (
    <Card title="Zuletzt">
      <div className="flex gap-3 overflow-x-auto -mx-4 px-4 quiz-chipstrip">
        {items.map((item) => (
          <div key={item.id} className="w-24 shrink-0">
            <Poster item={item}>
              {item.percent < 90 && <PlayLink item={item} className="absolute right-1.5 bottom-2.5 w-11 h-11" />}
              <div className="absolute inset-x-0 bottom-0 h-1.5 bg-black/60">
                <div className="h-full bg-amber-400" style={{ width: `${item.percent}%` }} />
              </div>
            </Poster>
            <div className="mt-1.5 text-[11px] text-zinc-300 truncate">{item.title}</div>
            <div className="text-[10px] text-zinc-500">{item.episode || new Date(item.at * 1000).toLocaleDateString('de-DE', { day: 'numeric', month: 'short' })}</div>
          </div>
        ))}
      </div>
    </Card>
  );
}

function PeopleCard({ users, onSelectUser }) {
  const max = Math.max(1, ...users.map((u) => u.minutes));
  return (
    <Card title="Wer schaut am meisten">
      <div className="space-y-1">
        {users.map((u) => (
          <button key={u.id} type="button" onClick={() => onSelectUser(u.id)} className="w-full min-h-[48px] flex items-center gap-3 text-left rounded-xl active:bg-zinc-800">
            <Avatar user={u} className="w-9 h-9" />
            <span className="flex-1 min-w-0">
              <span className="flex justify-between gap-2 text-sm">
                <span className="truncate font-semibold text-zinc-100">{u.name}</span>
                <span className="shrink-0 text-zinc-400 tabular-nums">{hours(u.minutes)}</span>
              </span>
              <span className="block mt-1.5 h-2 rounded-r bg-amber-400" style={{ width: `${(u.minutes / max) * 100}%`, minWidth: 2 }} />
            </span>
          </button>
        ))}
      </div>
    </Card>
  );
}

export default function Viewing({ data, onSelectUser }) {
  if (!data.totals.minutes) {
    return (
      <Card className="py-14 text-center">
        <Popcorn className="w-10 h-10 mx-auto text-zinc-600" />
        <p className="mt-3 text-zinc-400">In diesem Zeitraum lief nichts</p>
      </Card>
    );
  }
  return (
    <div className="space-y-4">
      <TimeCard data={data} />
      <Tiles totals={data.totals} />
      {data.users && <PeopleCard users={data.users} onSelectUser={onSelectUser} />}
      <div className="grid md:grid-cols-2 gap-4">
        <div className="space-y-4 min-w-0">
          <ClockCard data={data} />
          <WeekCard data={data} />
        </div>
        <TopCard items={data.top} />
      </div>
      <RecentCard items={data.recent} />
    </div>
  );
}
