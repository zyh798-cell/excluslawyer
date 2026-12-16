# 设计契约 · Design Tokens（EXCLUSLAWYER 前端）

> 产出物：设计 token 契约 + 落地配置。本文档定义**唯一合法样式来源**，
> 组件里不得再出现硬编码 hex / 越界圆角 / 越阶字号。
> 本轮**只新增 token 定义与文档，未改任何页面布局 / 组件代码 / 业务逻辑**。
>
> 落地位置：
> - CSS 变量：`frontend/src/app/globals.css` 的 `:root` 与 `html.dark` 下 `--dt-*` 命名空间；
> - Tailwind：`frontend/tailwind.config.js` 的 `theme.extend`（`dt-*` / `contract-*` / `c-*` 键，均为**新增**，不覆盖既有 `--c-*` 体系）。
>
> **命名约定**：契约 token 走 `--dt-*`（dt = design-token）独立命名空间，
> 与既有 `--c-*`（RGB 三元组、玻璃拟态双主题）**并行共存、互不覆盖**。
> 组件当前渲染仍走 `--c-*`；`--dt-*` 是后续页面重构的迁移目标。

---

## 一、颜色（唯一合法来源，组件不得再写死 hex）

> **值格式（2026-12-05 修正）**：颜色 token 一律存 **RGB 三元组（空格分隔，无 `#`）**，
> 供 Tailwind 的 `rgb(var(--dt-color-*) / <alpha-value>)` 承载 `/NN` 透明度修饰符。
> 括号里的 hex 仅为等价色值注释，不是 token 内容。详见本节末尾「选型教训」。

| Token | 契约值（亮色 · RGB 三元组） | 暗色派生 | 用途 | 禁用场景 |
|---|---|---|---|---|
| `--dt-color-paper` | `242 238 230`（`#F2EEE6`） | `20 17 12` | 页面底（暖纸） | 卡片面、正文、交互元素 |
| `--dt-color-paper-raised` | `251 249 243`（`#FBF9F3`，纸底之上略亮一档） | `30 26 18` | 卡片面 / 抬升层 | 页面底、正文 |
| `--dt-color-ink` | `14 20 32`（`#0E1420`） | `236 228 212` | 正文（墨色，**不用纯黑 #000**） | 背景、细线、交互色 |
| `--dt-color-ink-muted` | `74 85 104`（`#4A5568`） | `169 159 140` | 次要信息 / 降级文字 | 主标题、正文 |
| `--dt-color-accent` | `200 134 26`（`#C8861A`） | `224 169 58` | 陈述性强调 · 条文号 / 法域标记 / 关键指标 | 大段正文背景、警示/错误语境 |
| `--dt-color-interactive` | `50 110 160`（`#326EA0`） | `127 194 222` | 链接 / 主按钮 / 可点击态 | 非交互文字 |
| `--dt-color-rule` | `216 210 196`（`#D8D2C4`，比正文淡得多） | `44 40 32` | 1px 分隔细线 | 强调边框、文字 |
| `--dt-color-danger` | `163 58 43`（`#A33A2B`） | `232 147 127` | 阻断 / 错误 | 非错误语境 |
| `--dt-color-warn` | `217 119 6`（`#D97706`） | `240 165 69` | 风险提示 | 成功 / 信息 |
| `--dt-color-success` | `63 125 88`（`#3F7D58`） | `111 191 154` | 通过 / 确认 | 危险 / 警示 |

> **`--dt-color-interactive` 亮色值已于 v0.1.1 调色（2026-12-16）**：
> 原 `94 169 201`（`#5EA9C9`）在 `--dt-color-paper-raised`（`251 249 243`）上只有 **2.49**，
> 低于 AA 文字门槛 4.5，不过线；现值 `50 110 160`（`#326EA0`）同一底色 **5.15** ✓。
> 该 token 全库**仅一处文字使用**（`frontend/src/components/OpinionView.tsx:96`，「官方法规源 ↗」链接），
> 其余落点均为图标/边框等非文字，按 3:1 判定不受影响；暗色 `127 194 222` 未动（8.81 ✓）。
> 对比度按 token 三元组现算，公式与口径见 `docs/a11y-token-matrix.md`。

> **四态语义分离**（本批已落地，warn 不再与 accent 同源）：
> - **accent = 陈述性强调**（条文号 / 法域标记 / 关键指标），属中性强调、非警示；
> - **warn = 风险提示**（时效临近、材料待补、待核实等非阻断提醒）；
> - **danger = 阻断 / 错误**（注入拦截、校验失败、证据不足）；
> - **success = 通过 / 确认**（事实已确认并留痕、路径可走、生成成功）。
> 亮色下四档色相彼此明显区分（accent 暖金 / warn 橙 / danger 砖红 / success 墨绿）；
> 暗色派生均提亮一档，保证对暗底 `#14110C` 的对比度仍可读。

Tailwind 侧映射（`theme.extend.colors`，引用上述 CSS 变量）：
`dt-paper / dt-paper-raised / dt-ink / dt-ink-muted / dt-accent / dt-interactive / dt-rule / dt-danger / dt-warn / dt-success`。

### 选型教训：颜色 token 必须是 RGB 三元组 + `<alpha-value>`（2026-12-05）

**结论**：颜色 token 只能存 **RGB 三元组（空格分隔）**，Tailwind 侧必须用
`rgb(var(--dt-color-*) / <alpha-value>)` 形式，**hex 无法承载透明度修饰符**。

**踩坑实证**（改前实测，意见书页意见书链路）：
- `--dt-color-accent` 原为 hex `#c8861a`，Tailwind 映射为裸 `var(--dt-color-accent)`；
- 组件写 `bg-dt-accent/15`（FactPanel「假设」高亮块），computed 实测为
  **`rgba(0, 0, 0, 0)`** —— `/15` 被**静默吃掉，类根本没生成有效 CSS**，高亮底色完全消失；
- 同一页面走 `bg-warn/10` 的「风险：中」块（`--c-warn` 是三元组 `180 118 17`）实测
  **`rgba(180, 118, 17, 0.1)`**，alpha 正确。
- 两者对照证明：**hex 变量 + 裸 var 映射 = 透明度修饰符失效**；三元组 + `<alpha-value>` = 正常。

**规则（后续新增颜色 token 一律遵守）**：
1. CSS 变量存 `<r> <g> <b>` 空格分隔整数（不写 `#`、不写 `rgb()`）；
2. Tailwind 颜色键写 `rgb(var(--token) / <alpha-value>)`；
3. 需透明底时用 `/NN`（如 `bg-dt-accent/15`），不要写死 `rgba(...)`；
4. 改完须**实测 computed style**，不能只看 class 名——class 存在不等于 CSS 生效。

> 🔴 **血泪铁律：class 在，≠ CSS 生效。** 一个颜色 token 写错格式，Tailwind 会**一声不响地**
> 丢弃整条规则——DOM 上 class 名赫然在列，视觉上却什么都没有，构建也不会报错。
> 唯一能戳穿这种"静默失效"的办法，就是**打开 DevTools 读一眼 computed style**：
> 颜色 token 必须实测 computed style，眼见（`rgba(...)` 里的 alpha 值）才为实。

**与 `--c-*` 同构**：本批修正后，`--dt-color-*` 与既有 `--c-*`（同样 RGB 三元组 +
`rgb(var(--c-*) / <alpha-value>)`）**结构完全一致**，仅命名空间不同。后续可将
`--dt-*` 作为 `--c-*` 的语义化别名统一，或按契约值逐步替换，届时两套 token 可直接互操作，
无需再做格式转换。

**文字前景色使用约束（v0.1.1 对比度修复后新增）**：
- 上述 `--dt-color-accent / --dt-color-warn / --dt-color-success` 及 `--c-warn/ok/danger`
  在纸底 `#f2eee6` 上对 **11–16px 正文** 均不达 WCAG AA 4.5:1（实测 dt-accent 2.64、
  dt-warn 2.75、dt-success 4.23、c-danger 4.56、c-warn 3.28、c-ok 3.83）。
- 故**不得把这些颜色直接用作小字 `text-*` 前景**；必读小字用 `text-dt-ink`/`text-fg`，
  状态色只出现在竖条 / 边框 / 圆点 / 低透明底色。逐处前后对照见 `docs/a11y-accent-warn.md`。

## 二、字体族（三族分工，不得混用）

| Token | 值 | 用途 | 禁用场景 |
|---|---|---|---|
| `--dt-font-serif` | `"Source Han Serif SC","Noto Serif SC","Songti SC","SimSun",Georgia,serif` | **标题** | 正文、代码、密集数据表 |
| `--dt-font-sans` | `"Inter","PingFang SC","Microsoft YaHei",system-ui,-apple-system,"Segoe UI",sans-serif` | **正文与界面** | 条文原文引用、代码 |
| `--dt-font-mono` | `"JetBrains Mono","SF Mono","Cascadia Code",Consolas,ui-monospace,monospace` | **条文原文引用 / diff / 代码** | 正文、标题 |

Tailwind 侧映射：`fontFamily.dt-serif / dt-sans / dt-mono`（引用上述变量，不覆盖既有 `sans`）。

### 已知限制（字体栈 · 本批结论）

- **本批采用系统栈 fallback 方案**：不接 next/font、不装任何依赖、不引入字体文件，
  三族均为纯 CSS 变量声明 + 系统字体回退。
- **Windows 中文衬线回落 `SimSun`（宋体），字形偏糙**：`Source Han Serif SC` / `Noto Serif SC` 在
  Windows 上通常未预装，serif 栈实际落到 `SimSun`（大字号标题尚可，小字号发虚）；`Songti SC` 仅在 macOS 命中。
  macOS/iOS 命中 `Songti SC`，Linux 大概率回落 `Georgia`/`serif`。
- **自托管子集化字体（Noto Serif/Sans SC 按 GB 常用子集切分、next/font 或 @font-face 引入）
  作为后续独立决策，不在本批范围**——涉及新增字体文件与依赖（与「未装新依赖」红线冲突），
  需单开批次评估体积与加载策略后再做。
- 本批**不改任何组件渲染**：`--dt-font-*` 仅定义变量，组件字体仍走既有 Tailwind `sans` 栈，
  页面重构迁移时才切到 `font-dt-serif/dt-sans/dt-mono`。

## 三、字阶（六档，每档 size + line-height + weight + letter-spacing）

| Token | size | line-height | weight | letter-spacing | 用途 |
|---|---|---|---|---|---|
| `contract-display` | 36px (2.25rem) | 44px (2.75rem) | 700 | -0.02em | 页面主标题 / 封面 |
| `contract-h1` | 28px (1.75rem) | 36px (2.25rem) | 700 | -0.01em | 一级标题 |
| `contract-h2` | 20px (1.25rem) | 28px (1.75rem) | 600 | 0 | 二级标题 |
| `contract-body` | 16px (1rem) | 1.625 (26px) | 400 | 0 | 正文 |
| `contract-caption` | 12px (0.75rem) | 18px (1.125rem) | 500 | +0.02em | 辅助说明 / 标签 |
| `contract-mono-quote` | 14px (0.875rem) | 1.5 (21px) | 400 | 0 | 条文原文引用（配 mono 族） |

Tailwind 侧映射：`fontSize.contract-*`（每档带 `lineHeight/fontWeight/letterSpacing` 四元组）。
> 与现状对照：现有事实字阶是 `text-xs(12)/sm(14)/base(16)/lg(18)/xl(20)` + 非标 `text-[11px]`。
> 契约六档**重新归并**：11px/12px→caption、14px→mono-quote、16px→body、18-20px→h2、28/36px→h1/display。
> 迁移时把 `text-[11px]` 等任意值替换为契约档。

## 四、间距（8px 基准，仅 4/8/12/16/24/32/48/64）

| Token | px | Tailwind 等价 |
|---|---|---|
| `c-4` | 4px | 1 |
| `c-8` | 8px | 2 |
| `c-12` | 12px | 3 |
| `c-16` | 16px | 4 |
| `c-24` | 24px | 6 |
| `c-32` | 32px | 8 |
| `c-48` | 48px | 12 |
| `c-64` | 64px | 16 |

Tailwind 侧映射：`spacing.c-4 … c-64`（显式 px，避免与 Tailwind 默认 0.25rem 步长混淆）。
> 现状冲突面（见第五节）：半档步 6/10/14px（Tailwind 1.5/2.5/3.5）合计约 152 处、20px（Tailwind 5）约 43 处、
> 以及 `mt-[7px]` 任意值 1 处 —— 均不在 8px 基准白名单内，为后续迁移范围。

## 五、圆角（仅 4/8/16 三档，**明令禁止 24px 及以上**）

| Token | px | 用途 |
|---|---|---|
| `contract-xs` | 4px (0.25rem) | 小元素：chip / 输入角 / 标签 |
| `contract-md` | 8px (0.5rem) | 通用控件：按钮 / 卡片内块 |
| `contract-lg` | 16px (1rem) | 卡片 / 容器 |

Tailwind 侧映射：`borderRadius.contract-xs / md / lg`。
> 现状冲突面：`rounded-xl`(12px)×8、`rounded-md`(6px)×1、CSS `0.875rem`(14px)×2、`rounded-full`×8（圆形/胶囊，
> 属 `9999px` 极端值，不在 4/8/16 内）——为后续迁移范围；`rounded-lg`(8px)×45 与 `contract-md` 对齐、`0.5rem`(8px)×1 亦对齐。

## 六、边框（仅 1px hairline 一种）

| Token | 值 | 说明 |
|---|---|---|
| `--dt-border-hairline` | `1px` | 全契约统一 1px 细线，用 `--dt-color-rule` 描边 |

> 现状：现有组件边框本就多为 1px（`.card`/`.input`/`.btn-ghost` 等），与契约一致，无冲突。

## 七、阴影（仅一档极轻，禁止多层大阴影）

| Token | 值 | 说明 |
|---|---|---|
| `--dt-shadow-hairline` | `0 1px 2px rgba(14,20,32,0.06)` | 唯一允许的阴影 |

Tailwind 侧映射：`boxShadow.contract-hairline`（引用上述变量）。
> 现状冲突面（**不改动，仅记录**）：`globals.css` 的 `.card`/`.neu`/`.neu-btn` 用了**多层/多层新拟态大阴影**
> （`--glass-shadow` `0 8px 28px`、`.neu` `6px 6px 14px + -6px -6px 14px`、`.toast` `shadow-xl` 等）——
> 这些是既有玻璃/新拟态视觉语言，与「仅一档极轻」契约**冲突**，属页面重构时的替换项，本轮保留不动。

---

## 八、当前代码与契约的硬编码冲突清单（**只报不改**，后续页面重构的改动范围）

> 全仓 grep 结果（颜色/字号/圆角/间距/字体）。**本轮未改任何组件**，此清单是下一步迁移的 backlog。

### 8.1 颜色硬编码（真正越界的字面量）
| 位置 | 现状 | 冲突契约 | 迁移建议 |
|---|---|---|---|
| `components/KgGraphCanvas.tsx:8` | SSR 兜底 `return "#888"` | `--dt-color-ink-muted` | 改为读 `getComputedStyle` 的 `--c-graph-line`（已有）或 `#888`→token |
| `components/KgGraphCanvas.tsx:15` | 兜底 `return v \|\| "#888"` | 同上 | 同上 |
| `app/globals.css:45` | `--glass-shadow: … rgb(15 23 42 / .10)` | `--dt-shadow-hairline`（仅一档） | 玻璃阴影属既有视觉语言，重构时统一收敛到单档 |
| `app/globals.css:93` | `--glass-shadow: … rgb(0 0 0 / .45)`（暗色） | 同上 | 同上 |

> 说明：全仓其余颜色**全部**已走 `rgb(var(--c-*)/alpha)`（`--c-accent`×7、`--neu-*`×10、`--c-line`×5 …），
> 属规范做法、非冲突；`BrandMark / ProductBar / ScenarioQuestionnaire` 经核查均为 `var(--c-*)` 引用，非字面量。
> **真正需要迁移的颜色字面量仅 `KgGraphCanvas` 的 2 处 `#888`。**

### 8.2 字号越阶（非契约六档）
| 现状 | 次数 | 迁移建议 |
|---|---|---|
| `text-[11px]`（任意值） | 16 | → `text-contract-caption`（12px） |
| `text-xs` 与 caption 重合 | 198 | 逐处判定：标签类→caption，正文类→body |

### 8.3 圆角越界（非 4/8/16）
| 现状 | 次数 | 迁移建议 |
|---|---|---|
| `rounded-xl`(12px) | 8 | → `rounded-contract-md`(8px) 或 `contract-lg`(16px) |
| `rounded-md`(6px) | 1 | → `contract-xs`(4px) |
| `rounded-full`（9999px） | 8 | 保留（胶囊/圆点为极端圆角，非「大圆角矩形」违禁项）|
| CSS `0.875rem`(14px) | 2 | → `contract-lg`(16px) 或 `contract-md`(8px) |
| CSS `0.75rem`(12px) | 2 | → `contract-lg`(16px) |

### 8.4 间距越基准（非 4/8/12/16/24/32/48/64）
| 现状（Tailwind 值→px） | 次数 | 迁移建议 |
|---|---|---|
| `1.5`(6px) | 87 | → `c-4`(4px) 或 `c-8`(8px) |
| `2.5`(10px) | 25 | → `c-8`(8px) |
| `3.5`(14px) | 12 | → `c-12`(12px) 或 `c-16`(16px) |
| `5`(20px) | 43 | → `c-16`(16px) 或 `c-24`(24px) |
| `0.5`(2px) | 24 | → `c-4`(4px) |
| `6`(24px) | 4 | 对齐 `c-24`（已是基准值，保留） |
| `mt-[7px]`（任意值） | 1 | → `c-8`(8px) |

### 8.5 字体族缺位（三族零落地）
| 现状 | 迁移建议 |
|---|---|
| `layout.tsx` 未接 next/font；无 `@font-face`；全走系统 sans 栈 | 接契约三族（`dt-serif` 标题 / `dt-sans` 正文 / `dt-mono` 条文引用）；Web 字体自托管需确认是否引入依赖 |

### 8.6 阴影多档（与「仅一档极轻」冲突）
| 现状 | 迁移建议 |
|---|---|
| `.card`/`.neu`/`.neu-btn`/`.toast` 的多层 + 大阴影（`--glass-shadow`、新拟态双投影、`shadow-xl`） | 重构时收敛到 `--dt-shadow-hairline` 单档（保留玻璃拟态可选） |

> 冲突总量：颜色字面量 **2**、字号越阶 **16**、圆角越界 **14**、间距越基准 **约 192**、字体族缺位 **0（待引入）**、多档阴影 **6 类**。
> 全部**只登记不改动**，作为后续「页面重构」批次范围。

---

## 九、本轮落地校验口径

- `npm run build` 须通过（TS + ESLint 0 错误）；
- `vitest` 维持 `107 / 105 passed / 2 skipped / 排除 kg-canvas 后 103`；
- `git status --porcelain` 仅出现：新增 `docs/design-tokens.md`、改 `frontend/src/app/globals.css`、改 `frontend/tailwind.config.js`（+ 构建缓存 stale 目录已被 .gitignore 忽略，不出现）。
