import { useLayoutEffect, useState } from 'react';

// Auto-fit the answer covers. Measures the option area and picks the column count + cover width that
// makes every cover as large as possible while ALL of them stay fully visible without scrolling (any
// count, any viewport). `aspect` (width/height) is the cover shape — 2/3 for posters, 1 for square
// person photos — so cells match it exactly and object-cover neither stretches nor crops. A
// ResizeObserver re-fits on rotate / resize / question change.
export function useFitCovers(count, ref, enabled, aspect = 2 / 3, gap = 12) {
  const [fit, setFit] = useState({ cols: 1, coverW: 0, gap });
  useLayoutEffect(() => {
    const el = ref.current;
    if (!enabled || !count || !el) return undefined;
    const compute = () => {
      const W = el.clientWidth;
      const H = el.clientHeight;
      if (!W || !H) return;
      let best = { cols: 1, coverW: 0, gap };
      for (let c = 1; c <= count; c += 1) {
        const r = Math.ceil(count / c);
        const cellW = (W - (c - 1) * gap) / c;
        const cellH = (H - (r - 1) * gap) / r;
        if (cellW > 0 && cellH > 0) {
          const coverW = Math.min(cellW, cellH * aspect);
          if (coverW > best.coverW) best = { cols: c, coverW, gap };
        }
      }
      best.coverW = Math.floor(best.coverW);
      setFit((prev) => (prev.cols === best.cols && Math.abs(prev.coverW - best.coverW) < 1 ? prev : best));
    };
    compute();
    const ro = new ResizeObserver(compute);
    ro.observe(el);
    return () => ro.disconnect();
  }, [count, ref, enabled, aspect, gap]);
  return fit;
}
