import { useMemo } from 'react';
import { Play, Check, ExternalLink } from 'lucide-react';
import { scoreSeriesGuess, answerSeriesGuess, seriesHint } from '../../api';
import ThemeQuestion from './ThemeQuestion';
import { slotsFromTitle } from './hintTiles';

// Series-theme question: guess the show from its Plex theme. Unlike films, the title is known
// client-side (it came from /eligible), and the reveal links to Plex + IMDB only.
export default function SeriesQuestion({ show, ...rest }) {
  const id = show.ratingKey;
  const slots = useMemo(() => slotsFromTitle(show.title), [show.title]);
  return (
    <ThemeQuestion
      {...rest}
      mode="series"
      heading="Welche Serie ist das?"
      audioSrc={`/api/series/theme/${id}`}
      slots={slots}
      score={(text) => scoreSeriesGuess(id, text)}
      answer={(text) => answerSeriesGuess(id, text)}
      hint={(level) => seriesHint(id, level)}
      toPct={(score) => score}
      coverOf={(reveal) => reveal?.poster_url || show.thumb_url || null}
      // The show's wide backdrop, token-hidden (falls back to the poster).
      fanart={(level) => ({
        src: `/api/series/thumb/${id}?art=1`,
        blur: Math.max(6, 30 - level * 6),
        opacity: Math.min(0.5, 0.15 + level * 0.1),
      })}
      correctInfo={(reveal) => ({
        title: reveal?.title || show.title || null,
        year: reveal?.year ?? show.year ?? null,
        cover_url: reveal?.poster_url || show.thumb_url || null,
        plex_url: reveal?.plex_url || null,
      })}
      wrongInfo={() => ({
        title: show.title || null, year: show.year ?? null, cover_url: show.thumb_url || null, plex_url: null,
      })}
    >
      {(reveal) => (
        <>
          <div className="flex items-center gap-1.5 text-emerald-400 text-sm font-semibold mb-0.5"><Check className="w-4 h-4" /> Richtig!</div>
          <div className="text-zinc-100 font-semibold text-lg leading-tight truncate">{reveal.title}</div>
          {reveal.year && <div className="text-zinc-500 text-sm tabular-nums">{reveal.year}</div>}
          <div className="grid grid-cols-2 gap-2 mt-3">
            <a href={reveal.plex_url} target="_blank" rel="noopener noreferrer"
              className="min-h-[44px] px-3 rounded-xl bg-amber-400 text-zinc-950 font-semibold flex items-center justify-center gap-1.5 active:scale-[0.98] transition-transform">
              <Play className="w-4 h-4 fill-zinc-950" /> In Plex öffnen
            </a>
            <a href={reveal.imdb_url} target="_blank" rel="noopener noreferrer"
              className="min-h-[44px] px-3 rounded-xl bg-zinc-800 text-zinc-100 text-sm font-medium flex items-center justify-center gap-1.5 active:scale-[0.98] transition-transform">
              <ExternalLink className="w-3.5 h-3.5 shrink-0" /> IMDB
            </a>
          </div>
        </>
      )}
    </ThemeQuestion>
  );
}
