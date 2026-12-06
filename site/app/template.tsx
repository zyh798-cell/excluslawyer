"use client";

import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";

// 模块级记录上一次路径：首次加载不淡入（不推迟 LCP），仅站内切换时 fade。
let lastPath: string | null = null;

export default function Template({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [fade] = useState(() => {
    const shouldFade = lastPath !== null && lastPath !== pathname;
    lastPath = pathname;
    return shouldFade;
  });

  return <div className={fade ? "dt-page-fade" : undefined}>{children}</div>;
}
