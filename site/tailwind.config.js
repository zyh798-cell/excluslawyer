/** @type {import('tailwindcss').Config} */
// 仅复制 frontend/tailwind.config.js 的 --dt-* / contract-* 映射。
// 不引入 --c-*，不新增任何色值、字号、圆角或阴影。
module.exports = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}", "./lib/**/*.{ts,tsx}"],
  darkMode: "class",
  theme: {
    extend: {
      colors: {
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
        "dt-serif": "var(--dt-font-serif)",
        "dt-sans": "var(--dt-font-sans)",
        "dt-mono": "var(--dt-font-mono)",
      },
      fontSize: {
        "contract-display": ["2.25rem", { lineHeight: "2.75rem", fontWeight: "700", letterSpacing: "-0.02em" }],
        "contract-h1": ["1.75rem", { lineHeight: "2.25rem", fontWeight: "700", letterSpacing: "-0.01em" }],
        "contract-h2": ["1.25rem", { lineHeight: "1.75rem", fontWeight: "600", letterSpacing: "0" }],
        "contract-body": ["1rem", { lineHeight: "1.625", fontWeight: "400", letterSpacing: "0" }],
        "contract-caption": ["0.75rem", { lineHeight: "1.125rem", fontWeight: "500", letterSpacing: "0.02em" }],
        "contract-mono-quote": ["0.875rem", { lineHeight: "1.5", fontWeight: "400", letterSpacing: "0" }],
      },
      borderRadius: {
        "contract-xs": "0.25rem",
        "contract-md": "0.5rem",
        "contract-lg": "1rem",
      },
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
      boxShadow: {
        "contract-hairline": "var(--dt-shadow-hairline)",
      },
    },
  },
  plugins: [],
};
