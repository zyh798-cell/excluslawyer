"use client";

import { useEffect, useRef, type CSSProperties, type ReactNode } from "react";

/** IntersectionObserver 入场：threshold 0.2，只播一次（unobserve）。 */
export default function Reveal({
  children,
  index = 0,
  className = "",
}: {
  children: ReactNode;
  index?: number;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (!("IntersectionObserver" in window)) {
      el.dataset.visible = "true";
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          el.dataset.visible = "true";
          io.unobserve(el);
        }
      },
      { threshold: 0.2 }
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  return (
    <div
      ref={ref}
      data-reveal
      className={className}
      style={{ "--dt-reveal-delay": `calc(var(--dt-stagger) * ${index})` } as CSSProperties}
    >
      {children}
    </div>
  );
}
