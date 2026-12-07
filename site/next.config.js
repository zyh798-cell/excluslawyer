/**
 * 部署配置：basePath 可通过 NEXT_PUBLIC_BASE_PATH 配置。
 * - 默认空（根路径部署）；
 * - 子路径部署（如 GitHub Pages /xxx）时设 NEXT_PUBLIC_BASE_PATH=/xxx。
 * 站内链接统一用 process.env.NEXT_PUBLIC_BASE_PATH 前缀（见 components/SiteHeader.tsx、app/page.tsx）。
 * @type {import('next').NextConfig}
 */
const basePath = process.env.NEXT_PUBLIC_BASE_PATH || "";
const nextConfig = {
  output: "export",
  images: { unoptimized: true },
  trailingSlash: true,
  reactStrictMode: true,
  basePath,
};

module.exports = nextConfig;
