import { useId } from 'react';

// Each face is a unit square mapped onto the cube, so the glyphs sit in true isometric
// perspective.
const TOP = 'matrix(70 0 0 40 100 70)';
const LEFT = 'matrix(70 40 0 70 30 70)';
const RIGHT = 'matrix(70 -40 0 70 100 110)';

// The isometric die — shared by the product header (AppHeader) and the About screen, so
// the mark is defined once. Its three faces stand for the three modes: the Plex chevron
// as the middle pip of a three (Dice), rising bars (Stats) and a question mark (Quiz).
export default function DieIcon({ className = 'w-12 h-12' }) {
  // Several dice can share a page; a hidden one must not own the gradients of the others.
  const id = useId().replace(/:/g, '');
  const top = `url(#${id}t)`;
  const left = `url(#${id}l)`;
  const right = `url(#${id}r)`;
  return (
    <svg viewBox="0 0 200 200" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`${id}t`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#ffbe4d" /><stop offset="1" stopColor="#f5a623" /></linearGradient>
        <linearGradient id={`${id}l`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#e08e15" /><stop offset="1" stopColor="#b26b0b" /></linearGradient>
        <linearGradient id={`${id}r`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#c97a10" /><stop offset="1" stopColor="#8f5609" /></linearGradient>
      </defs>
      <g strokeWidth="9" strokeLinejoin="round">
        <path d="M100 37L158 70L100 103L42 70Z" fill={top} stroke={top} />
        <path d="M36 80L94 113L94 170L36 137Z" fill={left} stroke={left} />
        <path d="M164 80L106 113L106 170L164 137Z" fill={right} stroke={right} />
      </g>
      <g fill="#09090b">
        <g transform={TOP}>
          <path d="M-0.222 -0.37L0.015 0L-0.222 0.37L-0.015 0.37L0.222 0L-0.015 -0.37Z" />
          <circle cx="-0.6" cy="0" r="0.115" />
          <circle cx="0.6" cy="0" r="0.115" />
        </g>
        <g transform={LEFT}>
          <rect x="0.14" y="0.56" width="0.2" height="0.3" rx="0.035" />
          <rect x="0.4" y="0.36" width="0.2" height="0.5" rx="0.035" />
          <rect x="0.66" y="0.16" width="0.2" height="0.7" rx="0.035" />
        </g>
        <g transform={RIGHT}>
          <path d="M0.31 0.37A0.19 0.19 0 0 1 0.69 0.37C0.69 0.51 0.5 0.49 0.5 0.63" fill="none" stroke="#09090b" strokeWidth="0.15" strokeLinecap="round" />
          <circle cx="0.5" cy="0.83" r="0.093" />
        </g>
      </g>
    </svg>
  );
}
