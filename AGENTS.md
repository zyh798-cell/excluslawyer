# AGENTS.md

本文件是本仓库的协作约定，适用于所有在此目录工作的代理与贡献者。

## 提交信息

- **新提交一律使用英文单行摘要**：`type(scope): short summary`，遵循 Conventional Commits。
- `type` 取值：`feat` / `fix` / `docs` / `test` / `refactor` / `chore` / `ci`。
- 示例：`fix(eval): correct golden metric aggregation`。
- 正文非必要不写，仅在动机与影响确实重要时补充（正文同样用英文）。
- **任务书给出字面 commit message 时逐字照抄，不得改写或翻译。**
- 历史中文提交不改写；不得 amend 或 force push 已推送历史。

## 颜色 token 契约

- 颜色 token 必须写成 **RGB 三元组 + `<alpha-value>`**，例如：
  `--c-accent: 47 107 237 <alpha-value>;`
- 不得写成 hex（`#xxxxxx`）：hex 无法承载 Tailwind 的 `/<opacity>` 透明度修饰符，
  会导致 `bg-*-/10`、`border-*/15` 等类失效或回退。

## 文字对比度（WCAG AA）

- **必读小字一律用 ink 文字色**（`text-dt-ink` / `text-fg`）。
- 彩色只用于**竖条、边框、圆点、底色**等语义载体，不作为 11–14px 文字的前景色。
- 已知实测：`text-dt-accent` 2.64:1、`text-dt-warn` 3.03:1，均低于 AA 4.5:1。
- 若确需彩色文字，须达到大字阈值（≥18.66px 粗体 或 ≥24px 常规，3:1），否则视为不合规。
- v0.1.1 已修复 `frontend/src` 全部 58 处历史不合规项：文字改 `text-dt-ink`/`text-fg`，状态色只保留竖条/边框/圆点/底色；逐处前后对比度见 `docs/a11y-accent-warn.md`。
- 复测用仓库自带脚本：`node frontend/scripts/contrast-audit.mjs <baseUrl> <page...> [--theme light|dark]`（前端构建后由 `next start` 提供页面）。
- 加 `--driven` 会真实点击「生成法律意见书」并等 `[data-testid="opinion-result"]`。
  该路径打后端 `/api/opinion`，**前端必须跑在 3000 端口**（后端 `cors_origins` 白名单只有 3000，
  其他端口预检 400 → 意见书不渲染 → 等待超时 → 脚本 `exit 1`）。脚本会在非 3000 端口时打印该警告。
  生成走后端模板路径，**不依赖 LLM Key**（`opinion_service.py` 先无条件跑 `_template_sections`，
  仅当 `LLMConfig.from_settings().available` 才用 LLM 覆盖；BYOK Key 只存浏览器，不进后端）。
  等待条件不能用「事实认定」等正文文案——`OpinionPanel.tsx:96` 的空态也含这些词，会在点击前误命中。

## 架构与数据边界

- Python 包路径 `backend/app`、Milvus collection `lex_statutes`、`.workbuddy/` 为不可改的路径类标识。
- 结论必须挂现行法条原文；检索不到即标注「证据不足」，不得编造。
- 演示站 `site/` 只回放真实响应快照，不请求后端、不实时推理。
- `ask_prompt` 是用户诉求字段，不是事实；不得进入 `narrative` 或 `fact_set`。
