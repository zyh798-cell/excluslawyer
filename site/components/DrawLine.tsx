"use client";

import { useEffect, useRef } from "react";

/** SVG stroke-dashoffset 绘制，时长 --dt-dur-slow，缓动 --dt-ease-enter。 */
export default function DrawLine({ label }: { label: string }) {
  const ref = useRef<SVGLineElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (!("IntersectionObserver" in window)) {
      el.dataset.drawn = "true";
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          el.dataset.drawn = "true";
          io.unobserve(el);
        }
      },
      { threshold: 0.2 }
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  return (
    <svg
      role="img"
      aria-label={label}
      viewBox="0 0 1000 1"
      preserveAspectRatio="none"
      className="block h-px w-full"
    >
      <line
        ref={ref}
        x1="0"
        y1="0.5"
        x2="1000"
        y2="0.5"
        pathLength={1}
        strokeWidth="1"
        className="dt-draw"
        style={{ stroke: "rgb(var(--dt-color-rule))" }}
      />
    </svg>
  );
}
