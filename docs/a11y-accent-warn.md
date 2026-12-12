# 必读文字对比度修复（v0.1.1 · frontend/src 58 处）

> 本文件合并自临时审计 `_visual_review/site/accent_warn_audit.md`（120 命中：
> 不合规 58 / 合规 51 / 非渲染·装饰 11），并把结论收口进仓库。
> 修复范围：**仅 `frontend/`**；`site/` 只做文字色调整（无布局、无文案改动）。

## 1. 口径

- **测量脚本（可重复）**：`frontend/scripts/contrast-audit.mjs`
  ```
  node frontend/scripts/contrast-audit.mjs <baseUrl> <page...> [--theme light|dark]
  ```
  用 Playwright Chromium 逐文本元素取 computed `color`/`font-size`/`font-weight`，
  向上 alpha 合成有效背景色，按 WCAG 相对亮度算比值；阈值：
  非文字 N/A；`<18.66px` 且非 bold → 4.5:1；`≥24px` 或 `≥18.66px`+bold(≥700) → 3:1。
  机器可读结果走 stdout（JSON，含 `totalViolations`），人读摘要走 stderr。
  依赖：`playwright-core@1.64.0`（devDependency，复用本机已装 Chromium，不下浏览器）。

- **基线（修复前）**：静态源行清点 = **58 处必读文字不合规**；动态实测 `/` + `/mock-trial`
  默认态亮色 **1** 处（`text-dt-accent` 16px，纸底 2.64:1）、暗色 **8** 处
  （白字落暗色 accent 填充 `#5b8cff` 3.16:1）。
  - 差异来源说明：静态清点覆盖全部 `frontend/src`（含条件分支视图、hover 变体、测试断言行），
    动态实测只覆盖两条静态路由的默认渲染态，多数不合规项位于 CaseView/OpinionView/
    MockTrialView 子面板与 `hover:` 态，不在默认 DOM 内 → 58 为修复范围，动态脚本为复测验证器。

## 2. 修复策略（不改 token，不做全局重配色）

- **A**：必读小字一律改 `text-dt-ink` / `text-fg`（墨色，亮/暗主题双通过）。
- **B**：语义色只保留在**竖条 / 边框 / 圆点 / 低透明底色**等非文字载体上，不再作为 11–16px 文字前景。
- **C**：本来就合规的值不动（如 `text-accent-soft` 5.00:1、`text-danger` on `bg-danger/10` 4.53:1）。
- **拒绝项**：不加深 `--dt-accent` / `--dt-warn` 等 token 本身（会破坏设计契约），
  故小字只能改文字色、颜色退位到非文字载体。

### 关键前后对照（亮色 / 纸底 rgb(242,238,230)）

| 前景 token | 修复前 | 修复后 | 载体 |
|---|---|---|---|
| `text-dt-accent` 正文 | 2.64:1 ✗ | 改用 `text-dt-ink` 15.92:1 ✓ | 保留 `border-l-2 border-dt-accent` / `bg-dt-accent/15` / `dot` |
| `text-dt-warn` 16px | 2.75:1 ✗ | 改用 `text-dt-ink` ✓ | 保留左侧 `border-l-2 border-warn` |
| `text-dt-success` 正文 | 4.23:1 ✗ | 改用 `text-dt-ink` ✓ | 同上（tone 语义由竖条承载） |
| `text-warn` 12–14px | 3.18–3.79:1 ✗ | 改用 `text-dt-ink` ✓ | 保留 `bg-warn/15` / `bg-warn/10` / `border-warn` |
| `text-ok` chip | 3.65–3.90:1 ✗ | 改用 `text-dt-ink` ✓ | 保留 `bg-ok/15` / `dot` |
| `text-danger` 正文 | 4.20:1 ✗ | 改用 `text-dt-ink` ✓ | 保留 `border-danger` / `bg-danger/10` |
| `hover:text-ok/warn` | 3.83 / 3.28:1 ✗ | 改用 `hover:text-dt-danger` 5.68:1 ✓ | — |

## 3. 覆盖文件（14 个组件 + 2 个测试）

| 文件 | 主要改动 |
|---|---|
| `app/page.tsx` | NLI/风险 chip、错误 alert、hover 反馈按钮、dt-ink |
| `components/FactPanel.tsx` | FACT_META（已确认/待核实/假设 → ink） |
| `components/FactBoardPanel.tsx` | STATUS_META / EV_STATUS_CLS / TYPE_BADGE / 头部统计 chip |
| `components/ContractView.tsx` | RISK_META + 汇总条 chip + 时效提示段 |
| `components/CitationPanel.tsx` | STATUS_META（现行有效/已修订/已废止）+ 修订历史 |
| `components/CaseView.tsx` | RESULT_META |
| `components/MockTrialView.tsx` | DECISION/SUPPORT/LIMIT meta、证明力 chip、风险/时效/免责段 |
| `components/OpinionView.tsx` | RISK_META、tone 组件、dt-accent 条文号改 ink + border 承载、状态 chip |
| `components/OpinionPanel.tsx` | 错误 alert + 五段引导文字 |
| `components/PlainAnswerCard.tsx` | 风险标题 |
| `components/ProceedingRoutesPanel.tsx` | STATUS_META + 待核实/规则生成/前置缺失 |
| `components/ScenarioQuestionnaire.tsx` | 校验错误/必填星号（`text-dt-danger`） |
| `components/ToolboxView.tsx` | 公式 caveats / 要点 |
| `components/ByokSettings.tsx` | BYOK 状态 chip |
| `test/fact-board.test.tsx` | 断言改 `text-dt-ink` |
| `test/opinion-document.test.tsx` | 风险三档断言改 `text-dt-ink` |

- **未改（判定为合规或非渲染）**：`text-accent-soft` 系列（5.00–6.09:1）、
  `aria-hidden` 装饰序号（`OpinionView` 175/496，纯装饰编号）、`aria-hidden` 图标色。

## 4. 复测结果（修复后）

| 主题 | 命令 | 结果 |
|---|---|---|
| 亮色 | `node scripts/contrast-audit.mjs http://127.0.0.1:3103 / /mock-trial --theme light` | **0** 违规 |
| 暗色 | `… --theme dark` | **0** 违规 |

- 前端构建：`next build` 通过（`/` 140 kB First Load JS、`/mock-trial` 109 kB）。
- vitest：`105 passed / 2 skipped (107)`，与基线一致。
- 后端 pytest：KI-12 相关 `test_proceeding.py` **24 passed**（全量见回归报告）。
