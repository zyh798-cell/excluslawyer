/**
 * 站点部署元信息的单一来源。
 * 五处消费：metadataBase / openGraph / canonical / robots.ts / sitemap.ts。
 * 部署时可用 NEXT_PUBLIC_SITE_URL 覆盖；默认 Vercel 预览域名。
 */
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || "https://excluslawyer.vercel.app").replace(/\/$/, "");

/** 子路径部署前缀；默认根路径。 */
export const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH || "";
