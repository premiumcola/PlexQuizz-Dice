import { useEffect, useRef } from 'react';
import DifficultyIcon from '../../components/DifficultyIcon';
import { MODE_CATEGORY } from './util';

// Per-question attempt history for the chip strip, reconstructed from the server status (no new
// client state): each entry true = right, false = wrong, in attempt order; [] = not yet answered.
// A resolved question got its LAST attempt right and every earlier attempt wrong; a forced-resolve
// (skipped after 5 tries) or still-unresolved retry question has only wrong attempts so far.
function resultDots(st) {
  if (!st || !st.attempts) return [];
  if (st.forced_resolve) return Array(st.attempts).fill(false);
  if (st.resolved) {
    if (st.first_try_correct) return [true];
    return [...Array(Math.max(0, st.attempts - 1)).fill(false), true];
  }
  return Array(st.attempts).fill(false);
}

// Flat single-row progress strip. One chip per question encodes: the attempt history (dots, red =
// wrong / green = right, in chronological order — a re-asked question shows its full sequence), the
// difficulty (DifficultyIcon above the chip → a difficulty profile across the whole row), and the
// CURRENT question (a wider accent tile with position, category and a prominent difficulty icon).
// Horizontally scrollable with the active tile auto-centred when 20 questions overflow one iPhone row.
export default function ChipStrip({ questions, statusMap, currentQid }) {
  const total = questions.length;
  const currentIndex = questions.findIndex((qq) => qq.id === currentQid);
  const activeRef = useRef(null);

  // Keep the active tile centred as the quiz advances. block:'nearest' stops it scrolling the page.
  useEffect(() => {
    activeRef.current?.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' });
  }, [currentQid]);

  return (
    <div
      aria-label="Fragen-Fortschritt"
      className="quiz-chipstrip shrink-0 flex items-end gap-1.5 overflow-x-auto bg-zinc-900 py-2"
      style={{ paddingInline: 'max(0.75rem, env(safe-area-inset-left))' }}
    >
      {questions.map((qq, i) => {
        // Questions carry a 1-3 tier; TODO: default to 2 (mittel) if a future question type omits it.
        const level = Math.max(1, Math.min(3, qq.tier || qq.difficulty || 2));
        if (qq.id === currentQid) {
          return (
            <div
              key={qq.id}
              ref={activeRef}
              aria-current="step"
              aria-label={`Frage ${currentIndex + 1} von ${total} · ${MODE_CATEGORY[qq.mode] || 'Frage'}`}
              className="shrink-0 flex flex-col items-center justify-center gap-0.5 rounded-xl bg-[#f5a623] px-3 py-1 text-zinc-950"
            >
              <span className="text-[9px] font-bold uppercase tracking-wide leading-none">{MODE_CATEGORY[qq.mode] || 'Frage'}</span>
              <span className="text-sm font-extrabold tabular-nums leading-none">{currentIndex + 1} / {total}</span>
              {/* Dark accent: the tile background IS #f5a623, so filled bars must contrast here. */}
              <DifficultyIcon level={level} accent="#18181b" className="w-9 text-zinc-950" />
            </div>
          );
        }
        const dots = resultDots(statusMap[qq.id]);
        return (
          <div key={qq.id} className="shrink-0 flex flex-col items-center gap-1">
            <DifficultyIcon level={level} className="w-7 text-zinc-500" />
            <div className="flex items-center justify-center gap-0.5 rounded-lg bg-zinc-800 px-1.5 min-h-[20px] min-w-[20px]">
              {dots.length === 0 ? (
                <span className="w-1.5 h-1.5 rounded-full" style={{ border: '1.5px solid #52525b' }} aria-hidden="true" />
              ) : (
                dots.map((ok, di) => (
                  <span
                    key={di}
                    className="w-1.5 h-1.5 rounded-full"
                    style={{ background: ok ? '#22c55e' : '#ef4444' }}
                    aria-hidden="true"
                  />
                ))
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
