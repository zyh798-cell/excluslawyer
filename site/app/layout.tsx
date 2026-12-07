import type { Metadata } from "next";
import "./globals.css";
import { BASE_PATH, SITE_URL } from "@/lib/site-config";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: "EXCLUSLAWYER · 多法域法律推理引擎",
  description:
    "四法域官源驱动的法律推理引擎，输出可核对的五段式意见书。本站演示为真实响应快照回放，非实时推理。",
  alternates: { canonical: "/" },
  openGraph: {
    type: "website",
    siteName: "EXCLUSLAWYER",
    title: "EXCLUSLAWYER · 多法域法律推理引擎",
    description:
      "四法域官源驱动的法律推理引擎，输出可核对的五段式意见书。本站演示为真实响应快照回放，非实时推理。",
    url: "/",
    images: [{ url: `${BASE_PATH}/og.png`, width: 1200, height: 630, alt: "EXCLUSLAWYER" }],
    locale: "zh_CN",
  },
  twitter: {
    card: "summary_large_image",
    title: "EXCLUSLAWYER · 多法域法律推理引擎",
    description: "四法域官源驱动的法律推理引擎，输出可核对的五段式意见书。",
    images: [`${BASE_PATH}/og.png`],
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-CN">
      <body>{children}</body>
    </html>
  );
}
