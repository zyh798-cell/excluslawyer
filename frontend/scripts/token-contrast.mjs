#!/usr/bin/env node
/**
 * token-contrast.mjs — 从 globals.css 枚举 --c-* / --dt-* / --glass-* 颜色 token，
 * 计算 WCAG 对比度矩阵，并用 TypeScript AST 把源码里每个 text-* 文字 token 的
 * 实际渲染底色链（含 alpha 叠加 / 玻璃拟态）算出来，给出真实比值。
 *
 * 用法（在 frontend/ 下）：
 *   node scripts/token-contrast.mjs            # 人类可读（token + 矩阵 + 落点）
 *   node scripts/token-contrast.mjs --json     # JSON
 *   node scripts/token-contrast.mjs --only-fg-subtle  # 只看 --c-fg-subtle 落点
 *
 * 口径：
 * - 只解析 :root（亮色）与 html.dark（暗色）两个块，两个 :root 块合并；
 * - token 值支持 `R G B`、`R G B / A`、rgb()/rgba()、#hex；
 * - 文字色 / 底色按源码里真实出现的 `text-*` / `bg-*` 工具类归类（Tailwind 配置映射）；
 * - 矩阵格 = 不透明 token 值直接相除的 WCAG 比值（不含 alpha 叠加）；
 *   `--glass-bg` / `--glass-bg-strong` 列取「叠在 --c-surface-base 上」的复合值；
 * - 落点比值 = 从 body（--c-surface-base）自外向内逐层 alpha 复合后的真实底色算出，
 *   与 contrast-audit.mjs 的 compositeBg 同口径，但全程只读 token 值（不跑浏览器）。
 */
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const FRONTEND = process.cwd();
const CSS_PATH = path.join(FRONTEND, "src/app/globals.css");
const TW_CONFIG = path.join(FRONTEND, "tailwind.config.js");

const JSON_MODE = process.argv.includes("--json");
const ONLY_FG_SUBTLE = process.argv.includes("--only-fg-subtle");

// ---------------------------------------------------------------- 1. 解析 CSS
const css = fs.readFileSync(CSS_PATH, "utf8");

function extractBlocks(text, selector) {
  const blocks = [];
  const esc = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const re = new RegExp(esc + "\\s*\\{", "g");
  let m;
  while ((m = re.exec(text))) {
    let i = m.index + m[0].length;
    let depth = 1;
    while (i < text.length && depth > 0) {
      const ch = text[i];
      if (ch === "{") depth++;
      else if (ch === "}") depth--;
      i++;
    }
    blocks.push(text.slice(m.index + m[0].length, i - 1));
  }
  return blocks;
}

function parseVars(blockText) {
  const out = {};
  const re = /(--[a-z0-9-]+)\s*:\s*([^;]+);/gi;
  let m;
  while ((m = re.exec(blockText))) out[m[1]] = m[2].trim();
  return out;
}

const light = {};
for (const b of extractBlocks(css, ":root")) Object.assign(light, parseVars(b));
const dark = {};
for (const b of extractBlocks(css, "html.dark")) Object.assign(dark, parseVars(b));

// ---------------------------------------------------------------- 2. 颜色解析
function parseColor(raw) {
  if (!raw) return null;
  const s = raw.trim();
  let m = s.match(/^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:[,\s/]\s*([\d.]+%?))?\s*\)$/i);
  if (m) {
    const aRaw = m[4] == null ? "1" : String(m[4]);
    const a = aRaw.endsWith("%") ? parseFloat(aRaw) / 100 : parseFloat(aRaw);
    return { r: +m[1], g: +m[2], b: +m[3], a };
  }
  m = s.match(/^#([0-9a-f]{3,8})$/i);
  if (m) {
    let h = m[1];
    if (h.length === 3) h = h.split("").map((c) => c + c).join("");
    if (h.length === 6) h += "ff";
    return {
      r: parseInt(h.slice(0, 2), 16),
      g: parseInt(h.slice(2, 4), 16),
      b: parseInt(h.slice(4, 6), 16),
      a: parseInt(h.slice(6, 8), 16) / 255,
    };
  }
  m = s.match(/^(\d{1,3})\s+(\d{1,3})\s+(\d{1,3})(?:\s*\/\s*([\d.]+%?))?$/);
  if (m) {
    const aRaw = m[4] == null ? "1" : String(m[4]);
    const a = aRaw.endsWith("%") ? parseFloat(aRaw) / 100 : parseFloat(aRaw);
    return { r: +m[1], g: +m[2], b: +m[3], a };
  }
  return null;
}

// 只保留 --c-* / --dt-* / --glass-* 且至少一侧主题能解析成颜色的 token
const tokenNames = [...new Set([...Object.keys(light), ...Object.keys(dark)])]
  .filter((n) => /^--(c|dt|glass)-/.test(n))
  .filter((n) => parseColor(light[n]) || parseColor(dark[n]))
  .sort();

const tokens = tokenNames.map((name) => {
  const l = parseColor(light[name]);
  const d = parseColor(dark[name]);
  if (!l || !d) throw new Error(`token ${name} 解析失败：light=${light[name]} dark=${dark[name]}`);
  return { name, light: l, dark: d, lightRaw: light[name], darkRaw: dark[name] };
});

// ---------------------------------------------------------------- 3. 工具类 → token
const tw = require(TW_CONFIG);
const colorDef = tw.theme.extend.colors;

function flattenColors(obj, prefix = "") {
  const out = {};
  for (const [key, val] of Object.entries(obj)) {
    // Tailwind 把 `fg: { DEFAULT, muted, subtle }` 的 DEFAULT 映射为工具类 `text-fg`
    // （不是 `text-fg-DEFAULT`），ok/danger/accent/warn 同理。
    const name = key === "DEFAULT" ? prefix : prefix ? `${prefix}-${key}` : key;
    if (typeof val === "string") {
      const m = val.match(/var\((--[a-z0-9-]+)\)/i);
      if (m) {
        out[name] = m[1];
        // DEFAULT 键同时给出「无前缀」别名，保证 text-fg / bg-ok 能被识别。
        if (key === "DEFAULT") out[prefix || name] = m[1];
      }
    } else if (val && typeof val === "object") {
      Object.assign(out, flattenColors(val, name));
    }
  }
  return out;
}
const utilToVar = flattenColors(colorDef);
const varToUtil = new Map(Object.entries(utilToVar).map(([u, v]) => [v, u]));

// ---------------------------------------------------------------- 4. WCAG
function lum({ r, g, b }) {
  const f = (v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}
function contrast(a, b) {
  const l1 = lum(a);
  const l2 = lum(b);
  const hi = Math.max(l1, l2);
  const lo = Math.min(l1, l2);
  return (hi + 0.05) / (lo + 0.05);
}
const round2 = (x) => Math.round(x * 100) / 100;

/** 把带 alpha 的前景叠到不透明底色上 */
function over(fg, bg) {
  const a = fg.a == null ? 1 : fg.a;
  return {
    r: Math.round(fg.r * a + bg.r * (1 - a)),
    g: Math.round(fg.g * a + bg.g * (1 - a)),
    b: Math.round(fg.b * a + bg.b * (1 - a)),
    a: 1,
  };
}

// ---------------------------------------------------------------- 5. 矩阵
const byVar = new Map(tokens.map((t) => [t.name, t]));
const BODY_BG = "--c-surface-base";

// 列 = 实际被 bg-* 工具类用到的底色 token + 两个玻璃 token
function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...walk(p, []));
    else if (/\.(tsx?|jsx?)$/.test(e.name)) out.push(p);
  }
  return out;
}
const srcFiles = walk(path.join(FRONTEND, "src")).filter((f) => !/\.test\./.test(f));
const allClassText = srcFiles.map((f) => fs.readFileSync(f, "utf8")).join("\n");

const textUtils = new Set();
const bgUtils = new Set();
for (const util of Object.keys(utilToVar)) {
  const esc = util.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  if (new RegExp("(?<![-\\w])text-" + esc + "(?![-\\w])", "g").test(allClassText)) textUtils.add(util);
  if (new RegExp("(?<![-\\w])bg-" + esc + "(?![-\\w])", "g").test(allClassText)) bgUtils.add(util);
}

const textTokens = [...textUtils].map((u) => utilToVar[u]).filter(Boolean).sort();
const bgTokens = [...bgUtils].map((u) => utilToVar[u]).filter(Boolean).sort();
// 玻璃列（.card / .card-strong 的底色），复合到 body 底
for (const g of ["--glass-bg", "--glass-bg-strong"]) if (byVar.has(g)) bgTokens.push(g);
bgTokens.sort();

/** 某底色 token 在某主题下的「有效不透明值」：玻璃类叠到 body 底；其余取自身（alpha 视为 1） */
function bgEffective(tokenName, theme) {
  const tk = byVar.get(tokenName);
  if (!tk) return null;
  const c = theme === "light" ? tk.light : tk.dark;
  if (tokenName.startsWith("--glass-")) return over(c, byVar.get(BODY_BG)[theme]);
  return { r: c.r, g: c.g, b: c.b, a: 1 };
}

function matrix(theme) {
  const rows = [];
  for (const t of textTokens) {
    const tk = byVar.get(t);
    const cells = [];
    for (const b of bgTokens) {
      const ratio = contrast(tk[theme], bgEffective(b, theme));
      cells.push({ text: t, bg: b, ratio: round2(ratio), fail: ratio < 4.5, nonText: ratio <= 3.0 });
    }
    rows.push({ text: t, cells });
  }
  return rows;
}

// ---------------------------------------------------------------- 6. JSX 落点（TS AST）
const ts = require("typescript");

/** 从一个 className 文本里抽 bg 层（返回 {token, alpha} 或 null） */
function bgLayerFromClassText(text) {
  if (!text) return null;
  // 任意值 bg-[rgb(var(--x))]（: 前缀 = 变体如 hover:/dark:，不计入基态）
  let m = text.match(/(?<![-\w:])bg-\[rgb\(var\((--[a-z0-9-]+)\)\)\]/i);
  if (m) return { token: m[1], alpha: 1, via: "bg-[...]" };
  // 工具类 bg-<util>[/<alpha>]
  const re = /(?<![-\w:])bg-([a-z0-9-]+)(?:\/(\d+))?(?![-\w])/gi;
  let last = null;
  while ((m = re.exec(text))) {
    const util = m[1];
    const full = m[0];
    const varName = utilToVar[util];
    if (!varName) continue;
    last = { token: varName, alpha: m[2] != null ? parseInt(m[2], 10) / 100 : 1, via: `bg-${util}` };
  }
  return last;
}

/** 组件类 → 底色 token（非工具类，CSS 里定义的背景） */
function componentBgLayer(text) {
  if (!text) return null;
  if (/\bcard-strong\b/.test(text)) return { token: "--glass-bg-strong", alpha: 1, via: ".card-strong" };
  if (/\bcard\b/.test(text)) return { token: "--glass-bg", alpha: 1, via: ".card" };
  if (/\bneu-inset\b/.test(text)) return { token: "--c-surface-sunken", alpha: 1, via: ".neu-inset" };
  if (/\bneu\b/.test(text)) return { token: "--c-surface-raised", alpha: 1, via: ".neu" };
  return null;
}

function classTextOf(attr) {
  if (!attr || !attr.initializer) return "";
  return attr.initializer.getText();
}

/** 内联 style 里的底色：style={{ background: "rgb(var(--c-accent))" }} —— 静态类名里看不到，必须单独抽 */
function inlineStyleLayer(attrs) {
  const styleAttr = attrs.find((a) => a.name && a.name.getText() === "style");
  if (!styleAttr || !styleAttr.initializer) return null;
  const t = styleAttr.initializer.getText();
  const m = t.match(/background(?:Color)?\s*:\s*["']?rgb\(var\((--[a-z0-9-]+)\)\)/i);
  if (m && byVar.has(m[1])) return { token: m[1], alpha: 1, via: "inline-style" };
  return null;
}

const normCond = (s) => (s || "").replace(/\s+/g, " ").trim();

/** 内联 style 里的**三元**底色：
 *  style={{ cond ? { background: "rgb(var(--c-accent))" } : { background: "rgb(var(--c-surface-sunken))" } }}
 *  底色与 className 的三元常常分处两个属性、但共享同一个条件 —— 必须按条件配对，
 *  否则会拿「选中支的底」去配「未选中支的字」，制造误报。 */
function inlineStyleBranches(attrs) {
  const styleAttr = attrs.find((a) => a.name && a.name.getText() === "style");
  if (!styleAttr || !styleAttr.initializer) return [];
  const t = styleAttr.initializer.getText();
  const out = [];
  const re = /([^{}?]+?)\s*\?\s*\{([^{}]*)\}\s*:\s*\{([^{}]*)\}/g;
  let m;
  while ((m = re.exec(t))) {
    const condKey = normCond(m[1]);
    if (!condKey) continue;
    const tokens = [m[2], m[3]].map(
      (body) => body.match(/background(?:Color)?\s*:\s*["']?rgb\(var\((--[a-z0-9-]+)\)\)/i)?.[1] || null
    );
    if (tokens.every((x) => !x)) continue;
    out.push({ condKey, tokens });
  }
  return out;
}

/**
 * 把 className 表达式拆成互斥分支。
 * - 纯字符串（含模板串但无插值）→ [{ text, offset, layer, conditional }]
 * - 含 `${cond ? "A" : "B"}` 的模板 → 每个分支一条，各自带自己的 bg 层
 *   分支的 bg 层 = 该支文本里解析出的 componentBgLayer/bg-*（与基态层二选一）
 * - 静态无法拆（如 `${someVar}`）→ 回退为整条文本、layer=null（用元素自身层）
 */
/**
 * 把 className 表达式拆成互斥分支（顺序累积 + 替换模型）。
 *
 * 例：\`chip \${a ? "bg-ok/15 text-dt-ink" : "bg-warn/15 text-dt-ink"} extra\`
 *   → ["chip bg-ok/15 text-dt-ink extra", "chip bg-warn/15 text-dt-ink extra"]
 * 每个分支都拿到**完整**类名串，因此 bg-* / .card 层不会丢。
 *
 * - 纯字符串 / 无插值模板 → 单分支
 * - \`\${cond ? "A" : "B"}\` 且两支都是字符串 → 展开成多分支
 * - 其他插值（变量引用等）→ 单分支、原文保留、layer=null、标 conditional
 */
function splitClassNameBranches(init) {
  const full = init.getText().replace(/^["'`]|$["'`]/g, "");
  let e = init;
  // className={...} 的 initializer 恒为 JsxExpression，必须先剥壳，否则永远走不到模板分支。
  while (e && (ts.isParenthesizedExpression(e) || ts.isJsxExpression(e))) e = e.expression;

  if (ts.isStringLiteral(e) || ts.isNoSubstitutionTemplateLiteral(e)) {
    return [{ text: e.text, offset: e.getStart(), layer: branchLayer(e.text), conditional: false }];
  }

  if (ts.isTemplateExpression(e)) {
    // 段序列：{literal} {expr} {literal} ...
    const segs = [];
    segs.push({ kind: "lit", text: e.head ? e.head.text : "", node: e.head });
    for (const sp of e.templateSpans) {
      segs.push({ kind: "expr", node: sp.expression, offset: sp.expression.getStart() });
      segs.push({ kind: "lit", text: sp.literal ? sp.literal.text : "", node: sp.literal });
    }
    let acc = [""];
    // 每支维护：前缀起点、前缀长度、本段候选起点 —— 用于把 text-* 的索引换算回源码偏移。
    let preStart = [e.getStart() + 1]; // +1 跳过反引号
    let preLen = [0];
    let candStart = [null];
    let condChoices = [[]];
    let anyConditional = false;
    let expandable = true;
    for (const seg of segs) {
      if (seg.kind === "lit") {
        acc = acc.map((x) => x + seg.text);
        preLen = preLen.map((n) => n + seg.text.length);
        continue;
      }
      let cands = null;
      const cond = seg.node;
      if (ts.isConditionalExpression(cond)) {
        const t = strOf(cond.whenTrue);
        const fb = strOf(cond.whenFalse);
        if (t != null && fb != null) cands = [t, fb];
      }
      if (!cands) {
        expandable = false;
        break;
      }
      anyConditional = true;
      const ck = normCond(cond.condition.getText());
      const s0 = ts.isParenthesizedExpression(cond.whenTrue) ? cond.whenTrue.expression.getStart() : cond.whenTrue.getStart();
      const s1 = ts.isParenthesizedExpression(cond.whenFalse) ? cond.whenFalse.expression.getStart() : cond.whenFalse.getStart();
      const base = acc;
      const next = [];
      const nextPreStart = [];
      const nextPreLen = [];
      const nextCand = [];
      const nextCond = [];
      for (let i = 0; i < base.length; i++) {
        next.push(base[i] + cands[0]);
        nextPreStart.push(s0);
        nextPreLen.push(base[i].length);
        nextCand.push(s0);
        nextCond.push([...condChoices[i], { key: ck, idx: 0 }]);
        next.push(base[i] + cands[1]);
        nextPreStart.push(s1);
        nextPreLen.push(base[i].length);
        nextCand.push(s1);
        nextCond.push([...condChoices[i], { key: ck, idx: 1 }]);
      }
      acc = next;
      preStart = nextPreStart;
      preLen = nextPreLen;
      candStart = nextCand;
      condChoices = nextCond;
    }
    if (expandable && acc.length) {
      return acc.map((text, i) => ({
        text,
        // 换算：m.index 落在前缀里 → 用前缀起点；否则用本段候选起点。
        abs: (mIndex) => (mIndex < preLen[i] ? preStart[i] + mIndex : candStart[i] + (mIndex - preLen[i])),
        layer: branchLayer(text),
        conditional: anyConditional,
        condChoices: condChoices[i],
      }));
    }
  }

  // 回退：无法静态展开
  return [{ text: full, offset: init.getStart(), layer: null, conditional: true, condKey: null }];
}

function strOf(node) {
  let e = node;
  while (e && ts.isParenthesizedExpression(e)) e = e.expression;
  if (ts.isStringLiteral(e) || ts.isNoSubstitutionTemplateLiteral(e)) return e.text;
  return null;
}

/** 某分支文本自己的底色层（若有 bg-* / .card 等，覆盖元素自身层） */
function branchLayer(text) {
  if (!text) return null;
  return componentBgLayer(text) || bgLayerFromClassText(text);
}

// ---- 组件定义表（用于跨组件边界继承底色链）----
const fileCache = new Map();
function getFile(file) {
  if (!fileCache.has(file)) {
    const text = fs.readFileSync(file, "utf8");
    const sf = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
    fileCache.set(file, { sf, text });
  }
  return fileCache.get(file);
}

const compDefs = new Map(); // 组件名 -> { sf, file, body }
for (const file of srcFiles) {
  const { sf } = getFile(file);
  (function collect(node) {
    if (ts.isFunctionDeclaration(node) && node.name && /^[A-Z]/.test(node.name.text) && node.body) {
      compDefs.set(node.name.text, { sf, file, body: node.body });
    }
    if (ts.isVariableStatement(node)) {
      for (const d of node.declarationList.declarations) {
        if (
          ts.isIdentifier(d.name) &&
          /^[A-Z]/.test(d.name.text) &&
          d.initializer &&
          (ts.isArrowFunction(d.initializer) || ts.isFunctionExpression(d.initializer)) &&
          d.initializer.body
        ) {
          compDefs.set(d.name.text, { sf, file, body: d.initializer.body });
        }
      }
    }
    ts.forEachChild(node, collect);
  })(sf);
}

// ---- JSX 变量表：const x = (<>…</>) / const x = (<div/>) —— 用于 {x} 形式的间接引用 ----
const jsxVars = new Map(); // `${file}|${name}` -> { sf, file, node }
for (const file of srcFiles) {
  const { sf } = getFile(file);
  (function collect(node) {
    if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.initializer) {
      let e = node.initializer;
      while (e && ts.isParenthesizedExpression(e)) e = e.expression;
      if (e && (ts.isJsxElement(e) || ts.isJsxFragment(e) || ts.isJsxSelfClosingElement(e))) {
        jsxVars.set(`${file}|${node.name.text}`, { sf, file, node: e });
      }
    }
    ts.forEachChild(node, collect);
  })(sf);
}

/** 组件根节点的底色层（取第一个 return 的顶层 JSX；根为 fragment 时返回 null） */
function rootLayerOf(def) {
  let found = null;
  (function visit(node) {
    if (found) return;
    if (ts.isReturnStatement(node)) {
      let e = node.expression;
      while (e && ts.isParenthesizedExpression(e)) e = e.expression;
      if (e && ts.isJsxFragment(e)) return;
      if (e && (ts.isJsxElement(e) || ts.isJsxSelfClosingElement(e))) {
        const opening = ts.isJsxElement(e) ? e.openingElement : e;
        const clsAttr = opening.attributes.properties.find((a) => a.name && a.name.getText() === "className");
        const cls = classTextOf(clsAttr);
        found = componentBgLayer(cls) || bgLayerFromClassText(cls);
        return;
      }
    }
    ts.forEachChild(node, visit);
  })(def.body);
  return found;
}

const occurrences = [];
const actualPairs = new Map(); // "textToken|bgToken" -> count
const occIndex = new Map(); // "file|line|textToken" -> occurrences 下标

function record(rec) {
  const key = `${rec.file}|${rec.line}|${rec.textToken}`;
  const prev = occIndex.get(key);
  if (prev === undefined) {
    occIndex.set(key, occurrences.length);
    occurrences.push(rec);
  } else if (rec.chain.length > occurrences[prev].chain.length) {
    occurrences[prev] = rec; // 取链更长（更具体）的那次命中
  }
}

function walkNode(node, stack, file, sf, depth) {
  if (depth > 8) return;
  if (ts.isJsxElement(node) || ts.isJsxSelfClosingElement(node)) {
    const opening = ts.isJsxElement(node) ? node.openingElement : node;
    const tagName = opening.tagName.getText();
    const attrs = opening.attributes.properties;
    const clsAttr = attrs.find((a) => a.name && a.name.getText() === "className");
    const cls = classTextOf(clsAttr);
    const layer = componentBgLayer(cls) || bgLayerFromClassText(cls) || inlineStyleLayer(attrs);

    const textVars = [];
    if (cls && clsAttr.initializer) {
      const basePos = clsAttr.initializer.getStart();
      // 装饰图标（lucide 等 SVG）走 WCAG 1.4.11 的 3:1，不适用文字 4.5:1。
      // 判据：aria-hidden 且标签是首字母大写的组件（<Check />、<ShieldCheck />）；
      // 真元素（<span>/<p>/…）即使 aria-hidden 也按文字判。
      const isIcon =
        ts.isJsxSelfClosingElement(node) &&
        /^[A-Z]/.test(tagName) &&
        attrs.some((a) => a.name && a.name.getText() === "aria-hidden");

      // 把 className 表达式拆成若干「互斥分支」，每支给出自己的文本串与底色覆盖。
      // 三元 `c ? "bg-ok/15 text-dt-ink" : "bg-surface-hover text-fg-muted"` 必须**按支分别判**
      // （两支底色不同），不能只取更差的一支，否则会把「选中态 accent 实底 + accent-fg」误判。
      const branches = splitClassNameBranches(clsAttr.initializer);
      const styleByCond = new Map();
      for (const b of inlineStyleBranches(attrs)) if (!styleByCond.has(b.condKey)) styleByCond.set(b.condKey, b.tokens);
      for (const br of branches) {
        const text = br.text != null ? br.text : cls;
        const re = /(?<![-\w:])text-([a-z0-9-]+)(?![-\w])/gi;
        let m;
        while ((m = re.exec(text))) {
          const v = utilToVar[m[1]];
          if (v && byVar.has(v)) {
            const abs = br.abs ? br.abs(m.index) : basePos + m.index;
            // className 三元与 style 三元共享同一条件时，按「支序号」配对取底色。
            const choice = (br.condChoices || []).find((c) => styleByCond.has(c.key));
            const toks = choice ? styleByCond.get(choice.key) : null;
            const st = toks ? toks[choice.idx] : null;
            const line = sf.getLineAndCharacterOfPosition(abs).line + 1;
            textVars.push({
              token: v,
              util: m[1],
              line,
              conditional: br.conditional,
              icon: isIcon,
              branchLayer: br.layer,
              branchText: br.text,
              styleToken: st && byVar.has(st) ? st : null,
            });
          }
        }
      }
      // dark:text-* 覆盖：暗色下实际用的是被覆盖的那个 token。
      // 只覆盖**同名工具类** —— `text-fg-muted dark:text-fg` 不该把同一元素里其它
      // text-* 也改掉；任意值写法 dark:text-[rgb(14,20,32)] 作用于它前面最近的那个 text-*。
      const dm = cls.match(/dark:text-([a-z0-9-]+)/);
      const darkTokenVar = dm && utilToVar[dm[1]] && byVar.has(utilToVar[dm[1]]) ? utilToVar[dm[1]] : null;
      let darkRawColor = null;
      let darkUtil = dm ? dm[1] : null;
      if (!darkTokenVar) {
        const dmRaw = cls.match(/dark:text-\[([^\]]+)\]/);
        if (dmRaw) {
          darkRawColor = parseColor(dmRaw[1]);
          const before = cls.slice(0, dmRaw.index);
          const re = /(?<![-\w:])text-([a-z0-9-]+)(?![-\w])/gi;
          let mm;
          while ((mm = re.exec(before))) darkUtil = mm[1];
        }
      }
      for (const tv of textVars) {
        if (tv.util !== darkUtil) continue;
        if (darkTokenVar) tv.darkToken = darkTokenVar;
        else if (darkRawColor) tv.darkRaw = darkRawColor;
      }
    }
    if (textVars.length) {
      const chain = layer ? [...stack, layer] : [...stack];
      for (const tv of textVars) {
        // 分支自带的底色层（三元支里的 bg-*）覆盖元素自身层；
        // 若 className 支与 style 三元共享同一条件，则用 style 那支的底（二者常分处两个属性）。
        let effChain = chain;
        if (tv.branchLayer) effChain = [...chain.slice(0, -1), tv.branchLayer];
        else if (tv.styleToken) effChain = [...chain.slice(0, -1), { token: tv.styleToken, alpha: 1, via: "inline-style" }];
        let accL = { ...byVar.get(BODY_BG).light };
        let accD = { ...byVar.get(BODY_BG).dark };
        for (const l of effChain) {
          const tk = byVar.get(l.token);
          if (!tk) continue;
          accL = over({ r: tk.light.r, g: tk.light.g, b: tk.light.b, a: tk.light.a * l.alpha }, accL);
          accD = over({ r: tk.dark.r, g: tk.dark.g, b: tk.dark.b, a: tk.dark.a * l.alpha }, accD);
        }
        const inner = effChain.length ? effChain[effChain.length - 1].token : BODY_BG;
        const darkTok = tv.darkRaw
          ? { light: tv.darkRaw, dark: tv.darkRaw }
          : byVar.get(tv.darkToken || tv.token);
        record({
          file: path.relative(FRONTEND, file).replace(/\\/g, "/"),
          line: tv.line,
          textToken: tv.token,
          textUtil: tv.util,
          darkToken: tv.darkToken || null,
          conditional: !!tv.conditional,
          icon: !!tv.icon,
          bgToken: inner,
          chain: effChain.map((l) => `${l.token}${l.alpha < 1 ? `@${l.alpha}` : ""}`),
          compositeLight: accL,
          compositeDark: accD,
          ratioLight: round2(contrast(byVar.get(tv.token).light, accL)),
          ratioDark: round2(contrast(darkTok.dark, accD)),
        });
        const pk = `${tv.token}|${inner}`;
        actualPairs.set(pk, (actualPairs.get(pk) || 0) + 1);
      }
    }

    const newStack = layer ? [...stack, layer] : stack;
    if (ts.isJsxElement(node)) node.children.forEach((c) => walkNode(c, newStack, file, sf, depth));
    const def = compDefs.get(tagName);
    // 以 JSX 形式作为 prop 传入的内容（如 source={<>…</>} / professional={<>…</>}）：
    // 它被渲染在子组件根节点内部，所以链上补一层子组件根底色（子组件根节点自身不重复计）。
    const propStack = def && rootLayerOf(def) ? [...newStack, rootLayerOf(def)] : newStack;
    for (const a of attrs) if (a.initializer) walkNode(a.initializer, propStack, file, sf, depth);
    // 组件边界：走进定义体（根节点自身的底色层由定义体内的根 JSX 自然补上，不重复预置）
    if (def) walkNode(def.body, newStack, def.file, def.sf, depth + 1);
    return;
  }
  // {x} / {cond && <x/>} 这类表达式：跟着变量把 JSX 也走一遍（继承当前底色链）
  if (ts.isJsxExpression(node) && node.expression) {
    let e = node.expression;
    while (e && ts.isParenthesizedExpression(e)) e = e.expression;
    if (ts.isIdentifier(e)) {
      const v = jsxVars.get(`${file}|${e.text}`);
      if (v && depth < 10) {
        walkNode(v.node, stack, v.file, v.sf, depth + 1);
        return;
      }
    }
  }
  ts.forEachChild(node, (c) => walkNode(c, stack, file, sf, depth));
}

for (const file of srcFiles) {
  const { sf } = getFile(file);
  walkNode(sf, [], file, sf, 0);
}

const result = {
  tokens: tokens.map((t) => ({ name: t.name, light: t.lightRaw, dark: t.darkRaw })),
  textTokens,
  bgTokens,
  utilToVar,
  light: matrix("light"),
  dark: matrix("dark"),
  occurrences,
  actualPairs: [...actualPairs.entries()].map(([k, n]) => ({ pair: k, count: n })),
};

/** 矩阵 FAIL 格 × 源码实际使用 交叉判定：
 *  「理论不可用」= 矩阵值 <4.5 但源码从未这样组合（只是数学上不行，不是缺陷）；
 *  「实际违规」= 源码真这样组合，且**复合底色**（含 alpha 叠加/玻璃）算出的比值仍 <4.5；
 *  「实际合规（复合豁免）」= 组合出现过，矩阵值 <4.5 是因为半透明底被当成不透明，实际复合后达标。 */
function crossJudge(theme) {
  const rows = [];
  for (const row of matrix(theme)) {
    for (const c of row.cells) {
      if (!c.fail) continue;
      const hits = occurrences.filter((o) => o.textToken === c.text && o.bgToken === c.bg);
      if (!hits.length) {
        rows.push({ theme, text: c.text, bg: c.bg, ratio: c.ratio, used: 0, real: null, verdict: "理论不可用" });
        continue;
      }
      // 装饰图标（aria-hidden + 组件标签）按 WCAG 1.4.11 的 3:1 判，文字按 4.5:1。
      // 同一组合里若既有图标又有文字，取更严的文字口径。
      const icons = hits.filter((o) => o.icon);
      const texts = hits.filter((o) => !o.icon);
      const pick = (list) => list.map((o) => (theme === "light" ? o.ratioLight : o.ratioDark));
      // 三元条件类的两支都要达标 → 取 min（最坏分支），不做豁免。
      const textReal = texts.length ? round2(Math.min(...pick(texts))) : null;
      const iconReal = icons.length ? round2(Math.min(...pick(icons))) : null;
      let verdict;
      if (textReal != null && textReal < 4.5) verdict = "实际违规（文字）";
      else if (iconReal != null && iconReal < 3) verdict = "实际违规（图标 <3:1）";
      else verdict = texts.length ? "实际合规（复合豁免）" : "实际合规（图标 ≥3:1）";
      rows.push({
        theme, text: c.text, bg: c.bg, ratio: c.ratio, used: hits.length,
        real: textReal ?? iconReal, textReal, iconReal, verdict,
        // 落点明细：违规项必须能定位到 file:line，否则无法复核。
        loci: hits.map((h) => `${h.file}:${h.line}${h.conditional ? "(条件)" : ""}${h.icon ? "(图标)" : ""}`),
      });
    }
  }
  return rows;
}
const cross = [...crossJudge("light"), ...crossJudge("dark")];
result.cross = cross;

const fmt = (c) => `rgb(${c.r} ${c.g} ${c.b})`;

if (JSON_MODE) {
  console.log(JSON.stringify(result, null, 2));
} else {
  console.log("=== TOKENS ===");
  for (const t of tokens) console.log(`${t.name}\tlight=${fmt(t.light)}\tdark=${fmt(t.dark)}`);

  console.log("\n=== text tokens（源码实际使用）===\n" + textTokens.join(", "));
  console.log("\n=== bg tokens（源码实际使用 + 玻璃）===\n" + bgTokens.join(", "));

  for (const theme of ["light", "dark"]) {
    console.log(`\n=== MATRIX (${theme}) ===`);
    console.log("列 = 底色有效值；! = <4.5 FAIL，!! = ≤3.0 连非文字阈值都不够");
    console.log(`${"text\\bg"}\t${bgTokens.join("\t")}`);
    for (const row of matrix(theme)) {
      const line = [row.text, ...row.cells.map((c) => (c.fail ? (c.nonText ? `${c.ratio}!!` : `${c.ratio}!`) : `${c.ratio}`))];
      console.log(line.join("\t"));
    }
  }

  const list = ONLY_FG_SUBTLE ? occurrences.filter((o) => o.textToken === "--c-fg-subtle") : occurrences;
  console.log(`\n=== OCCURRENCES（${list.length}）===`);
  console.log("file:line\ttext\t底色链\t复合底(亮)\t亮比值\t复合底(暗)\t暗比值\t判定(暗)");
  for (const o of list) {
    const verdict = o.ratioDark < 4.5 ? (o.conditional ? "条件类名" : "FAIL") : "pass";
    console.log(
      `${o.file}:${o.line}\t${o.textUtil}\t[${o.chain.join(" → ")}]\t${fmt(o.compositeLight)}\t${o.ratioLight}\t${fmt(o.compositeDark)}\t${o.ratioDark}\t${verdict}`
    );
  }

  console.log(`\n=== CROSS（矩阵 FAIL 格 × 源码实际使用）===`);
  console.log("theme\ttext\tbg\t矩阵值\t使用次数\t复合实测\t判定");
  for (const c of cross) {
    console.log([c.theme, c.text, c.bg, c.ratio, c.used, c.real == null ? "-" : c.real, c.verdict].join("\t"));
    if (c.verdict.startsWith("实际违规")) console.log(`    落点: ${(c.loci || []).join(", ")}`);
  }

  const t = list.filter((o) => o.textUtil === "fg-subtle");
  console.log(`\n=== SUMMARY（${ONLY_FG_SUBTLE ? "仅 fg-subtle" : "全部文字 token"}）===`);
  // 底色链为空 = 直接落在 body 底色（--c-surface-base）上，属「已知」而非「未知」
  console.log(`合计 ${list.length}\t违规 ${list.filter((o) => o.ratioDark < 4.5 && !o.conditional).length}\t合规 ${list.filter((o) => o.ratioDark >= 4.5).length}\t条件类名 ${list.filter((o) => o.conditional).length}\t底色未知 0`);
}
