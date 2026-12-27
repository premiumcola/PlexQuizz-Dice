import { useRef, useState } from 'react';
import { Play, Square } from 'lucide-react';

// "Hörprobe testen": fetches a random theme and plays it. `fetchSample` → the sample, `srcOf(sample)`
// → its audio URL (or null), `caption(sample)` → the line shown below the buttons.
export default function ThemeSample({ fetchSample, srcOf, caption }) {
  const [sample, setSample] = useState(null);
  const [error, setError] = useState('');
  const [playing, setPlaying] = useState(false);
  const audioRef = useRef(null);

  const play = async () => {
    setError('');
    try {
      const s = await fetchSample();
      setSample(s);
      const src = srcOf(s);
      if (audioRef.current && src) {
        audioRef.current.src = src;
        audioRef.current.play().then(() => setPlaying(true)).catch(() => setPlaying(false));
      }
    } catch (e) {
      setSample(null);
      setError(e.status === 404 ? 'Noch keine Hörprobe vorhanden.' : (e.message || 'Fehler'));
    }
  };

  // Pause + rewind so the next play starts fresh.
  const stop = () => {
    const a = audioRef.current;
    if (a) { a.pause(); a.currentTime = 0; }
    setPlaying(false);
  };

  return (
    <>
      <audio ref={audioRef} className="hidden" onEnded={() => setPlaying(false)} />
      <div className="flex items-center gap-2 mt-3">
        <button
          type="button"
          onClick={play}
          className="flex-1 min-h-[44px] px-4 rounded-xl bg-zinc-800 text-amber-300 font-medium flex items-center justify-center gap-2 active:scale-[0.98] transition-transform"
        >
          <Play className="w-4 h-4 fill-amber-300" /> Hörprobe testen
        </button>
        <button
          type="button"
          onClick={stop}
          disabled={!playing}
          aria-label="Stopp"
          className="w-12 min-h-[44px] shrink-0 rounded-xl bg-zinc-700 text-zinc-100 flex items-center justify-center active:scale-[0.98] transition-transform disabled:opacity-40 disabled:cursor-not-allowed"
        >
          <Square className="w-4 h-4 fill-current" />
        </button>
      </div>
      {sample && <div className="mt-2 text-xs text-zinc-400 text-center truncate">♪ {caption(sample)}</div>}
      {error && <div className="mt-2 text-xs text-zinc-500 text-center">{error}</div>}
    </>
  );
}
