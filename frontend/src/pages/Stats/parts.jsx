import { useState } from 'react';
import { Clapperboard, Play, Tv } from 'lucide-react';
import { plexAppUrl } from '../../lib/plexLink';

export const MOVIE = '#f5a623';
export const SHOW = '#3987e5';

// The phone app takes plex:// links; a desktop browser may have no handler for them, so it gets
// the hosted web app, which also works away from the LAN.
export function plexHref({ machine_id: machine, rating_key: key, type, plex_type: plexType }) {
  if (!machine || !key) return null;
  if (window.matchMedia('(pointer: coarse)').matches) {
    return plexAppUrl(machine, key, plexType || (type === 'show' ? 2 : 1));
  }
  return `https://app.plex.tv/desktop/#!/server/${machine}/details?key=${encodeURIComponent(`/library/metadata/${key}`)}`;
}

export function hours(minutes) {
  if (minutes < 60) return `${Math.round(minutes)} min`;
  const h = minutes / 60;
  return `${h < 10 ? h.toFixed(1).replace('.', ',') : Math.round(h)} h`;
}

export function shortDays(days) {
  if (days == null) return null;
  if (days < 1) return '< 1 T';
  if (days < 60) return `${Math.round(days)} T`;
  return `${Math.round(days / 30)} M`;
}

export function Card({ title, right = null, className = '', children }) {
  return (
    <section className={`rounded-3xl bg-zinc-900 p-4 sm:p-5 min-w-0 ${className}`}>
      {(title || right) && (
        <div className="flex items-center justify-between gap-3 mb-3 min-h-[24px]">
          <h2 className="text-sm font-semibold text-zinc-300">{title}</h2>
          {right}
        </div>
      )}
      {children}
    </section>
  );
}

const TINTS = ['#7c2d12', '#1e3a5f', '#14532d', '#581c87', '#713f12', '#831843', '#134e4a', '#3730a3'];

// Tries each poster source in turn (own Plex artwork, then TMDB) and ends at a titled colour tile.
export function Poster({ item, small = false, className = '', children }) {
  const [failed, setFailed] = useState(0);
  const src = item.posters?.[failed];
  const Icon = item.type === 'show' ? Tv : Clapperboard;
  const tint = TINTS[[...(item.title || '')].reduce((n, c) => n + c.charCodeAt(0), 0) % TINTS.length];
  return (
    <div className={`relative aspect-[2/3] rounded-xl overflow-hidden bg-zinc-800 ${className}`}>
      {src ? (
        <img key={src} src={src} alt={item.title} loading="lazy" onError={() => setFailed(failed + 1)} className="absolute inset-0 w-full h-full object-cover" />
      ) : (
        <div className="absolute inset-0 p-2 flex flex-col justify-center items-center gap-1.5 text-center" style={{ background: `linear-gradient(160deg, ${tint}, #18181b)` }}>
          <Icon className="w-5 h-5 text-white/50 shrink-0" />
          {!small && <span className="text-[11px] leading-tight font-semibold text-white/90 line-clamp-4 break-words max-w-full">{item.title}</span>}
        </div>
      )}
      {children}
    </div>
  );
}

export function PlayLink({ item, className = '' }) {
  const href = plexHref(item);
  if (!href) return null;
  return (
    <a
      href={href}
      target={href.startsWith('http') ? '_blank' : undefined}
      rel="noopener noreferrer"
      aria-label={`${item.title} in Plex öffnen`}
      className={`flex items-center justify-center rounded-full bg-amber-400 text-zinc-950 shadow-lg shadow-black/50 active:scale-95 transition-transform ${className}`}
    >
      <Play className="w-1/2 h-1/2 fill-current" />
    </a>
  );
}

export function Avatar({ user, className = 'w-10 h-10' }) {
  const [broken, setBroken] = useState(false);
  if (user.thumb && !broken) {
    return <img src={user.thumb} alt="" onError={() => setBroken(true)} className={`${className} rounded-full object-cover shrink-0`} />;
  }
  return (
    <span className={`${className} rounded-full bg-zinc-700 text-zinc-100 text-sm font-bold flex items-center justify-center shrink-0`}>
      {(user.name || '?').slice(0, 1).toUpperCase()}
    </span>
  );
}

export function Pills({ options, value, onChange, label }) {
  return (
    <div role="group" aria-label={label} className="flex gap-1 p-1 rounded-2xl bg-zinc-900">
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          aria-pressed={value === o.id}
          onClick={() => onChange(o.id)}
          className={`flex-1 min-h-[44px] px-4 rounded-xl text-sm font-semibold flex items-center justify-center gap-2 whitespace-nowrap transition-colors ${value === o.id ? 'bg-amber-400 text-zinc-950' : 'text-zinc-400 active:text-zinc-200'}`}
        >
          {o.icon && <o.icon className="w-4 h-4" />}
          {o.label}
        </button>
      ))}
    </div>
  );
}
