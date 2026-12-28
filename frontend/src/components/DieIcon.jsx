import logo from '../assets/logo.svg';

// The logo die, drawn in true perspective. Its three faces stand for the three modes: the Plex
// chevron (Dice), rising bars (Stats) and a question mark (Quiz). `public/icons/favicon.svg` is
// the bolder cut of the same die for browser tabs.
export default function DieIcon({ className = 'w-12 h-12' }) {
  return <img src={logo} alt="" draggable={false} className={className} />;
}
