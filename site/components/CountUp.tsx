"use client";

import { useEffect, useRef, useState } from "react";

/** 仅用于五个实测指标；时长读 --dt-dur-slow，线性整数、tabular-nums、固定宽度防 CLS。 */
export default function CountUp({ value }: { value: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const format = (n: number) => n.toLocaleString("en-US");
  const [text, setText] = useState(() => format(0));

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setText(format(value));
      return;
    }

    let started = false;
    let raf = 0;
    const io = new IntersectionObserver(
      (entries) => {
        if (!entries.some((e) => e.isIntersecting) || started) return;
        started = true;
        io.unobserve(el);

        // 时长直接读契约 token，不在 JS 里写死
        const raw = getComputedStyle(document.documentElement)
          .getPropertyValue("--dt-dur-slow")
          .trim();
        const duration = parseFloat(raw);
        const t0 = performance.now();
        const tick = (now: number) => {
          // 线性，无缓动函数；进度只由时间比决定
          const p = duration > 0 ? Math.min(1, (now - t0) / duration) : 1;
          setText(format(Math.round(value * p)));
          if (p < 1) raf = requestAnimationFrame(tick);
        };
        raf = requestAnimationFrame(tick);
      },
      { threshold: 0.2 }
    );
    io.observe(el);
    return () => {
      io.disconnect();
      if (raf) cancelAnimationFrame(raf);
    };
  }, [value]);

  return (
    <span
      ref={ref}
      data-count-up
      className="inline-block tabular-nums"
      style={{ minWidth: `${format(value).length}ch` }}
    >
      {text}
    </span>
  );
}
