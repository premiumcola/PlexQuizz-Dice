import { MousePointerClick, User } from 'lucide-react';
import { OPTIONS_ARE_PERSONS, OPTIONS_BLUR_NAME_BANDS, ANSWER_IS_MOVIE } from './util';
import NameBands from './NameBands';

// Title→poster question prints the answer title on the cover, so every candidate is blurred while
// unanswered. Blur radius (px) — strong enough that printed titles are illegible, while artwork and
// colours stay distinguishable. Easy to tune: raise for more obscurity, lower for less.
const GIVEAWAY_BLUR_PX = 7;

// Dark-Panel option. Unselected = zinc; selected (not locked) = amber outline;
// reveal = emerald (correct) / rose (wrong chosen).
export default function OptionButton({ option, mode, fill, selected, locked, reveal, revealCorrect, onTap, hint, btnRef, flash, coverWidth }) {
  let cls = 'border-2 border-zinc-700 bg-zinc-800/60 text-zinc-100';
  let anim;
  if (!locked && selected) {
    // Selection: an accent (#f5a623) border drawn INSIDE the cell (border-box → never wider than
    // the cell) plus an accent fill and a soft glow for elevation. NO scale transform — a zoom would
    // push the card past its grid cell and the overflow-hidden option area would clip the poster top
    // and the "Nochmal tippen" hint (the reported bug). Border width stays constant across states so
    // the poster never reflows.
    cls = 'border-[3px] border-[#f5a623] bg-[#f5a623]/25 text-amber-100 shadow-[0_0_12px_rgba(245,166,35,0.45)]';
  }
  if (locked && reveal) {
    const isCorrect = reveal.correctIds.includes(option.id);
    const isChosen = reveal.chosenIds.has(option.id);
    if (isCorrect) {
      cls = 'border-2 border-emerald-400 bg-emerald-500/20 text-zinc-100';
      if (isChosen) anim = 'pfCorrect 0.4s ease';
    } else if (isChosen) {
      cls = 'border-2 border-rose-500 bg-rose-500/20 text-zinc-100';
      anim = 'pfWrong 0.3s ease';
    } else {
      cls = 'border-2 border-zinc-700 bg-zinc-800/60 text-zinc-100 opacity-50';
    }
  }
  const isImage = option.kind === 'image';
  // The film title is the hidden answer only for ANSWER_IS_MOVIE modes → reveal it on the CORRECT
  // cover (never for attribute/person modes, where the title is the visible subject).
  const isCorrectOption = !!(locked && reveal && reveal.correctIds.includes(option.id));
  const titleReveal = isImage && revealCorrect && isCorrectOption && ANSWER_IS_MOVIE.has(mode);
  // Image options sit in a measured 2:3 grid cell (useFitCovers sizes the column to coverWidth): the
  // button fills that column and an aspect-[2/3] box, so object-cover shows the WHOLE poster with no
  // stretch and no crop. (Fallback w-full h-full covers a cell with no measured width.) The
  // title→poster question gives the answer away (the title is printed on the cover), so blur every
  // candidate while unanswered; the blur lifts on reveal. Other image questions (e.g. actor→movie)
  // stay sharp — the posters ARE the answer.
  // Render each option by its image KIND so nothing is distorted: landscape stills 16:9, person
  // portraits 1:1 (square), movie posters 2:3. object-cover fills the matching cell without stretch.
  const optAspectClass = option.aspect === '16/9' ? 'aspect-[16/9]'
    : (option.aspect === '1/1' || OPTIONS_ARE_PERSONS.has(mode)) ? 'aspect-square'
      : 'aspect-[2/3]';
  const imageBox = coverWidth ? `w-full ${optAspectClass}` : 'w-full h-full';
  // The blur hides the title printed on the poster; lift it only on a CORRECT answer (a wrong pick
  // keeps the candidates unspoiled for when they reappear).
  const blurGiveaway = isImage && mode === 'title_year_to_cover' && !revealCorrect;
  // Actor→film posters often print the actor's name along the top/bottom edge → blur those bands.
  const nameBands = isImage && OPTIONS_BLUR_NAME_BANDS.has(mode);
  // Text options: in a text-only grid they stretch to fill the cell (big, centered);
  // otherwise (a rare text fallback among images) they stay compact and left-aligned.
  const textBox = fill
    ? 'h-full p-4 md:p-6 flex flex-col items-center justify-center text-center'
    : 'min-h-[64px] p-3 md:p-4 flex flex-col justify-center text-left';
  return (
    <button
      ref={btnRef}
      type="button"
      disabled={locked}
      onClick={() => onTap(option.id)}
      style={{ animation: anim || 'none' }}
      className={`relative rounded-2xl overflow-hidden ${cls} transition-all duration-[120ms] ease-out active:scale-[0.97] disabled:active:scale-100 ${isImage ? imageBox : textBox} ${flash ? 'animate-quizCardFlash' : ''}`}
    >
      {isImage ? (
        <>
          {option.content ? (
            <img
              src={option.content}
              alt=""
              className={`absolute inset-0 w-full h-full object-cover ${OPTIONS_ARE_PERSONS.has(mode) ? 'object-top' : 'object-center'}`}
              style={{
                filter: blurGiveaway ? `blur(${GIVEAWAY_BLUR_PX}px)` : 'none',
                transform: blurGiveaway ? 'scale(1.06)' : 'none',
                transition: 'filter 0.3s ease, transform 0.3s ease',
              }}
            />
          ) : (
            // Graceful fallback — never a blank card. Person options show a neutral avatar icon
            // (the name label still renders below); the backend already filters photo-less people.
            <div className="absolute inset-0 bg-zinc-800 flex items-center justify-center">
              {OPTIONS_ARE_PERSONS.has(mode) && <User className="w-1/3 h-1/3 text-zinc-600" />}
            </div>
          )}
          {nameBands && <NameBands />}
          {/* Person options always show the name (you pick by name) — single line. */}
          {OPTIONS_ARE_PERSONS.has(mode) && (
            <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-zinc-950/90 to-transparent px-2 py-1.5">
              <div className="text-xs sm:text-sm font-medium text-white truncate">{option.label}</div>
            </div>
          )}
          {/* Reveal-on-correct: the answer film's title overlaid on the CORRECT cover, fit to width
              and wrapping to at most 2 lines (a hard, no-text-hint round otherwise). */}
          {titleReveal && (
            <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-zinc-950/95 via-zinc-950/75 to-transparent px-2 pt-5 pb-1.5">
              <div className="text-xs sm:text-sm font-semibold text-white text-center leading-tight line-clamp-2">{option.label}</div>
            </div>
          )}
          {selected && !locked && hint && (
            <div
              className="absolute inset-x-0 bottom-0 flex items-center justify-center gap-1 overflow-hidden bg-amber-500/85 px-2 py-1 text-[11px] font-medium text-zinc-950"
              style={{ maxHeight: '22%', animation: 'pfHintIn 0.15s ease' }}
            >
              <MousePointerClick className="w-3 h-3 shrink-0" />
              <span className="truncate">Nochmal tippen zum Bestätigen</span>
            </div>
          )}
        </>
      ) : (
        <>
          <div className={`font-semibold leading-tight ${fill ? 'text-lg md:text-2xl tabular-nums' : 'text-base sm:text-lg'}`}>{option.content}</div>
          {option.label && <div className="text-xs text-zinc-400 tabular-nums mt-0.5">{option.label}</div>}
          {selected && !locked && hint && (
            <div
              className="mt-0.5 flex items-center justify-center gap-1 text-[11px] font-medium uppercase tracking-wide text-amber-300/90"
              style={{ animation: 'pfHintIn 0.15s ease' }}
            >
              <MousePointerClick className="w-3 h-3 shrink-0" />
              Nochmal tippen zum Bestätigen
            </div>
          )}
        </>
      )}
    </button>
  );
}
