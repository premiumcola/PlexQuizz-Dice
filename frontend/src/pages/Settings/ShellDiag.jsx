import { useEffect, useRef, useState } from 'react';
import { BUILD_HASH } from './build';

// Shell-geometry diagnostics — a safety net for the iOS standalone app-height fix, shown next to
// the build stamp. html, body AND #root must ALL equal screenH (932): if a parent (html/body)
// stays the short 873 layout viewport it CLIPS the taller #root and drops the nav below the fold.
// The "full" flag reads ✓ once html == body == root == screenH. A hidden probe resolves safe-bottom.
export default function ShellDiag() {
  const botRef = useRef(null);
  const [d, setD] = useState({ innerH: 0, htmlH: 0, bodyH: 0, rootH: 0, screenH: 0, safeBot: 0 });

  useEffect(() => {
    const read = () => {
      const root = document.getElementById('root');
      setD({
        innerH: window.innerHeight,
        htmlH: document.documentElement.offsetHeight,
        bodyH: document.body.offsetHeight,
        rootH: root ? root.offsetHeight : 0,
        screenH: window.screen.height,
        safeBot: botRef.current ? botRef.current.offsetHeight : 0,
      });
    };
    read();
    window.addEventListener('resize', read);
    window.addEventListener('orientationchange', read);
    window.visualViewport?.addEventListener('resize', read);
    return () => {
      window.removeEventListener('resize', read);
      window.removeEventListener('orientationchange', read);
      window.visualViewport?.removeEventListener('resize', read);
    };
  }, []);

  const probe = (extra) => ({
    position: 'fixed', left: 0, width: 0, visibility: 'hidden', pointerEvents: 'none', ...extra,
  });
  return (
    <>
      <div ref={botRef} aria-hidden="true" style={probe({ bottom: 0, height: 'env(safe-area-inset-bottom)' })} />
      <span className="block mt-2 text-[10px] font-mono text-zinc-500 tabular-nums break-all">
        innerH {d.innerH} · html {d.htmlH} · body {d.bodyH} · root {d.rootH} · screenH {d.screenH} · full {d.htmlH === d.screenH && d.bodyH === d.screenH && d.rootH === d.screenH ? '✓' : '✗'} · safeBot {d.safeBot} · build {BUILD_HASH}
      </span>
    </>
  );
}
