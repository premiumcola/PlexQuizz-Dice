import { useEffect, useRef, useState } from 'react';
import { Play, Pause, Check, X, Lightbulb } from 'lucide-react';
import { playSound } from './audio';
import WaveStage from './WaveStage';
import WuerfelInput from './WuerfelInput';
import { lockedFromHint } from './hintTiles';

// One theme-song question, shared by films (SoundQuestion) and series (SeriesQuestion): stream the
// theme (user-gesture Play, iOS-safe), type the title, watch a debounced live match meter, and on an
// accepted/correct guess see the reveal, then auto-advance. A wrong submit reveals NOTHING and
// advances. Mount with a key per question; the state is never reset in place.
//
// The wrappers supply what differs:
//   heading, audioSrc, slots (null while loading), score/answer(text), hint(level)
//   toPct(score)          → meter percentage (films score 0..1, series 0..100)
//   coverOf(reveal)       → the big image on a correct answer
//   fanart(hintLevel)     → {src, blur, opacity} of the blurred hint behind the waves
//   correctInfo(reveal)   → title/year/cover/link of the result entry
//   wrongInfo()           → the same for a miss, may be async (captured for the Auflösung only)
//   children(reveal)      → the reveal card's content

const DEBOUNCE_MS = 400;
const REVEAL_MS = 6000; // big reveal — hold it long enough to see the cover + tap the links
const WRONG_MS = 1400;

export default function ThemeQuestion({
  mode, heading, audioSrc, slots, score, answer, hint, toPct, coverOf, fanart, correctInfo, wrongInfo,
  soundOn = true, paused = false, onResolved, children,
}) {
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(0); // 0..1
  const [guess, setGuess] = useState('');
  const [meter, setMeter] = useState({ score: 0, accepted: false });
  const [resolved, setResolved] = useState(null); // null | 'correct' | 'wrong'
  const [reveal, setReveal] = useState(null);
  const [locked, setLocked] = useState({});
  const [hintLevel, setHintLevel] = useState(0);

  const audioRef = useRef(null);
  const debounceRef = useRef(null);
  const advanceRef = useRef(null);
  const resolvedRef = useRef(false);

  useEffect(() => {
    const a = audioRef.current;
    return () => {
      clearTimeout(debounceRef.current);
      clearTimeout(advanceRef.current);
      a.pause();
    };
  }, []);

  const stopAudio = () => {
    const a = audioRef.current;
    if (a) a.pause();
    setPlaying(false);
  };

  // Parent pause (quit overlay): stop the preview; the user re-taps Play to resume.
  useEffect(() => {
    if (paused) stopAudio();
  }, [paused]);

  const togglePlay = () => {
    const a = audioRef.current;
    if (!a) return;
    if (a.paused) {
      a.play().then(() => setPlaying(true)).catch(() => setPlaying(false));
    } else {
      a.pause();
      setPlaying(false);
    }
  };

  const seek = (frac) => {
    const a = audioRef.current;
    if (a && a.duration) a.currentTime = frac * a.duration;
  };

  const resolveCorrect = (rev) => {
    if (resolvedRef.current) return;
    resolvedRef.current = true;
    stopAudio();
    setReveal(rev);
    setResolved('correct');
    if (soundOn) playSound('correct');
    const info = { mode, hints: hintLevel, ...correctInfo(rev) };
    advanceRef.current = setTimeout(() => onResolved(true, info), REVEAL_MS);
  };

  const resolveWrong = async () => {
    if (resolvedRef.current) return;
    resolvedRef.current = true;
    stopAudio();
    setResolved('wrong');
    if (soundOn) playSound('loser');
    // The answer is captured for the post-round Auflösung, NOT shown mid-round (HARD RULE). Advance
    // only after it settled, so it is never lost.
    const info = { mode, hints: hintLevel, ...await wrongInfo() };
    advanceRef.current = setTimeout(() => onResolved(false, info), WRONG_MS);
  };

  const onGuess = (value) => {
    setGuess(value);
    if (resolvedRef.current) return;
    clearTimeout(debounceRef.current);
    const text = value.trim();
    if (!text) { setMeter({ score: 0, accepted: false }); return; }
    debounceRef.current = setTimeout(async () => {
      try {
        const res = await score(text);
        if (resolvedRef.current) return;
        setMeter(res);
        if (res.accepted) {
          // Auto-win: fetch the reveal and resolve correct.
          const ans = await answer(text);
          if (ans.correct && ans.reveal) resolveCorrect(ans.reveal);
        }
      } catch {
        /* transient — keep typing */
      }
    }, DEBOUNCE_MS);
  };

  const submit = async () => {
    if (resolvedRef.current || !guess.trim()) return;
    try {
      const ans = await answer(guess.trim());
      if (ans.correct && ans.reveal) resolveCorrect(ans.reveal);
      else resolveWrong();
    } catch (e) {
      if (e.status) resolveWrong(); // no status = offline → the guess stays, try again
    }
  };

  // Hint 1 fades in the (very blurred) cover only — no letters yet; letters start at hint 2 and
  // accumulate. Each hint clears the typed guess (WuerfelInput resets on `locked` change), keeps the
  // revealed letters, adds the next batch, and de-blurs the cover a little.
  const onHint = async () => {
    if (resolvedRef.current || !slots) return;
    const lvl = hintLevel + 1;
    try {
      const resp = await hint(lvl - 1);
      setLocked(lockedFromHint(resp, slots));
      setHintLevel(lvl);
      setMeter({ score: 0, accepted: false });
    } catch { /* ignore */ }
  };

  const meterPct = Math.max(0, Math.min(100, Math.round(toPct(meter.score || 0))));
  const meterColor = meter.accepted ? '#22c55e' : '#f5a623';

  const cover = resolved === 'correct' ? coverOf(reveal) : null;
  // Fades in from hint 1 and de-blurs/brightens a little per hint, never fully sharp before solved.
  const art = hintLevel > 0 && resolved == null ? fanart(hintLevel) : null;

  return (
    <div className="flex flex-col h-full min-h-0">
      <audio
        ref={audioRef}
        src={audioSrc}
        playsInline
        preload="auto"
        onTimeUpdate={(e) => {
          const a = e.currentTarget;
          if (a.duration) setProgress(a.currentTime / a.duration);
        }}
        onPause={() => setPlaying(false)} // also when iOS interrupts playback
        onEnded={() => setPlaying(false)}
      />

      {/* Consistent question header */}
      <div className="shrink-0 flex items-center gap-3 mb-3 min-h-[2rem]">
        <h2 className="text-lg font-semibold text-zinc-100 leading-tight">{heading}</h2>
      </div>

      {/* Audio stage: calm waves + big Play/Pause; on a correct answer the cover fills it BIG. */}
      <div className="relative flex-1 min-h-0 rounded-2xl bg-zinc-900 overflow-hidden flex items-center justify-center">
        {cover ? (
          <img
            src={cover}
            alt=""
            className="max-h-full max-w-full object-contain rounded-xl"
            style={{ boxShadow: '0 0 44px rgba(245,166,35,0.4)' }}
            onError={(e) => { e.currentTarget.style.display = 'none'; }}
          />
        ) : (
          <>
            {art && (
              <>
                <img
                  src={art.src}
                  alt=""
                  aria-hidden="true"
                  className="absolute inset-0 w-full h-full object-cover transition-[filter,opacity] duration-700"
                  style={{ filter: `blur(${art.blur}px)`, opacity: art.opacity }}
                  onError={(e) => { e.currentTarget.style.display = 'none'; }}
                />
                {/* subtle scrim so the waves + Play button stay readable over the fanart */}
                <div className="absolute inset-0 bg-zinc-950/40" />
              </>
            )}
            <WaveStage playing={playing} />
            <div className="relative z-10 flex flex-col items-center gap-4">
              <button
                type="button"
                onClick={togglePlay}
                aria-label={playing ? 'Pause' : 'Abspielen'}
                className="w-20 h-20 rounded-full bg-[#f5a623] text-zinc-950 flex items-center justify-center shadow-lg shadow-amber-400/30 active:scale-95 transition-transform"
              >
                {playing ? <Pause className="w-9 h-9 fill-zinc-950" /> : <Play className="w-9 h-9 fill-zinc-950 ml-1" />}
              </button>
            </div>
          </>
        )}
      </div>

      {/* Scrub bar */}
      <input
        type="range"
        min={0}
        max={1}
        step={0.001}
        value={progress}
        onChange={(e) => seek(parseFloat(e.target.value))}
        aria-label="Position"
        className="w-full mt-3 accent-[#f5a623] h-2"
      />

      {/* Answer area */}
      {resolved === 'correct' && reveal ? (
        <div className="mt-3 rounded-2xl bg-zinc-900 ring-1 ring-emerald-500/30 p-4">
          {children(reveal)}
        </div>
      ) : resolved === 'wrong' ? (
        <div className="mt-3 rounded-2xl bg-zinc-900 ring-1 ring-rose-500/30 p-4 flex items-center gap-2 text-rose-300 min-h-[80px]">
          <X className="w-5 h-5 shrink-0" />
          <span className="font-medium">Leider falsch — weiter geht's…</span>
        </div>
      ) : (
        <div className="mt-3">
          {slots && slots.length > 0 ? (
            <WuerfelInput slots={slots} lockedLetters={locked} onGuessChange={onGuess} onSubmit={submit} disabled={false} />
          ) : (
            <div className="h-11 flex items-center justify-center text-zinc-600 text-sm">…</div>
          )}
          {/* Live match meter */}
          <div className="mt-3 flex items-center gap-3">
            <div className="flex-1 h-2 rounded-full bg-zinc-800 overflow-hidden">
              <div className="h-full rounded-full transition-[width] duration-200" style={{ width: `${meterPct}%`, background: meterColor }} />
            </div>
            <span className="text-xs tabular-nums font-medium" style={{ color: meterColor }}>{meterPct}%</span>
          </div>
          <div className="grid grid-cols-4 gap-2 mt-3">
            <button type="button" onClick={onHint} className="col-span-1 min-h-[44px] rounded-xl bg-zinc-800 text-amber-300 text-sm font-medium flex items-center justify-center gap-1 active:scale-[0.98] transition-transform">
              <Lightbulb className="w-4 h-4" /> Tipp
            </button>
            <button type="button" onClick={resolveWrong} className="col-span-1 min-h-[44px] rounded-xl bg-zinc-800 text-zinc-300 text-sm font-medium active:scale-[0.98] transition-transform">
              Skip
            </button>
            <button type="button" onClick={submit} disabled={!guess.trim()} className="col-span-2 min-h-[44px] rounded-xl bg-amber-400 text-zinc-950 font-semibold flex items-center justify-center gap-2 disabled:opacity-40 active:scale-[0.98] transition-transform">
              <Check className="w-4 h-4" /> Prüfen
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
