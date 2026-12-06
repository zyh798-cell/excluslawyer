import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "EXCLUSLAWYER · 多法域法律推理引擎",
  description:
    "四法域官源驱动的法律推理引擎，输出可核对的五段式意见书。本站演示为真实响应快照回放，非实时推理。",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-CN">
      <body>{children}</body>
    </html>
  );
}
