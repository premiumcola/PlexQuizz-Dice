import { navigate } from '../../router';

// Full-page dead end: one line of text and the way out. `playing` = shown in the immersive play
// screens, which are one visible viewport high.
export default function QuizNotice({ text, action, to = '/quiz', playing = false }) {
  return (
    <div className={`${playing ? 'h-[100dvh]' : 'min-h-full'} bg-zinc-950 text-zinc-100 flex flex-col items-center justify-center gap-4 px-6 text-center`}>
      <p className="text-zinc-400">{text}</p>
      <button type="button" onClick={() => navigate(to)} className="px-5 py-3 rounded-xl bg-amber-400 text-zinc-950 font-semibold">{action}</button>
    </div>
  );
}
