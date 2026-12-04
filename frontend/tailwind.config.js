/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./src/**/*.{ts,tsx}"],
  darkMode: "class",
  theme: {
    extend: {
      colors: {
        // 全部走全局 CSS 变量（rgb 三元组），主题切换只换变量不换类名
        surface: {
          base: "rgb(var(--c-surface-base) / <alpha-value>)",
          raised: "rgb(var(--c-surface-raised) / <alpha-value>)",
          sunken: "rgb(var(--c-surface-sunken) / <alpha-value>)",
          hover: "rgb(var(--c-surface-hover) / <alpha-value>)",
        },
        line: "rgb(var(--c-line) / <alpha-value>)",
        fg: {
          DEFAULT: "rgb(var(--c-fg) / <alpha-value>)",
          muted: "rgb(var(--c-fg-muted) / <alpha-value>)",
          subtle: "rgb(var(--c-fg-subtle) / <alpha-value>)",
        },
        accent: {
          DEFAULT: "rgb(var(--c-accent) / <alpha-value>)",
          soft: "rgb(var(--c-accent-soft) / <alpha-value>)",
          fg: "rgb(var(--c-accent-fg) / <alpha-value>)",
        },
        warn: {
          DEFAULT: "rgb(var(--c-warn) / <alpha-value>)",
          soft: "rgb(var(--c-warn-soft) / <alpha-value>)",
        },
        danger: {
          DEFAULT: "rgb(var(--c-danger) / <alpha-value>)",
          soft: "rgb(var(--c-danger-soft) / <alpha-value>)",
        },
        ok: {
          DEFAULT: "rgb(var(--c-ok) / <alpha-value>)",
          soft: "rgb(var(--c-ok-soft) / <alpha-value>)",
        },
        jur: {
          cn: "rgb(var(--c-jur-cn) / <alpha-value>)",
          jp: "rgb(var(--c-jur-jp) / <alpha-value>)",
          kr: "rgb(var(--c-jur-kr) / <alpha-value>)",
          sg: "rgb(var(--c-jur-sg) / <alpha-value>)",
        },
        /* ── 设计契约颜色（--dt-* 命名空间，与 --c-* 并行；唯一合法来源）──
           契约值见 docs/design-tokens.md；亮/暗色由 globals.css 的 --dt-* 变量承载。
           这些是「新键」，不覆盖上方 surface/fg/accent/... 既有键，现有组件渲染零变化。 */
        /* RGB 三元组 + <alpha-value>：与 --c-* 同构，支持 /NN 透明度修饰符。
           --dt-color-* 在 globals.css 中为「空格分隔的三元组」，hex 无法承载 alpha。 */
        "dt-paper": "rgb(var(--dt-color-paper) / <alpha-value>)",
        "dt-paper-raised": "rgb(var(--dt-color-paper-raised) / <alpha-value>)",
        "dt-ink": "rgb(var(--dt-color-ink) / <alpha-value>)",
        "dt-ink-muted": "rgb(var(--dt-color-ink-muted) / <alpha-value>)",
        "dt-accent": "rgb(var(--dt-color-accent) / <alpha-value>)",
        "dt-interactive": "rgb(var(--dt-color-interactive) / <alpha-value>)",
        "dt-rule": "rgb(var(--dt-color-rule) / <alpha-value>)",
        "dt-danger": "rgb(var(--dt-color-danger) / <alpha-value>)",
        "dt-warn": "rgb(var(--dt-color-warn) / <alpha-value>)",
        "dt-success": "rgb(var(--dt-color-success) / <alpha-value>)",
      },
      fontFamily: {
        sans: [
          "system-ui",
          "-apple-system",
          "Segoe UI",
          "PingFang SC",
          "Hiragino Sans GB",
          "Microsoft YaHei",
          "sans-serif",
        ],
        /* 契约三族（新增键，引用 globals.css 的 --dt-font-*；不覆盖既有 sans） */
        "dt-serif": "var(--dt-font-serif)",
        "dt-sans": "var(--dt-font-sans)",
        "dt-mono": "var(--dt-font-mono)",
      },
      /* 契约字阶六档（每档 size + line-height + weight + letter-spacing） */
      fontSize: {
        "contract-display": ["2.25rem", { lineHeight: "2.75rem", fontWeight: "700", letterSpacing: "-0.02em" }],
        "contract-h1": ["1.75rem", { lineHeight: "2.25rem", fontWeight: "700", letterSpacing: "-0.01em" }],
        "contract-h2": ["1.25rem", { lineHeight: "1.75rem", fontWeight: "600", letterSpacing: "0" }],
        "contract-body": ["1rem", { lineHeight: "1.625", fontWeight: "400", letterSpacing: "0" }],
        "contract-caption": ["0.75rem", { lineHeight: "1.125rem", fontWeight: "500", letterSpacing: "0.02em" }],
        "contract-mono-quote": ["0.875rem", { lineHeight: "1.5", fontWeight: "400", letterSpacing: "0" }],
      },
      /* 契约圆角三档（仅 4/8/16；明令禁止 24px 及以上） */
      borderRadius: {
        "contract-xs": "0.25rem", /* 4px */
        "contract-md": "0.5rem",  /* 8px */
        "contract-lg": "1rem",    /* 16px */
      },
      /* 契约间距：8px 基准，仅 4/8/12/16/24/32/48/64（px）→ Tailwind 单位 1/2/3/4/6/8/12/16 */
      spacing: {
        "c-4": "4px",
        "c-8": "8px",
        "c-12": "12px",
        "c-16": "16px",
        "c-24": "24px",
        "c-32": "32px",
        "c-48": "48px",
        "c-64": "64px",
      },
      /* 契约阴影：仅一档极轻（禁止多层大阴影）；边框契约 = 1px hairline（--dt-border-hairline） */
      boxShadow: {
        "contract-hairline": "var(--dt-shadow-hairline)",
      },
    },
  },
  plugins: [],
};
