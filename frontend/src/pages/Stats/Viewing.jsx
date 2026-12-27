import { Fragment, useState } from 'react';
import {
  CalendarDays, Clapperboard, Clock, Flame, Moon, MoonStar, Popcorn, Sun, Sunrise, TrendingDown, TrendingUp, Tv,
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

function BarTitles({ items }) {
  return (
    <div className="mt-4 flex gap-3 overflow-x-auto -mx-4 px-4 sm:-mx-5 sm:px-5 quiz-chipstrip">
      {items.map((item) => (
        <div key={`${item.type}-${item.title}`} className="w-24 shrink-0">
          <Poster item={item}>
            <PlayLink item={item} className="absolute right-1.5 bottom-1.5 w-11 h-11" />
          </Poster>
          <div className="mt-1.5 text-[11px] text-zinc-300 truncate">{item.title}</div>
          <div className="flex items-center gap-1.5 text-[10px] text-zinc-500">
            <i className="w-2 h-2 rounded-sm" style={{ background: item.type === 'show' ? SHOW : MOVIE }} />{hours(item.minutes)}
          </div>
        </div>
      ))}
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
      {/* The buttons touch each other (gap inside the bar), so a finger never lands between two. */}
      <div className="mt-4 flex items-end h-32">
        {bars.map((b, i) => (
          <button
            key={b.date}
            type="button"
            aria-pressed={picked === i}
            aria-label={`${barLabel(b.date, bucket)}: ${hours(b.movie + b.show)}`}
            onClick={() => setPicked(picked === i ? null : i)}
            className={`flex-1 min-w-0 h-full px-px flex flex-col justify-end items-center gap-0.5 rounded-lg transition-opacity [@media(hover:hover)]:hover:bg-zinc-800/60 ${picked == null || picked === i ? '' : 'opacity-35'}`}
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
      {active && active.items.length > 0 && <BarTitles key={active.date} items={active.items} />}
    </Card>
  );
}

const INNER = 38;
const OUTER = 82;

const polar = (turn, r) => {
  const a = turn * 2 * Math.PI - Math.PI / 2;
  return [100 + r * Math.cos(a), 100 + r * Math.sin(a)];
};
const xy = (turn, r) => polar(turn, r).map((v) => v.toFixed(2)).join(' ');

// Ring segment between two angles (in turns) and two radii.
function wedge(from, to, r1, r2) {
  return `M${xy(from, r1)} L${xy(from, r2)} A${r2} ${r2} 0 0 1 ${xy(to, r2)} L${xy(to, r1)} A${r1} ${r1} 0 0 0 ${xy(from, r1)}Z`;
}

// Closed soft curve through the points (Catmull-Rom as Béziers).
function softRing(points) {
  const n = points.length;
  const at = (i) => points[(i + n) % n];
  const part = (i) => {
    const [p0, p1, p2, p3] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    const c1 = p1.map((v, k) => (v + (p2[k] - p0[k]) / 6).toFixed(2));
    const c2 = p2.map((v, k) => (v - (p3[k] - p1[k]) / 6).toFixed(2));
    return `C${c1.join(' ')} ${c2.join(' ')} ${p2.map((v) => v.toFixed(2)).join(' ')}`;
  };
  return `M${points[0].map((v) => v.toFixed(2)).join(' ')} ${points.map((_, i) => part(i)).join(' ')}Z`;
}

// 24-hour dial, clockwise from midnight on top. Hours nobody watches shrink to slivers and busy
// ones get the room; length is compressed the same way (square root), so quiet hours stay visible.
// Films sit inside, series outside; the light curve is the average rhythm of the other users.
function ClockCard({ data }) {
  const { movie, show } = data.hours;
  const sums = movie.map((m, h) => m + show[h]);
  const total = sums.reduce((x, y) => x + y, 0);
  const others = data.compare?.hours;
  const max = Math.max(...sums.map((s) => s / total), ...(others || []));
  const level = (share) => Math.sqrt(share / max);
  const widths = sums.map((s, h) => 0.12 + level(Math.max(s / total, others?.[h] || 0)));
  const all = widths.reduce((x, y) => x + y, 0);
  const edges = widths.reduce((acc, w) => [...acc, acc[acc.length - 1] + w / all], [0]);
  const type = TYPES[data.viewer_type];
  // Label an hour only where the previous label leaves room; midnight is always named.
  const labels = [0];
  for (let h = 1; h < 24; h += 1) {
    if (edges[h] - edges[labels[labels.length - 1]] >= 0.07 && 1 - edges[h] >= 0.07) labels.push(h);
  }
  return (
    <Card title="Uhrzeit" right={<Legend />}>
      <div className="relative max-w-[300px] mx-auto">
        <svg viewBox="0 0 200 200" className="w-full" role="img" aria-label="Geschaute Zeit je Stunde des Tages">
          {sums.map((sum, h) => {
            const gap = Math.min(0.0025, (edges[h + 1] - edges[h]) * 0.15);
            const [from, to] = [edges[h] + gap, edges[h + 1] - gap];
            const end = INNER + level(sum / total) * (OUTER - INNER);
            const mid = INNER + (end - INNER) * (sum ? movie[h] / sum : 0);
            return (
              <g key={h}>
                <title>{`${h}–${h + 1} Uhr: Filme ${hours(movie[h])}, Serien ${hours(show[h])}`}</title>
                <path d={wedge(from, to, INNER, OUTER)} fill="#27272a" />
                {movie[h] > 0 && <path d={wedge(from, to, INNER, mid)} fill={MOVIE} />}
                {show[h] > 0 && <path d={wedge(from, to, Math.min(mid + (movie[h] > 0 ? 1 : 0), end), end)} fill={SHOW} />}
              </g>
            );
          })}
          {others && (
            <path d={softRing(others.map((share, h) => polar((edges[h] + edges[h + 1]) / 2, INNER + level(share) * (OUTER - INNER))))} fill="none" stroke="#f4f4f5" strokeWidth="1.5" strokeLinejoin="round" />
          )}
          {labels.map((h) => {
            const [x, y] = polar(edges[h], 92);
            return <text key={h} x={x} y={y} textAnchor="middle" dominantBaseline="central" fontSize="9" fill="#a1a1aa">{h}</text>;
          })}
        </svg>
        <type.icon className="absolute inset-0 m-auto w-9 h-9 text-amber-400" />
      </div>
      <p className="text-center text-lg font-bold text-zinc-100 mt-1">{type.label}</p>
      {data.compare && (
        <div className="mt-3 grid grid-cols-4 gap-1">
          {Object.entries(TYPES).map(([id, t]) => (
            <div key={id} title={t.label} className={`rounded-2xl py-2 flex flex-col items-center gap-0.5 ${id === data.viewer_type ? 'bg-zinc-800' : ''}`}>
              <t.icon className={`w-5 h-5 ${id === data.viewer_type ? 'text-amber-400' : 'text-zinc-500'}`} />
              <span className="text-sm font-bold text-zinc-200 tabular-nums">{Math.round(data.compare.types[id] * 100)} %</span>
            </div>
          ))}
          <span className="col-span-4 mt-1 flex items-center justify-center gap-1.5 text-[11px] text-zinc-500"><i className="w-4 h-0.5 bg-zinc-200" />die anderen</span>
        </div>
      )}
    </Card>
  );
}

const METRICS = {
  minutes: { label: 'Zeit', icon: Clock },
  movies: { label: 'Filmanteil', icon: Clapperboard },
  night: { label: 'Nachts', icon: MoonStar },
  weekend: { label: 'Wochenende', icon: CalendarDays },
};

function CompareCard({ metrics, person }) {
  return (
    <Card
      title="Im Vergleich"
      right={(
        <div className="flex gap-3 text-xs text-zinc-400">
          <span className="flex items-center gap-1.5"><i className="w-3 h-3 rounded-full bg-amber-400" />{person}</span>
          <span className="flex items-center gap-1.5"><i className="w-1 h-3.5 rounded-full bg-zinc-200" />Ø andere</span>
        </div>
      )}
    >
      <div className="space-y-3">
        {metrics.map((m) => {
          const { label, icon: Icon } = METRICS[m.id];
          // Time has no natural end, so its longer value sets the scale; shares run to 100 %.
          const end = m.id === 'minutes' ? Math.max(m.me, m.others) * 1.08 : 1;
          const text = (v) => (m.id === 'minutes' ? hours(v) : `${Math.round(v * 100)} %`);
          return (
            <div key={m.id} className="flex items-center gap-3">
              <Icon className="w-5 h-5 text-zinc-400 shrink-0" />
              <div className="flex-1 min-w-0">
                <div className="flex justify-between text-xs">
                  <span className="text-zinc-300">{label}</span>
                  <span className="tabular-nums text-zinc-500"><b className="text-zinc-100">{text(m.me)}</b> · {text(m.others)}</span>
                </div>
                <div className="relative mt-1.5 mx-1.5 h-4">
                  <div className="absolute inset-x-0 top-1.5 h-1 rounded-full bg-zinc-800" />
                  <span className="absolute top-0 w-1 h-4 -ml-0.5 rounded-full bg-zinc-200" style={{ left: `${(m.others / end) * 100}%` }} />
                  <span className="absolute top-0.5 w-3 h-3 -ml-1.5 rounded-full bg-amber-400 ring-2 ring-zinc-900" style={{ left: `${(m.me / end) * 100}%` }} />
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </Card>
  );
}

function WeekCard({ data }) {
  const rows = [
    { id: 'movie', icon: Clapperboard, label: 'Filme', color: MOVIE },
    { id: 'show', icon: Tv, label: 'Serien', color: SHOW },
  ];
  // One scale for both rows, so a film dot and a series dot of the same size mean the same time.
  const max = Math.max(1, ...data.weekdays.movie, ...data.weekdays.show);
  const sums = WEEKDAYS.map((_, i) => data.weekdays.movie[i] + data.weekdays.show[i]);
  const best = sums.indexOf(Math.max(...sums));
  return (
    <Card title="Wochentage">
      <div className="grid grid-cols-[20px_repeat(7,minmax(0,1fr))] items-center text-center">
        {rows.map((row) => (
          <Fragment key={row.id}>
            <row.icon className="w-4 h-4" style={{ color: row.color }} aria-label={row.label} />
            {data.weekdays[row.id].map((m, i) => (
              // Area, not diameter, carries the value.
              <div key={WEEKDAYS[i]} className="h-11 flex items-center justify-center" title={`${WEEKDAYS[i]}, ${row.label}: ${hours(m)}`}>
                <span className="rounded-full" style={{ width: Math.max(3, Math.sqrt(m / max) * 38), height: Math.max(3, Math.sqrt(m / max) * 38), background: m > 0 ? row.color : '#3f3f46' }} />
              </div>
            ))}
          </Fragment>
        ))}
        <span />
        {WEEKDAYS.map((d, i) => (
          <span key={d} className={`text-xs pt-1 ${i === best && sums[i] > 0 ? 'font-bold text-zinc-50' : 'text-zinc-400'}`}>
            {d}
            <span className="block text-[10px] font-normal text-zinc-500 tabular-nums">{sums[i] > 0 ? hours(sums[i]) : ' '}</span>
          </span>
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

export default function Viewing({ data, person, onSelectUser }) {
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
        <div className="space-y-4 min-w-0">
          {data.compare && <CompareCard metrics={data.compare.metrics} person={person} />}
          <TopCard items={data.top} />
        </div>
      </div>
      <RecentCard items={data.recent} />
    </div>
  );
}
