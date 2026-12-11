/**
 * 站点部署元信息的单一来源。
 * 五处消费：metadataBase / openGraph / canonical / robots.ts / sitemap.ts。
 * 部署时可用 NEXT_PUBLIC_SITE_URL 覆盖；默认 Vercel 预览域名。
 */
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || "https://excluslawyer.vercel.app").replace(/\/$/, "");

/** 子路径部署前缀；默认根路径。统一去掉尾部斜杠，避免拼接出重复斜杠。 */
export const BASE_PATH = (process.env.NEXT_PUBLIC_BASE_PATH || "").replace(/\/$/, "");

/** OG 分享图的站内路径。单一来源，页面不得自行拼接。 */
export const OG_IMAGE_PATH = `${BASE_PATH}/og.png`;

/** 演示模式：'snapshot'（当前）| 'live'（服务器部署后切）。 */
export type DemoMode = "snapshot" | "live";

export const DEMO_MODE: DemoMode = "snapshot";

/** 对外演示模式文案。两档，页面不得硬编码。 */
export const DEMO_MODE_TEXT: Record<DemoMode, string> = {
  snapshot: "以下为真实 API 响应的快照回放，非实时推理。完整推理链需在本地部署（BGE-M3 + Milvus，约 7 GB）。",
  live: "实时推理，直接可用。",
};

/** 本地部署入口：指向 GitHub 仓库 README 的部署小节。 */
export const LOCAL_DEPLOY_URL = "https://github.com/zyh798-cell/excluslawyer#from-source";

