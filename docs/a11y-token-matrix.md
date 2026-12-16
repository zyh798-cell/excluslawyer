# token 对比度矩阵与未渲染态判定（v0.1.1 · a11y 收口）

> 本文件是 `frontend/scripts/contrast-audit.mjs`（逐状态渲染审计）的补充与替代口径：
> **矩阵判定**从 token 值直接算出，不依赖某个状态是否被驱动到，因此能收敛上一轮
> 91 处 `text-fg-subtle` 中 **70 处未渲染 = 未测** 的不确定性。
>
> 复现命令（在 `frontend/` 下）：
> ```
> node scripts/token-contrast.mjs              # token + 两张矩阵 + 落点表 + 交叉判定 + 汇总
> node scripts/token-contrast.mjs --only-fg-subtle
> node scripts/token-contrast.mjs --json       # 机器可读
> ```

## 1. 口径

| 项 | 定义 |
|---|---|
| 比值 | WCAG 2.x 相对亮度公式，`(L1+0.05)/(L2+0.05)`，保留两位小数 |
| 文字阈值 | 4.5:1（AA 正文）；本表不对大字号放宽，统一按 4.5 判 |
| 非文字阈值 | 3:1（WCAG 1.4.11），**仅**用于 `KgPanel.tsx:180` 的图标 |
| 底色 | 沿 JSX 祖先链逐层 alpha 合成；`.card`→`--glass-bg`、`.card-strong`→`--glass-bg-strong`、`.neu-inset`→`--c-surface-sunken`、`.neu`→`--c-surface-raised`；链为空 = 落在 `--c-surface-base`（body 底，**已知**，非未知） |
| 跨组件 | 组件定义表 + 组件内联（继承使用处祖先链）+ JSX 变量内联（`{professional}` 这类间接引用） |
| 条件类名 | 含三元表达式的 className 同时含两个分支的类，静态无法确定命中哪支 → 标「条件类名」，**不计入违规** |
| `dark:text-*` | 暗色下按被覆盖的 token 计算，不沿用基态 token |
| inline `style` | `style={{ background: "rgb(var(--c-accent))" }}` 单独抽取，避免漏判 |

矩阵列 = 源码里**实际被 `bg-*` 工具类用到**的底色 token + 两个玻璃 token；
行 = 源码里**实际被 `text-*` 用到**的文字 token。矩阵格值是「底色视为不透明」的保守值，
所以半透明白底（`bg-warn/10` 等）在矩阵里会显得很低 —— 真实值看第 4 节的复合实测。

## 2. token 原始值

`--c-*` / `--dt-*` 两个命名空间，亮色 `:root`、暗色 `html.dark`，照抄 `globals.css`。

| token | 亮色原始值 | 暗色原始值 |
|---|---|---|
| `--c-accent` | `47 107 237` | `91 140 255` |
| `--c-accent-fg` | `255 255 255` | `255 255 255` |
| `--c-accent-soft` | `37 91 204` | `143 176 255` |
| `--c-danger` | `202 48 48` | `242 109 109` |
| `--c-danger-soft` | `254 226 226` | `242 109 109 / 0.15` |
| `--c-fg` | `23 32 51` | `226 232 240` |
| `--c-fg-muted` | `71 85 105` | `148 163 184` |
| `--c-fg-subtle` | `88 100 119` | `118 132 152` |
| `--c-graph-line` | `100 116 139` | `100 116 139` |
| `--c-graph-node` | `255 255 255` | `17 23 43` |
| `--c-graph-node-stroke` | `148 163 184` | `71 85 105` |
| `--c-graph-text` | `30 41 59` | `226 232 240` |
| `--c-info-soft` | `219 234 254` | `91 140 255 / 0.15` |
| `--c-jur-cn` | `178 34 34` | `248 113 113` |
| `--c-jur-jp` | `175 30 100` | `244 114 182` |
| `--c-jur-kr` | `0 107 102` | `45 212 191` |
| `--c-jur-sg` | `146 64 14` | `251 191 36` |
| `--c-line` | `203 213 227` | `255 255 255 / 0.12` |
| `--c-ok` | `22 137 84` | `89 201 140` |
| `--c-ok-soft` | `209 250 229` | `89 201 140 / 0.15` |
| `--c-surface-base` | `244 247 252` | `11 16 32` |
| `--c-surface-hover` | `228 234 245` | `26 34 56` |
| `--c-surface-raised` | `255 255 255` | `17 23 43` |
| `--c-surface-sunken` | `234 239 248` | `8 12 26` |
| `--c-warn` | `180 118 17` | `242 178 92` |
| `--c-warn-soft` | `254 243 199` | `242 178 92 / 0.15` |
| `--dt-color-accent` | `200 134 26` | `224 169 58` |
| `--dt-color-danger` | `163 58 43` | `232 147 127` |
| `--dt-color-ink` | `14 20 32` | `236 228 212` |
| `--dt-color-ink-muted` | `74 85 104` | `169 159 140` |
| `--dt-color-interactive` | `94 169 201` | `127 194 222` |
| `--dt-color-paper` | `242 238 230` | `20 17 12` |
| `--dt-color-paper-raised` | `251 249 243` | `30 26 18` |
| `--dt-color-rule` | `216 210 196` | `44 40 32` |
| `--dt-color-success` | `63 125 88` | `111 191 154` |
| `--dt-color-warn` | `217 119 6` | `240 165 69` |

`--glass-*` 是玻璃拟态载体（本身带 alpha，需叠在 `--c-surface-base` 上才是有效底色）：

| token | 亮色原始值 | 暗色原始值 |
|---|---|---|
| `--glass-bg` | `255 255 255 / 0.62` | `17 23 43 / 0.55` |
| `--glass-bg-strong` | `255 255 255 / 0.82` | `17 23 43 / 0.82` |
| `--glass-border` | `255 255 255 / 0.65` | `255 255 255 / 0.10` |

> `--dt-*` 在 `globals.css` 里以 RGB 三元组（`14 20 32`）声明，上表已拼成 `rgb()`。
> `--glass-*` 的 alpha（亮 `0.62`/`0.82`、暗 `0.55`/`0.82`）在脚本里按 token 声明读取，未硬编码。

## 3. 矩阵

`!` = <4.5（AA 文字不过）；`!!` = ≤3.0（连非文字阈值都不够）。

### 3.1 亮色

| 文字 \\ 底色 | accent | danger | ok | surface-base | surface-hover | surface-raised | surface-sunken | warn | dt-accent | dt-paper | dt-paper-raised | glass-bg | glass-bg-strong |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| `accent-fg` | 4.72 | 5.28 | **4.43 !** | **1.07 !!** | **1.21 !!** | **1 !!** | **1.15 !!** | **3.79 !** | **3.05 !** | **1.16 !!** | **1.05 !!** | **1.03 !!** | **1.01 !!** |
| `accent-soft` | **1.29 !!** | **1.15 !!** | **1.38 !!** | 5.67 | 5.04 | 6.09 | 5.28 | **1.61 !!** | **2 !!** | 5.26 | 5.79 | 5.93 | 6.03 |
| `danger` | **1.12 !!** | **1 !!** | **1.19 !!** | 4.92 | **4.37 !** | 5.28 | 4.58 | **1.39 !!** | **1.73 !!** | 4.56 | 5.02 | 5.14 | 5.23 |
| `fg` | **3.44 !** | **3.08 !** | **3.67 !** | 15.15 | 13.47 | 16.27 | 14.1 | **4.29 !** | 5.33 | 14.06 | 15.45 | 15.85 | 16.1 |
| `fg-muted` | **1.6 !!** | **1.43 !!** | **1.71 !!** | 7.06 | 6.27 | 7.58 | 6.57 | **2 !!** | **2.48 !!** | 6.55 | 7.2 | 7.38 | 7.5 |
| `fg-subtle` | **1.27 !!** | **1.13 !!** | **1.35 !!** | 5.58 | 4.96 | 5.99 | 5.19 | **1.58 !!** | **1.96 !!** | 5.18 | 5.69 | 5.84 | 5.93 |
| `ok` | **1.07 !!** | **1.19 !!** | **1 !!** | **4.13 !** | **3.67 !** | **4.43 !** | **3.84 !** | **1.17 !!** | **1.45 !!** | **3.83 !** | **4.21 !** | **4.32 !** | **4.38 !** |
| `dt-danger` | **1.39 !!** | **1.24 !!** | **1.48 !!** | 6.12 | 5.44 | 6.57 | 5.69 | **1.73 !!** | **2.15 !!** | 5.68 | 6.24 | 6.4 | 6.5 |
| `dt-ink` | **3.9 !** | **3.49 !** | **4.16 !** | 17.16 | 15.26 | 18.43 | 15.97 | 4.86 | 6.04 | 15.92 | 17.5 | 17.95 | 18.24 |
| `dt-ink-muted` | **1.59 !!** | **1.43 !!** | **1.7 !!** | 7.01 | 6.23 | 7.53 | 6.52 | **1.99 !!** | **2.47 !!** | 6.5 | 7.15 | 7.33 | 7.45 |
| `dt-interactive` | **1.8 !!** | **2.01 !!** | **1.69 !!** | **2.45 !!** | **2.17 !!** | **2.63 !!** | **2.28 !!** | **1.44 !!** | **1.16 !!** | **2.27 !!** | **2.49 !!** | **2.56 !!** | **2.6 !!** |

### 3.2 暗色

| 文字 \\ 底色 | accent | danger | ok | surface-base | surface-hover | surface-raised | surface-sunken | warn | dt-accent | dt-paper | dt-paper-raised | glass-bg | glass-bg-strong |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| `accent-fg` | **3.16 !** | **2.92 !!** | **2.07 !!** | 18.93 | 15.79 | 17.78 | 19.48 | **1.86 !!** | **2.12 !!** | 18.83 | 17.33 | 18.31 | 17.97 |
| `accent-soft` | **1.48 !!** | **1.37 !!** | **1.03 !!** | 8.86 | 7.39 | 8.31 | 9.11 | **1.15 !!** | **1.01 !!** | 8.81 | 8.11 | 8.57 | 8.4 |
| `danger` | **1.08 !!** | **1 !!** | **1.41 !!** | 6.48 | 5.4 | 6.08 | 6.66 | **1.57 !!** | **1.38 !!** | 6.44 | 5.93 | 6.26 | 6.15 |
| `fg` | **2.57 !!** | **2.37 !!** | **1.68 !!** | 15.36 | 12.81 | 14.42 | 15.8 | **1.51 !!** | **1.72 !!** | 15.27 | 14.06 | 14.86 | 14.57 |
| `fg-muted` | **1.23 !!** | **1.14 !!** | **1.24 !!** | 7.38 | 6.16 | 6.93 | 7.6 | **1.38 !!** | **1.21 !!** | 7.34 | 6.76 | 7.14 | 7.01 |
| `fg-subtle` | **1.2 !!** | **1.3 !!** | **1.84 !!** | 4.98 | **4.15 !** | 4.68 | 5.13 | **2.05 !!** | **1.79 !!** | 4.95 | 4.56 | 4.82 | 4.73 |
| `ok` | **1.53 !!** | **1.41 !!** | **1 !!** | 9.16 | 7.64 | 8.6 | 9.42 | **1.11 !!** | **1.03 !!** | 9.11 | 8.38 | 8.86 | 8.69 |
| `dt-danger` | **1.34 !!** | **1.24 !!** | **1.14 !!** | 8.03 | 6.7 | 7.54 | 8.27 | **1.27 !!** | **1.11 !!** | 7.99 | 7.35 | 7.77 | 7.62 |
| `dt-ink` | **2.5 !!** | **2.31 !!** | **1.64 !!** | 14.98 | 12.49 | 14.06 | 15.41 | **1.47 !!** | **1.68 !!** | 14.9 | 13.71 | 14.49 | 14.21 |
| `dt-ink-muted` | **1.21 !!** | **1.12 !!** | **1.27 !!** | 7.23 | 6.03 | 6.79 | 7.45 | **1.41 !!** | **1.23 !!** | 7.2 | 6.62 | 7 | 6.87 |
| `dt-interactive` | **1.61 !!** | **1.49 !!** | **1.05 !!** | 9.62 | 8.03 | 9.04 | 9.9 | **1.06 !!** | **1.08 !!** | 9.57 | 8.81 | 9.31 | 9.13 |

### 3.3 读矩阵的注意事项

- 语义底色列（`accent`/`danger`/`ok`/`warn`/`dt-accent`）普遍只有 1~2:1 ——
  这些底色**本来就是配白字/墨字用的**，不是配灰字用的。是否算缺陷取决于源码有没有真这样组合，
  见第 4 节交叉判定。
- 暗色 `fg-subtle` 只在 `surface-hover` 上 <4.5（4.15），而源码里没有任何 `text-fg-subtle`
  落在 `bg-surface-hover` 上 → 理论不可用，不是缺陷。
- 亮色 `fg-subtle` 全部 surface / dt 底色 ≥4.96；暗色除 `surface-hover` 外全部 ≥4.56。
  **结论：`--c-fg-subtle` 的 token 值本身是够的，不需要动。**

## 4. 矩阵 × 实际使用（交叉判定）

矩阵里 <4.5 的格子，若源码从未以 `text-X` 落 `bg-Y` 出现 → 「理论不可用」，不算缺陷；
出现过 → 再看**复合底色**（含 alpha 叠加与玻璃）算出的真实比值。

源码里真实存在、且复合后仍 <4.5 的组合：

| 主题 | 文字 token | 底色 token | 矩阵值（按不透明算） | 源码使用次数 | 复合实测 | 判定 |
|---|---|---|---:|---:|---:|---|
| light | `ok` | `surface-sunken` | 3.84 | 2 | 4.09 | 实际违规 |
| light | `ok` | `glass-bg` | 4.32 | 1 | 4.32 | 实际违规 |
| light | `dt-interactive` | `dt-paper-raised` | 2.49 | 1 | 2.49 | 实际违规 |

说明：

- `--c-accent-fg` / `--c-fg-muted` on `--c-accent` 这两行是 `ProductBar.tsx:54-55` 的
  法域选择器 —— className 是三元表达式，两个分支的类同时出现在字符串里，静态无法确定命中哪支，
  实际由内联 `style` 的 `background` 决定，已在脚本里标为「条件类名」而非违规。
- `--c-ok` on `surface-sunken`（4.09）与 `--c-ok` on `glass-bg`（4.32）来自
  `ByokSettings.tsx:125`（`ShieldCheck` 图标，非文字，3:1 通过）、`ByokSettings.tsx:141`
  （`✓`/`✗` + 名称文字，**文字，4.09 不过**）、`ScenarioEntry.tsx:124`（`Check` 图标，非文字，3:1 通过）。
- `--dt-color-interactive` on `--dt-color-paper-raised`（2.49）来自 `OpinionView.tsx:96` 的
  「官方法规源 ↗」链接文字，**文字，2.49 不过**。
- 后两处**超出本任务 70 处 `text-fg-subtle` 范围，本轮未改**，见第 8 节。

## 5. 70 处未渲染项落表

来源：`v0.1.1-收尾报告.md` A.4 清单中标记 ❌ 的条目（文字 70 + 非文字图标 1）。
每行的底色 token 由静态走查沿 JSX 祖先链推出，比值由该链的复合底色与对应 token 值算出。

| # | 文件:行 | 底色 token 链 | 复合底(亮) | 亮 | 复合底(暗) | 暗 | 判定 |
|---:|---|---|---|---:|---|---:|---|
| 1 | `src/app/page.tsx:524` | glass-bg | rgb(251 252 254) | 5.84 | rgb(14 20 38) | 4.82 | pass |
| 2 | `src/app/page.tsx:610` | glass-bg | rgb(251 252 254) | 5.84 | rgb(14 20 38) | 4.82 | pass |
| 3 | `src/app/page.tsx:622` | glass-bg | rgb(251 252 254) | 5.84 | rgb(14 20 38) | 4.82 | pass |
| 4 | `src/app/page.tsx:656` | glass-bg | rgb(251 252 254) | 5.84 | rgb(14 20 38) | 4.82 | pass |
| 5 | `src/app/page.tsx:688` | glass-bg | rgb(251 252 254) | 5.84 | rgb(14 20 38) | 4.82 | pass |
| 6 | `src/app/page.tsx:748` | glass-bg | rgb(251 252 254) | 5.84 | rgb(14 20 38) | 4.82 | pass |
| 7 | `src/components/ByokSettings.tsx:112` | glass-bg | rgb(251 252 254) | 5.84 | rgb(14 20 38) | 4.82 | pass |
| 8 | `src/components/ByokSettings.tsx:144` | glass-bg → surface-sunken@0.5 | rgb(243 246 251) | 5.53 | rgb(11 16 32) | 4.98 | pass |
| 9 | `src/components/CaseView.tsx:54` | glass-bg → surface-sunken@0.5 | rgb(243 246 251) | 5.53 | rgb(11 16 32) | 4.98 | pass |
| 10 | `src/components/CaseView.tsx:58` | glass-bg → surface-sunken@0.5 | rgb(243 246 251) | 5.53 | rgb(11 16 32) | 4.98 | pass |
| 11 | `src/components/CaseView.tsx:61` | glass-bg → surface-sunken@0.5 | rgb(243 246 251) | 5.53 | rgb(11 16 32) | 4.98 | pass |
| 12 | `src/components/CaseView.tsx:71` | glass-bg | rgb(251 252 254) | 5.84 | rgb(14 20 38) | 4.82 | pass |
| 13 | `src/components/CitationPanel.tsx:59` | glass-bg → surface-sunken@0.5 | rgb(243 246 251) | 5.53 | rgb(11 16 32) | 4.98 | pass |
| 14 | `src/components/CitationPanel.tsx:61` | glass-bg → surface-sunken@0.5 | rgb(243 246 251) | 5.53 | rgb(11 16 32) | 4.98 | pass |
| 15 | `src/components/CitationPanel.tsx:63` | glass-bg → surface-sunken@0.5 | rgb(243 246 251) | 5.53 | rgb(11 16 32) | 4.98 | pass |
| 16 | `src/components/CitationPanel.tsx:67` | glass-bg → surface-sunken@0.5 | rgb(243 246 251) | 5.53 | rgb(11 16 32) | 4.98 | pass |
| 17 | `src/components/ContractView.tsx:42` | glass-bg | rgb(251 252 254) | 5.84 | rgb(14 20 38) | 4.82 | pass |
| 18 | `src/components/ContractView.tsx:56` | glass-bg → surface-sunken@0.5 | rgb(243 246 251) | 5.53 | rgb(11 16 32) | 4.98 | pass |
| 19 | `src/components/ContractView.tsx:61` | glass-bg → surface-sunken@0.5 | rgb(243 246 251) | 5.53 | rgb(11 16 32) | 4.98 | pass |
| 20 | `src/components/ContractView.tsx:72` | glass-bg → surface-sunken@0.5 | rgb(243 246 251) | 5.53 | rgb(11 16 32) | 4.98 | pass |
| 21 | `src/components/ContractView.tsx:108` | glass-bg → surface-sunken@0.6 | rgb(241 244 250) | 5.44 | rgb(10 15 31) | 5.02 | pass |
| 22 | `src/components/ContractView.tsx:110` | glass-bg → surface-sunken@0.6 | rgb(241 244 250) | 5.44 | rgb(10 15 31) | 5.02 | pass |
| 23 | `src/components/ContractView.tsx:122` | glass-bg → surface-sunken@0.6 | rgb(241 244 250) | 5.44 | rgb(10 15 31) | 5.02 | pass |
| 24 | `src/components/FactBoardPanel.tsx:236` | glass-bg → surface-sunken@0.5 | rgb(243 246 251) | 5.53 | rgb(11 16 32) | 4.98 | pass |
| 25 | `src/components/FactBoardPanel.tsx:246` | glass-bg → surface-sunken@0.5 | rgb(243 246 251) | 5.53 | rgb(11 16 32) | 4.98 | pass |
| 26 | `src/components/FactBoardPanel.tsx:252` | glass-bg → surface-sunken@0.5 | rgb(243 246 251) | 5.53 | rgb(11 16 32) | 4.98 | pass |
| 27 | `src/components/FactBoardPanel.tsx:281` | glass-bg → surface-sunken@0.5 | rgb(243 246 251) | 5.53 | rgb(11 16 32) | 4.98 | pass |
| 28 | `src/components/FactBoardPanel.tsx:283` | glass-bg → surface-sunken@0.5 | rgb(243 246 251) | 5.53 | rgb(11 16 32) | 4.98 | pass |
| 29 | `src/components/FactBoardPanel.tsx:284` | glass-bg → surface-sunken@0.5 | rgb(243 246 251) | 5.53 | rgb(11 16 32) | 4.98 | pass |
| 30 | `src/components/FactBoardPanel.tsx:293` | glass-bg → surface-sunken@0.5 | rgb(243 246 251) | 5.53 | rgb(11 16 32) | 4.98 | pass |
| 31 | `src/components/FactBoardPanel.tsx:299` | glass-bg → surface-sunken@0.5 | rgb(243 246 251) | 5.53 | rgb(11 16 32) | 4.98 | pass |
| 32 | `src/components/FactBoardPanel.tsx:301` | glass-bg → surface-sunken@0.5 | rgb(243 246 251) | 5.53 | rgb(11 16 32) | 4.98 | pass |
| 33 | `src/components/FactBoardPanel.tsx:384` | glass-bg | rgb(251 252 254) | 5.84 | rgb(14 20 38) | 4.82 | pass |
| 34 | `src/components/FactBoardPanel.tsx:435` | glass-bg | rgb(251 252 254) | 5.84 | rgb(14 20 38) | 4.82 | pass |
| 35 | `src/components/FactBoardPanel.tsx:467` | glass-bg | rgb(251 252 254) | 5.84 | rgb(14 20 38) | 4.82 | pass |
| 36 | `src/components/FactBoardPanel.tsx:503` | glass-bg | rgb(251 252 254) | 5.84 | rgb(14 20 38) | 4.82 | pass |
| 37 | `src/components/FactBoardPanel.tsx:507` | glass-bg | rgb(251 252 254) | 5.84 | rgb(14 20 38) | 4.82 | pass |
| 38 | `src/components/FactPanel.tsx:48` | glass-bg → surface-sunken@0.5 | rgb(243 246 251) | 5.53 | rgb(11 16 32) | 4.98 | pass |
| 39 | `src/components/KgPanel.tsx:150` | glass-bg | rgb(251 252 254) | 5.84 | rgb(14 20 38) | 4.82 | pass |
| 40 | `src/components/KgPanel.tsx:169` | glass-bg → surface-sunken@0.5 | rgb(243 246 251) | 5.53 | rgb(11 16 32) | 4.98 | pass |
| 41 | `src/components/KgPanel.tsx:256` | glass-bg → surface-sunken@0.5 | rgb(243 246 251) | 5.53 | rgb(11 16 32) | 4.98 | pass |
| 42 | `src/components/KgPanel.tsx:272` | glass-bg | rgb(251 252 254) | 5.84 | rgb(14 20 38) | 4.82 | pass |
| 43 | `src/components/MockTrialView.tsx:246` | glass-bg | rgb(251 252 254) | 5.84 | rgb(14 20 38) | 4.82 | pass |
| 44 | `src/components/MockTrialView.tsx:441` | body base | rgb(244 247 252) | 5.58 | rgb(11 16 32) | 4.98 | pass |
| 45 | `src/components/MockTrialView.tsx:469` | glass-bg → surface-sunken | rgb(234 239 248) | 5.19 | rgb(8 12 26) | 5.13 | pass |
| 46 | `src/components/MockTrialView.tsx:533` | glass-bg → surface-sunken | rgb(234 239 248) | 5.19 | rgb(8 12 26) | 5.13 | pass |
| 47 | `src/components/MockTrialView.tsx:539` | glass-bg → surface-sunken | rgb(234 239 248) | 5.19 | rgb(8 12 26) | 5.13 | pass |
| 48 | `src/components/MockTrialView.tsx:573` | glass-bg | rgb(251 252 254) | 5.84 | rgb(14 20 38) | 4.82 | pass |
| 49 | `src/components/MockTrialView.tsx:683` | glass-bg → surface-sunken → surface-raised@0.4 | rgb(242 245 251) | 5.49 | rgb(12 16 33) | 4.97 | pass |
| 50 | `src/components/MockTrialView.tsx:687` | glass-bg → surface-sunken → surface-raised@0.4 | rgb(242 245 251) | 5.49 | rgb(12 16 33) | 4.97 | pass |
| 51 | `src/components/MockTrialView.tsx:743` | glass-bg → warn@0.1 | rgb(244 239 230) | 6.62 | rgb(37 36 43) | 6 | pass ← 已改 |
| 52 | `src/components/MockTrialView.tsx:744` | glass-bg → warn@0.1 | rgb(244 239 230) | 6.62 | rgb(37 36 43) | 6 | pass ← 已改 |
| 53 | `src/components/MockTrialView.tsx:750` | glass-bg → warn@0.1 | rgb(244 239 230) | 6.62 | rgb(37 36 43) | 6 | pass ← 已改 |
| 54 | `src/components/MockTrialView.tsx:792` | glass-bg-strong → surface-sunken | rgb(234 239 248) | 5.19 | rgb(8 12 26) | 5.13 | pass |
| 55 | `src/components/MockTrialView.tsx:795` | glass-bg-strong → surface-sunken | rgb(234 239 248) | 5.19 | rgb(8 12 26) | 5.13 | pass |
| 56 | `src/components/MockTrialView.tsx:806` | glass-bg-strong | rgb(253 254 254) | 5.93 | rgb(16 22 41) | 4.73 | pass |
| 57 | `src/components/MockTrialView.tsx:819` | glass-bg-strong | rgb(253 254 254) | 5.93 | rgb(16 22 41) | 4.73 | pass |
| 58 | `src/components/ProceedingRoutesPanel.tsx:62` | glass-bg → surface-raised@0.4 → surface-sunken@0.4 | rgb(245 247 252) | 5.59 | rgb(12 17 34) | 4.94 | pass |
| 59 | `src/components/ProceedingRoutesPanel.tsx:257` | glass-bg | rgb(251 252 254) | 5.84 | rgb(14 20 38) | 4.82 | pass |
| 60 | `src/components/ProceedingRoutesPanel.tsx:318` | glass-bg | rgb(251 252 254) | 5.84 | rgb(14 20 38) | 4.82 | pass |
| 61 | `src/components/ScenarioQuestionnaire.tsx:154` | glass-bg | rgb(251 252 254) | 5.84 | rgb(14 20 38) | 4.82 | pass |
| 62 | `src/components/ScenarioQuestionnaire.tsx:208` | glass-bg | rgb(251 252 254) | 5.84 | rgb(14 20 38) | 4.82 | pass |
| 63 | `src/components/ScenarioQuestionnaire.tsx:288` | glass-bg | rgb(251 252 254) | 5.84 | rgb(14 20 38) | 4.82 | pass |
| 64 | `src/components/ScenarioQuestionnaire.tsx:293` | glass-bg | rgb(251 252 254) | 5.84 | rgb(14 20 38) | 4.82 | pass |
| 65 | `src/components/TermHint.tsx:41` | surface-raised | rgb(255 255 255) | 5.99 | rgb(17 23 43) | 4.68 | pass |
| 66 | `src/components/ToolboxView.tsx:166` | glass-bg → surface-sunken@0.5 | rgb(243 246 251) | 5.53 | rgb(11 16 32) | 4.98 | pass |
| 67 | `src/components/ToolboxView.tsx:214` | glass-bg → surface-sunken@0.5 | rgb(243 246 251) | 5.53 | rgb(11 16 32) | 4.98 | pass |
| 68 | `src/components/ToolboxView.tsx:218` | glass-bg → surface-sunken@0.5 | rgb(243 246 251) | 5.53 | rgb(11 16 32) | 4.98 | pass |
| 69 | `src/components/ToolboxView.tsx:220` | glass-bg → surface-sunken@0.5 | rgb(243 246 251) | 5.53 | rgb(11 16 32) | 4.98 | pass |
| 70 | `src/components/ToolboxView.tsx:227` | glass-bg | rgb(251 252 254) | 5.84 | rgb(14 20 38) | 4.82 | pass |

汇总：**违规 0 / 合规 70 / 底色未知 0**。

非文字项单独判 WCAG 1.4.11（3:1）：

| 文件:行 | 底色 token 链 | 亮 | 暗 | 阈值 | 判定 |
|---|---|---:|---:|---:|---|
| `src/components/KgPanel.tsx:180` | glass-bg → surface-sunken@0.5 | 5.53 | 4.98 | 3:1 | pass |

## 6. 修复

### 6.1 判定：是「用错 token」，不是「token 值不够」

三处违规全部落在同一个卡片 `MockTrialView.tsx` 的 `LimitationCard`（时效联动）里：
`bg-warn/10` 的警示底（暗色复合 `rgb(37 36 43)`）上放 `text-fg-subtle` 的 meta 文字。

- 若是 token 值不够，应表现为「暗色 `fg-subtle` 在多个底色上普遍 <4.5」。
  实测不是：暗色 `fg-subtle` 在 surface-base / raised / sunken / dt-paper / dt-paper-raised /
  glass / glass-strong 上分别是 4.98 / 4.68 / 5.13 / 4.95 / 4.56 / 4.82 / 4.73，全部 ≥4.56。
- 真实原因是**用错 token**：`fg-subtle` 是「最弱一级」文字色，不该压在带色底的警示块上。
  同卡片的 `limitation.summary` 段落本来就用 `text-fg-muted`。

→ 按任务口径取「局部替换为 `text-fg-muted`」，**不动 token**（保留 `fg-subtle` 的层级价值）。

> **与上一轮实测数字的关系**：上一轮实测「暗色 `text-fg-subtle` 在 `rgb(26,29,43)` 上 4.4:1」，
> 本轮模型里没有元素复现出 `rgb(26,29,43)` 这条链（最接近的是 `warn/10` 叠玻璃后的 `rgb(37 36 43)` → 4.04）。
> 两者不是同一个元素、也不是同一口径，**本轮所有比值一律由 token 值现算，未沿用上一轮数字**；
> 两处指向同一结论：暗色 `fg-subtle` 压在带色底的警示块上不过 AA。

### 6.2 改前 / 改后

底色链不变（`--glass-bg → --c-warn@0.1`，暗色复合 `rgb(37 36 43)`），只换前景 token：

| 位置 | 改前 | 亮 | 改后 | 亮 | 暗（改前） | 暗（改后） |
|---|---|---:|---|---:|---:|---:|
| `MockTrialView.tsx:743` 起算 chip | `text-fg-subtle` | 5.23 | `text-fg-muted` | 6.62 | **4.04 ✗** | **6.00 ✓** |
| `MockTrialView.tsx:744` 届满 chip | `text-fg-subtle` | 5.23 | `text-fg-muted` | 6.62 | **4.04 ✗** | **6.00 ✓** |
| `MockTrialView.tsx:750` 计算项列表 | `text-fg-subtle` | 5.23 | `text-fg-muted` | 6.62 | **4.04 ✗** | **6.00 ✓** |

层级检查：暗色 `fg` 226,232,240 > `fg-muted` 148,163,184 > `fg-subtle` 118,132,152，
三级仍在，`fg-muted` 未与 `fg` 等价，层级没有消失。

### 6.3 改动文件

| 文件 | 改动 |
|---|---|
| `frontend/src/components/MockTrialView.tsx` | 3 行：`text-fg-subtle` → `text-fg-muted`（743/744/750） |
| `frontend/scripts/token-contrast.mjs` | 新增：token 枚举 + 亮/暗矩阵 + JSX 落点走查 + 交叉判定 |
| `docs/a11y-token-matrix.md` | 新增：本文件 |

`token-contrast.mjs` 的能力（可复现，不依赖驱动到某个状态）：

1. 从 `globals.css` 枚举 `--c-*` / `--dt-*` / `--glass-*`，支持 `R G B`、`R G B / A`、
   `rgb()`/`rgba()`、`#hex` 四种写法；
2. 用 tailwind.config 的 `theme.extend.colors` 建「工具类 → CSS 变量」映射，算亮/暗两张矩阵；
3. TS AST 静态走查 `src/` 下全部 tsx：继承祖先底色链，处理组件边界、JSX 变量间接引用、
   inline `style` 底色、`dark:` 覆盖、三元条件类名；
4. 输出落点表（文件:行 / 底色链 / 复合底 / 亮暗比值 / 判定）与交叉判定表。

## 7. 回归数字

| 项 | 命令 | 结果 |
|---|---|---|
| token 矩阵落点（改后） | `node scripts/token-contrast.mjs --only-fg-subtle` | 87 处，**违规 0** / 合规 87 / 条件类名 0 / 底色未知 0 |
| 动态审计·亮色 | `node scripts/contrast-audit.mjs http://127.0.0.1:3103 / /mock-trial --theme light` | **0** 违规（`/` 93 个文字元素，`/mock-trial` 24 个） |
| 动态审计·暗色 | `… --theme dark` | **0** 违规（同上元素数） |
| 单元测试 | `npx vitest run` | **105 passed / 2 skipped (107)**，11 个测试文件全过 |
| 生产构建 | `npx next build` | 通过；`/` 140 kB、`/mock-trial` 109 kB First Load JS |

## 8. 本次未做 / 已知遗留

- **未改 `site/`**（`site/` 只做文字色调整属上一轮范围，本轮未触碰）。
- **未重打 / 未移位 tag**：`v0.1.1` 仍指向 `782cd0e`。
- **未 amend** 任何既有提交；未改 commit 历史。
- **未改版式、未改文案**：本轮只动 3 个前景 token 类名。
- **未清理其他未跟踪文件**（仅清理本轮自己产生的 `.tc-*.json/md` 临时文件，已按精确路径删除）。
- **未跑 `contrast-audit --driven`**：该模式要点击触发意见书视图 / 事实面板，
  而意见书生成依赖 BYOK 的 LLM Key（只存在浏览器 localStorage），headless 干净 profile 里没有 key，
  点击后停在等待「事实认定」超时。因此这两条驱动路由本轮**未被动态覆盖**，
  其上的 `text-fg-subtle` 由第 5 节静态矩阵判定（合规）。这是本轮唯一没有动态实测背书的部分。
- **已发现但超出本任务范围、未改的两处真实违规**（实证见第 4 节，建议另开任务）：
  1. `ByokSettings.tsx:141`：`✓`/`✗` + 名称文字用 `text-ok`，暗色 9.16 ✓ / **亮色 4.09 ✗**（<4.5）。
     属 token 值不够（`--c-ok` 亮色 `22 137 84` 在 `surface-sunken` 上只有 3.84），
     与本轮「用错 token」不同类，需单独判。
  2. `OpinionView.tsx:96`：「官方法规源 ↗」链接 `text-dt-interactive`，**亮色 2.49 ✗**（<4.5）。
     `--dt-color-interactive` 亮色 `94 169 201` 在纸底上明显过浅，改它会影响整个 contract 纸主题，
     属设计契约级改动，不宜顺手改。
- 上一轮 91 处中「已渲染且合规」的 19 处未在本文件重复列出（它们仍是动态实测通过的）；
  本文件只覆盖原 ❌ 的 70 处 + 1 个非文字图标。
