import { useEffect, useRef, useState } from 'react';

export default function ObsoleteCounter({
  value,
  label = 'Monthly subscriptions AI made optional',
}: {
  value: number;
  label?: string;
}) {
  const [n, setN] = useState(0);
  const started = useRef(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting && !started.current) {
          started.current = true;
          const dur = 1100;
          const t0 = performance.now();
          const step = (now: number) => {
            const p = Math.min(1, (now - t0) / dur);
            const eased = 1 - Math.pow(1 - p, 3);
            setN(Math.round(value * eased));
            if (p < 1) requestAnimationFrame(step);
          };
          requestAnimationFrame(step);
        }
      },
      { threshold: 0.4 }
    );
    io.observe(el);
    return () => io.disconnect();
  }, [value]);

  const digits = n.toLocaleString().split('');

  return (
    <div ref={ref} className="flex items-center gap-3 flex-wrap justify-center">
      <span className="text-on-surface-variant uppercase text-[11px] tracking-widest font-code-sm">
        {label}
      </span>
      <span className="font-headline-md text-2xl md:text-3xl font-bold tracking-tight text-primary flex items-center gap-1">
        <span className="text-on-surface-variant">$</span>
        {digits.map((d, i) =>
          d === ',' ? (
            <span key={i} className="text-on-surface-variant/60">
              ,
            </span>
          ) : (
            <span
              key={i}
              className="bg-card border border-hair/70 px-1.5 py-0.5 rounded text-[#2e7d32] tabular-nums"
            >
              {d}
            </span>
          )
        )}
      </span>
      <span className="text-on-surface-variant text-[11px] font-code-sm">/mo</span>
    </div>
  );
}
