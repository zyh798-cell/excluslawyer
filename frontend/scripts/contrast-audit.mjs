/**
 * 可重复对比度审计脚本（WCAG AA）。
 *
 * 用法：
 *   node scripts/contrast-audit.mjs <baseUrl> <page1> [page2 ...] [--theme light|dark]
 *   例：
 *   node scripts/contrast-audit.mjs http://127.0.0.1:3101 / /demo --theme light
 *   node scripts/contrast-audit.mjs http://127.0.0.1:3101 / /demo --theme dark
 *
 * 职责：对指定页面逐文本元素取 computed color / font-size / font-weight，
 * 向上追溯有效背景色，按 WCAG 公式算对比度。
 * 阈值：非文字（边框/圆点/底色/竖条）不适用；文字 <18.66px 且非 bold → 4.5:1；
 *       ≥24px，或 ≥18.66px 且 bold(≥700) → 3:1。
 * 输出：选择器 / 字号 / 字重 / 前景 / 背景 / 比值 / 阈值 / 通过与否，
 *       以及不合格项总数。机器可读结果写 stdout（JSON），人读摘要写 stderr。
 *
 * 浏览器：用 playwright 的 chromium。本机缓存已有即可（npx playwright install 一次即可，或复用）。
 */
import { chromium } from "playwright-core";

const argv = process.argv.slice(2);
const themeIdx = argv.indexOf("--theme");
const theme = themeIdx >= 0 ? argv[themeIdx + 1] : "light";
const rest = argv.filter((a, i) => a !== "--theme" && argv[i - 1] !== "--theme");
const baseUrl = rest[0];
const pages = rest.slice(1);
if (!baseUrl || pages.length === 0) {
  console.error("usage: node contrast-audit.mjs <baseUrl> <page> [page ...] [--theme light|dark]");
  process.exit(2);
}

const probe = () => {
  function wcagLumIn(c) {
    const f = (v) => {
      v /= 255;
      return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
    };
    const [r, g, b] = c.map(f);
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  }
  function ratioIn(fg, bg) {
    const x = wcagLumIn(fg), y = wcagLumIn(bg);
    const hi = x > y ? x : y, lo = x > y ? y : x;
    return (hi + 0.05) / (lo + 0.05);
  }
  function parseRgbIn(str) {
    const m = str.match(/rgba?\(([^)]+)\)/);
    if (!m) return null;
    const p = m[1].split(",").map((x) => parseFloat(x.trim()));
    return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 };
  }
  function compositeBg(el) {
    // 自元素本身向上逐层 alpha 合成，直到遇到不透明背景
    const layers = [];
    let n = el;
    while (n && n !== document.documentElement) {
      const cs = getComputedStyle(n);
      const c = parseRgbIn(cs.backgroundColor);
      if (c && c.a > 0) layers.push(c);
      n = n.parentElement;
    }
    const bodyC = parseRgbIn(getComputedStyle(document.body).backgroundColor);
    const htmlC = parseRgbIn(getComputedStyle(document.documentElement).backgroundColor);
    let base;
    if (bodyC && bodyC.a >= 0.999) base = [bodyC.r, bodyC.g, bodyC.b];
    else if (htmlC && htmlC.a >= 0.999) base = [htmlC.r, htmlC.g, htmlC.b];
    else base = [255, 255, 255];
    let acc = base;
    // layers 是「元素自身在前、祖先在后」；合成要从最深的祖先（base 之上）开始，
    // 逐层盖到元素自身，因此按数组倒序遍历。
    for (let i = layers.length - 1; i >= 0; i--) {
      const c = layers[i];
      const a = c.a;
      acc = [
        Math.round(c.r * a + acc[0] * (1 - a)),
        Math.round(c.g * a + acc[1] * (1 - a)),
        Math.round(c.b * a + acc[2] * (1 - a)),
      ];
    }
    return acc;
  }
  function selector(el) {
    if (el.id) return "#" + el.id;
    const path = [];
    let n = el;
    while (n && n.nodeType === 1 && n !== document.body) {
      let part = n.tagName.toLowerCase();
      const sibs = [...(n.parentElement ? n.parentElement.children : [])].filter((x) => x.tagName === n.tagName);
      if (sibs.length > 1) part += `:nth-of-type(${sibs.indexOf(n) + 1})`;
      path.unshift(part);
      n = n.parentElement;
    }
    return path.join(" > ");
  }
  const rows = [];
  const seen = new Set();
  const els = document.querySelectorAll("body *");
  for (const el of els) {
    // 只测「直接含文本」的元素（叶子文本载体），避免嵌套重复
    const directText = [...el.childNodes]
      .filter((n) => n.nodeType === 3 && n.textContent.trim() !== "")
      .map((n) => n.textContent.trim());
    if (directText.length === 0) continue;
    const text = directText.join(" ").slice(0, 40);
    const cs = getComputedStyle(el);
    if (cs.display === "none" || cs.visibility === "hidden" || cs.opacity === "0") continue;
    if (parseFloat(cs.fontSize) === 0) continue;
    const fg = parseRgbIn(cs.color);
    if (!fg) continue;
    const bg = compositeBg(el);
    const size = parseFloat(cs.fontSize);
    const weight = parseFloat(cs.fontWeight) || 400;
    const big = size >= 24 || (size >= 18.66 && weight >= 700);
    const threshold = big ? 3 : 4.5;
    const r = ratioIn([fg.r, fg.g, fg.b], bg);
    const key = `${text}|"${cs.color}"|${size}|${weight}`;
    if (seen.has(key)) continue;
    seen.add(key);
    rows.push({
      sel: selector(el),
      text,
      size,
      weight,
      fg: `rgb(${fg.r},${fg.g},${fg.b})`,
      bg: `rgb(${bg[0]},${bg[1]},${bg[2]})`,
      ratio: Math.round(r * 100) / 100,
      threshold,
      pass: r >= threshold - 1e-9,
    });
  }
  return rows;
};

const b = await chromium.launch({ headless: true });
const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
if (theme === "dark") {
  await ctx.addInitScript(() => {
    try {
      localStorage.setItem("excluslawyer.theme", "dark");
      localStorage.setItem("lexsentinel.theme", "dark");
    } catch (e) {}
    document.documentElement.classList.add("dark");
  });
}
let grandViolations = 0;
const report = [];
for (const page of pages) {
  const p = await ctx.newPage();
  await p.goto(`${baseUrl}${page}`, { waitUntil: "networkidle" });
  await p.waitForTimeout(400);
  const rows = await p.evaluate(probe);
  const violations = rows.filter((r) => !r.pass);
  grandViolations += violations.length;
  report.push({ page, theme, totalTextElements: rows.length, violations: violations.length, failing: violations });
  await p.close();
}
await b.close();

console.log(JSON.stringify({ theme, baseUrl, totalViolations: grandViolations, report }, null, 2));
