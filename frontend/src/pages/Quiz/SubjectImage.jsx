import { User } from 'lucide-react';
import { STEM_IS_PERSON } from './util';

// THE single subject-image renderer for every question. Routes strictly by image KIND via `aspect`:
// a still/backdrop (16/9) ALWAYS lands in a landscape container, a poster in 2:3, a person photo in
// 1:1 — a still can never be forced into a 2:3 box (the recurring bug). object-cover → never
// distorted. cover_to_title gets the heavy blur + one sharp window (lifted on a correct answer).
// `className` carries sizing + decoration; extra overlays (e.g. a name) go in children.
export default function SubjectImage({ content, aspect, mode, revealCorrect = false, className = '', children }) {
  const aspectClass = aspect === '16/9' ? 'aspect-[16/9]' : aspect === '1/1' ? 'aspect-square' : 'aspect-[2/3]';
  const person = STEM_IS_PERSON.has(mode);
  const blurred = mode === 'cover_to_title' && !revealCorrect;
  return (
    <div className={`relative ${aspectClass} rounded-2xl overflow-hidden ${className}`}>
      {content ? (
        <img
          src={content}
          alt=""
          className={`w-full h-full object-cover ${person ? 'object-top' : 'object-center'}`}
          style={blurred ? { filter: 'blur(18px) brightness(0.85) saturate(1.15)', transform: 'scale(1.04)' } : undefined}
        />
      ) : (
        <div className="absolute inset-0 bg-zinc-800 flex items-center justify-center"><User className="w-1/3 h-1/3 text-zinc-600" /></div>
      )}
      {blurred && (
        <img
          src={content}
          alt=""
          aria-hidden="true"
          className="absolute inset-0 w-full h-full object-cover object-center"
          style={{ transform: 'scale(1.04)', clipPath: 'circle(16% at 58% 42%)', WebkitClipPath: 'circle(16% at 58% 42%)' }}
        />
      )}
      {children}
    </div>
  );
}
