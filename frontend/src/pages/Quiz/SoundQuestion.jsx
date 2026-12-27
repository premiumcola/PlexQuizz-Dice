import { useEffect, useState } from 'react';
import { Play, Check, Music2, ExternalLink } from 'lucide-react';
import { scoreThemeGuess, answerThemeGuess, themeHint, getThemeReveal, themeArtUrl } from '../../api';
import { plexAppUrl } from '../../lib/plexLink';
import ThemeQuestion from './ThemeQuestion';
import { slotsFromSkeleton } from './hintTiles';

const thumbOf = (reveal) => (reveal?.ratingKey ? `/api/library/thumb/${reveal.ratingKey}` : null);
const infoOf = (reveal) => ({
  title: reveal?.title || null, year: null, cover_url: thumbOf(reveal), plex_url: reveal?.plex_url || null,
});

// Film-theme question: guess the film from its 30s iTunes preview. The title stays on the server;
// even the tile skeleton comes from there (level-0 hint).
export default function SoundQuestion({ question, ...rest }) {
  const id = question.question_id;
  const [slots, setSlots] = useState(null);

  useEffect(() => {
    let alive = true;
    themeHint(id, 0)
      .then((resp) => { if (alive) setSlots(slotsFromSkeleton(resp)); })
      .catch(() => { if (alive) setSlots([]); });
    return () => { alive = false; };
  }, [id]);

  return (
    <ThemeQuestion
      {...rest}
      mode="sound"
      heading="Welcher Film läuft hier?"
      audioSrc={question.preview_url}
      slots={slots}
      score={(text) => scoreThemeGuess(id, text)}
      answer={(text) => answerThemeGuess(id, text)}
      hint={(level) => themeHint(id, level)}
      toPct={(score) => score * 100}
      coverOf={thumbOf}
      // The film's wide Plex backdrop, token-hidden by question id (falls back to the poster).
      fanart={(level) => ({
        src: themeArtUrl(id),
        blur: Math.max(6, 28 - (level - 1) * 6),
        opacity: Math.min(0.5, 0.15 + (level - 1) * 0.12),
      })}
      correctInfo={infoOf}
      wrongInfo={() => getThemeReveal(id).then((d) => infoOf(d.reveal)).catch(() => infoOf(null))}
    >
      {(reveal) => <FilmReveal reveal={reveal} />}
    </ThemeQuestion>
  );
}

function FilmReveal({ reveal }) {
  const plexUrl = plexAppUrl(reveal.machineIdentifier, reveal.ratingKey) || reveal.plex_url;
  return (
    <>
      <div className="flex items-center gap-2 text-emerald-400 text-sm font-semibold mb-1">
        <Check className="w-4 h-4" /> Richtig!
      </div>
      <div className="text-zinc-100 font-semibold text-lg leading-tight">{reveal.title}</div>
      <div className="text-zinc-400 text-sm flex items-center gap-1.5 mt-0.5">
        <Music2 className="w-3.5 h-3.5 text-amber-400 shrink-0" />
        <span className="truncate">
          {[reveal.theme_title, reveal.composer].filter(Boolean).join(' · ')}
        </span>
      </div>
      <div className="grid gap-2 mt-3">
        {plexUrl && (
          <button
            type="button"
            onClick={() => { window.location.href = plexUrl; }}
            className="w-full min-h-[44px] px-4 rounded-xl bg-amber-400 text-zinc-950 font-semibold flex items-center justify-center gap-2 active:scale-[0.98] transition-transform"
          >
            <Play className="w-4 h-4 fill-zinc-950" /> In Plex abspielen
          </button>
        )}
        <div className="grid grid-cols-2 gap-2">
          {reveal.apple_url && (
            <a
              href={reveal.apple_url} target="_blank" rel="noopener noreferrer"
              className="min-h-[44px] px-3 rounded-xl bg-zinc-800 text-zinc-100 text-sm font-medium flex items-center justify-center gap-1.5 active:scale-[0.98] transition-transform"
            >
              <ExternalLink className="w-3.5 h-3.5 shrink-0" /> Apple Music
            </a>
          )}
          <a
            href={reveal.spotify_url} target="_blank" rel="noopener noreferrer"
            className="min-h-[44px] px-3 rounded-xl bg-zinc-800 text-zinc-100 text-sm font-medium flex items-center justify-center gap-1.5 active:scale-[0.98] transition-transform"
          >
            <ExternalLink className="w-3.5 h-3.5 shrink-0" /> Spotify
          </a>
        </div>
      </div>
    </>
  );
}
