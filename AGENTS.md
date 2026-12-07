# AGENTS.md

本文件是本仓库的协作约定，适用于所有在此目录工作的代理与贡献者。

## 提交信息

- 提交信息**一律中文**，遵循 Conventional Commits 前缀：
  `<type>: <中文祈使句摘要>`。
- `type` 取值：`feat` / `fix` / `docs` / `test` / `refactor` / `chore` / `ci`。
- 示例：`fix: 用户提问不再被抽取为待核实事实`。
- 正文与发行说明同样使用中文。
- **本仓库不存在"英文提交"规则**。历史中文提交不改写；不要以任何全局约定为由把提交信息改成英文。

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
- 该 58 处历史不合规项另排 v0.1.1 处理，不在本轮范围。

## 架构与数据边界

- Python 包路径 `backend/app`、Milvus collection `lex_statutes`、`.workbuddy/` 为不可改的路径类标识。
- 结论必须挂现行法条原文；检索不到即标注「证据不足」，不得编造。
- 演示站 `site/` 只回放真实响应快照，不请求后端、不实时推理。
- `ask_prompt` 是用户诉求字段，不是事实；不得进入 `narrative` 或 `fact_set`。
