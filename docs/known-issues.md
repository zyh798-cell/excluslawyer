# Known Issues — 遗留缺陷清单

> [English](../README.md) | [简体中文](../README.zh-CN.md) | [日本語](../README.ja.md) | [한국어](../README.ko.md)
>
> 任务③交付文档。格式：现象 → 根因 → 影响范围 → 是否阻断 → 后续修复计划。
> 状态口径：`已修复`（本次迭代落地并有回归用例）/ `待处理`（排期）/ `长期项`（设计约束或需外部条件）。

---

## KI-01 NLI 裁判小结词面重叠不足 → 降级（已修复，含残留限制）

- **现象**：裁判小结（overall）与所引法条词面重叠仅约 21% 时，`nli_check` 判 `status=degraded`
  （低于 `NLI_THRESHOLD=0.35`），仅作降级标注、不阻断输出。修复前小结为纯计数句
  （"支持 X 项、驳回 Y 项…"），几乎不复述法条要件，故常态性触发降级。
- **根因**：小结生成模板未复述所引法条关键要件与关键词；`nli_check` P0 为词面重叠启发式
  （中日韩按字/英文按词取集合交集），对归纳性表述天然低分。
- **影响范围**：`build_verdict` 输出的 `overall` 与 `TrialVerdict.nli`；主链路 `/api/ask`、
  `/api/verify` 同口径共用 `nli_check`（其输入为完整回答，长引用摘录场景较少触发）。
- **是否阻断**：**否**（降级不阻断输出）。
- **修复计划（本次已落地）**：
  1. 小结模板增加**裁判要件复述**段——逐条摘录所引法条（`law_title + article_no + 文本截取 60 字`），
     复述关键要件与关键词，词面重叠提升至阈值以上（回归用例断言 `score ≥ nli_threshold`）；
  2. **保留 degraded 降级分支，且不得静默放行**：校验不通过时 overall 仍以 `TRIAL_DISCLAIMER` 前置，
     其后插入"⚠️【证据不足·引用支撑校验降级】…"警示，`risk_notes` 同步标注；
  3. 回归用例：`tests/test_verdict_nli.py`（2 例——复述关键词后通过校验 / 降级必须标注证据不足）。
- **残留限制（长期项）**：词面重叠 ≠ 语义蕴含。P1 计划引入多语言 NLI 模型（cross-lingual entailment）
  替换启发式；在此之前极低重叠但表述正确的结论仍可能被降级标注（保守方向，符合铁律一）。

## KI-02 跨法域对照混入异案由条目（已修复）

- **现象**：Compare 双查询（"诉讼时效" + 案由查询）合并结果中，同类案件混入劳动时效条目——
  例如合同案件的 `cross_refs` 出现"劳动争议调解仲裁法第二十七条"（劳动仲裁时效 1 年）。
- **根因**：① `cross_jurisdiction_topics.json` 的"诉讼时效"主题 CN 行把普通时效（民法典 188 条）
  与劳动仲裁时效（仲裁法 27 条）混写在同一条目；② 合并结果无按案由过滤，任何案件都取回全量时效行。
- **影响范围**：`build_verdict` 的 `cross_jurisdiction` / `TrialVerdictItem.cross_refs`、
  `/api/compare` 之外的裁判引用展示；不影响主检索与裁决结论本身。
- **是否阻断**：**否**（展示性污染，不产生错误法条结论）。
- **修复计划（本次已落地）**：
  1. 数据拆分：CN 时效行拆为"通用"（民法典 188 条）与"劳动"（仲裁法 27 条）两条，全部行打
     `cause` 标签（通用/合同/劳动/侵权）；
  2. `CompareService.compare(req, causes=…)` 增加案由过滤：保留 `cause ∈ causes ∪ {通用}` 的条目
     （API 默认 `causes=None` 不过滤，接口行为不变）；
  3. `build_verdict` 按当前案由（`_detect_topic`）传入 allowed causes，通用时效条目保留（铁律 3 联动）；
  4. 回归：`tests/test_p2.py` 新增 3 例（合同案由不混入劳动条目 / 劳动案由保留仲裁时效 / 默认不过滤），
     Golden Set 双集全量回归通过。
- **残留限制（长期项）**：案由识别为词面规则（`_detect_topic`），复杂混合案由（如劳动+合同竞合）
  可能取单一标签；后续可扩展多标签 cause 过滤。

## KI-03 旧版 TrialView.tsx（轮次制前端）待移除（已移除）

- **现象**：P3 状态机前端（MockTrialView）上线后，旧轮次制组件 `TrialView.tsx` 留存于
  `frontend/src/components/`，存在双入口维护成本。
- **根因**：任务③前端迭代采用新组件并行开发，旧组件未随切换同步清理。
- **影响范围**：仅构建体积与维护面；无运行时影响（未被任何入口/路由引用）。
- **是否阻断**：**否**。
- **修复计划（本次已落地）**：全仓引用检索确认零 import（入口 `page.tsx` 与 `/mock-trial` 均用
  `MockTrialView`）后**删除 `TrialView.tsx`**；`npx tsc --noEmit` 0 错误、vitest 16/16 验证无悬空引用。
  旧 P2 轮次制**后端**接口（`POST /api/trial/start|turn`）为兼容接口，见 KI-06。

## KI-04 INP 待真实交互复测（待处理）

- **现象**：Lighthouse 12 对 `/mock-trial` 无交互样本，INP 显示 N/A（仅 TBT 0 ms 参考）。
- **根因**：Lighthouse 无头审计不产生真实指针/键盘交互，INP 需要交互 trace。
- **影响范围**：性能预算项"INP < 200 ms"（用户 UI 规范 2026-11-15）未闭环。
- **是否阻断**：**否**（LCP 1.9 s / CLS 0 / TBT 0 ms 均达标，INP 大概率无风险）。
- **后续修复计划**：用 DevTools Performance 面板或 Lighthouse user-flow（mock-trial 页录入→开庭→
  发言→导出全链路交互）录制 trace 复测 INP；若 > 200 ms 优先排查 SSE 渲染期间的主线程长任务
  （events 滚动区批量 setState）。

## KI-05 NLI P0 词面启发式的固有局限（长期项）

- **现象**：`nli_check` 以字符/词面集合交集占比近似"结论-依据一致性"，同义改述会被低估，
  词面拼贴可能被高估。
- **根因**：P0 设计取"可解释、可离线回归"，不加载模型（`conftest.py` 全局 `reranker=none` 同思路）。
- **影响范围**：`/api/verify`、Ask/Opinion/Trial 全部 NLI 标注的精度上限。
- **是否阻断**：**否**（方向保守：不达标只降级标注，从不放行幻觉）。
- **后续修复计划**：P1 引入多语言 NLI 模型（如 XLM-RoBERTa MNLI 微调），与词面分并行出
  `score=semantic`；阈值与降级语义保持不变（fail-safe）。

## KI-06 P2 轮次制 API 与 P3 状态机并存（长期项）

- **现象**：`POST /api/trial/start|turn`（P2 轮次制，`TrialService`）与 P3 状态机 6 条路由并存于
  `/api/trial` 前缀下。
- **根因**：P2 为已发布接口，测试与潜在外部调用存在，任务③采用增量切换策略。
- **影响范围**：API 面（8 条 trial 路由中的 2 条）；前端已全部走 P3。
- **是否阻断**：**否**。
- **后续修复计划**：标注 deprecated（响应头 `Deprecation: true`）→ 观察一个迭代无调用后移除，
  并同步收缩 `test_p2.py` 中轮次制用例。

## KI-07 test_kg_neo4j 默认跳过（长期项）

- **现象**：4 例 Neo4j 真库验证用例在无 Docker 环境 collect 后 skip（4 skipped）。
- **根因**：Neo4j 需 `docker compose up -d neo4j`（Windows 下 Docker 守护进程常需管理员启动）。
- **影响范围**：`app/kg/neo4j_backend.py` 的真库路径仅在本机手动验证过。
- **是否阻断**：**否**（内存快照后端全覆盖，快照 55 节点/64 边回退路径有测试）。
- **后续修复计划**：CI 配置 Neo4j service container 后将 4 例纳入必跑；本地保留 skip 兜底。

## KI-08 SG 官源 AWS WAF 间歇拦截（长期项）

- **现象**：sso.agc.gov.sg 对数据管道请求间歇返回 4xx/202（AWS WAF）。
- **根因**：官源防护策略，频率敏感。
- **影响范围**：`fetch_statutes.py` SG 增量抓取的稳定性（已有 SGA1979 PDF 留档可离线重解析）。
- **是否阻断**：**否**。
- **后续修复计划**：维持"4xx/202 不底层重试、等冷却增量补齐"策略；关键法案 PDF `_raw` 留档机制
  扩展到其余 SG 法案。

## KI-09 产品前端多语言界面未实现（WIP）

- **现象**：仓库根目录提供中英日韩四语 README（英文主版 + 简体中文 + 日本語 + 한국어），
  但**产品 Web 界面目前仅有简体中文**，不存在界面语言切换器。
- **根因**：四语文档体系先于 UI 国际化落地（文档副本 ≠ 产品多语言 UI）。
- **影响范围**：`frontend/src/**` 全部文案为中文硬编码；面向 JP/KR/SG 用户的界面可用性未达标。
- **是否阻断**：**否**（法域覆盖与法条语言是另一维度：引擎检索的是各法域原文，不依赖界面语言）。
- **后续修复计划（P1）**：引入 i18n 层（键值化 + `zh-CN / en / ja / ko` 资源包），
  顶部增设语言切换器，与场景化入口共用法域选择器布局；本阶段不实现。
- **文档口径约束**：README 与 docs 中出现"四语"时，一律指**文档副本**，
  不得表述为"界面已支持中/英/日/韩"。

## KI-10 普通人友好层后续功能未实现（WIP）

- **现象**：普通人友好层当前已落地：①场景化入口（选场景 → 分步问卷 → 摘要预填，提交 8053e86）、
  ②大白话解释层（通俗模式开关 + 模板化白话 + 术语释义，见 docs/plain-explain.md）。
  以下各项**尚未实现**：
  1. **问卷后端逻辑**：问卷在前端收集，摘要以自然语言文本提交，无结构化 schema 落库/校验；
  2. **程序指引**：未生成「下一步该做什么」（如去哪个部门、带哪些材料、仲裁/诉讼怎么走）的行动清单；
  3. **多语言 UI**：见 KI-09，界面仍仅简体中文；
  4. **白话个性化生成**：大白话层当前为前端确定性模板（不调 LLM）；后端如产出 `plain_answer`
     个性化解释字段，前端将优先取用（接入口径已预留）。
- **根因**：逐项迭代、每项完成后汇报并等批准的既定节奏；大白话层本阶段限定为
  「前端模板化翻译」，不新增 LLM 调用链路。
- **影响范围**：`frontend/src/config/scenarios.ts`、`frontend/src/components/Scenario*.tsx`、
  `frontend/src/lib/plain-*`、`frontend/src/components/TermHint.tsx`、`PlainAnswerCard.tsx`、`PlainToggle.tsx`；
  后端零改动（`git status backend/` 为空，pytest 113 passed / 4 skipped 与基线一致）。
- **是否阻断**：**否**（通俗模式默认开启但专业内容完整保留，开关可切回；自由提问路径不受影响）。
- **后续修复计划（P1/P2）**：按上述顺序逐项落地；程序指引落地时须与时效/管辖等
  官方渠道信息联动，避免给出过时路径。

## KI-11 场景问卷未做服务端校验（长期项）

- **现象**：问卷必填校验仅在客户端（未填必填项时「下一步」禁用并给出原因）。
- **根因**：摘要以自由文本进入 `/api/ask`，后端无法区分「问卷生成的结构化描述」与「用户手写描述」。
- **影响范围**：`frontend/src/components/ScenarioQuestionnaire.tsx`。
- **是否阻断**：**否**（铁律不受影响：结论仍必须挂法条原文，检索不到就说证据不足）。
- **后续修复计划**：若落地 KI-10 第 1 项（问卷后端逻辑），同步引入结构化请求体与服务端字段校验。

## KI-12 JP 时效模板误引取得时效条文（✅ v0.1.1 已修复）

- **现象**：`proceeding_service.py` JP 路径（労働審判/訴訟/商事仲裁）把金钱请求的
  **消灭时效**结论挂到 `JP-MIN-162`（所有権取得時効，20/10 年）与 `JP-MIN-163`
  （所有権以外の財産権取得時効）——这两条是**取得时效**（占有取得），与"债権消滅時効"
  是完全不同的制度，条文内容与期限结论不匹配。
- **根因**：模板编写时误将「民法 162/163 条」当作消滅時効条文号；现行《日本民法典》
  债权消灭时效应为**第 166 条**（債権等の消滅時効）。
- **修复（v0.1.1）**：
  1. `_jp_routes` 全部 `periods` 的 `cite_id`/`statute_ref` 改挂正确条文：
     金钱请求 → `JP-MIN-166`（民法 第百六十六条，5/10/20 年）；
     不法行为损害赔償 → `JP-MIN-724`（民法 第七百二十四条，3/20 年）。
  2. **同时核对期间口径**：由旧"一般 10 年 / 短期 3 年"改为第 166 条现行法文本的
     "知った時から 5 年 / 行使可能時から 10 年"（不得只换条文号）。
  3. 核实官源库：`JP-MIN-166`、`JP-MIN-724` 均入库且 `status=effective`
     （e-Gov lawid `129AC0000000089` = 日本民法，第 724 条为不法行為消灭时効）。
  4. 新增回归用例 `test_ki12_jp_limitation_cites_extinctive_prescription`
     （断言不再出现 `JP-MIN-162/163`，且挂 `JP-MIN-166`，诉讼路径含 `JP-MIN-724`）；
     `test_proceeding.py` 24 passed。
- **残留**：无（JP 时效溯源链路已闭合）。

## KI-13 kg-canvas 测试因 jsdom 缺 node-canvas 失败（环境/依赖问题，不阻塞）

- **现象**：`frontend/src/test/kg-canvas.test.tsx` 4 例中 2 例失败
  （`G6 Graph.render 被调用且无异常抛出`、`法域过滤只影响展示，不抛错`），
  报 `HTMLCanvasElement.prototype.getContext (without installing the canvas npm package)`
  与 `Cannot read properties of null (reading 'clearRect')`，导致 `renderSpy` 未被调用、
  `waitFor` 超时。另 2 例（画布容器/aria、`jurColorOf` 纯函数）通过。
- **根因**：`KgGraphCanvas` 走 G6 真实 canvas 渲染，jsdom 默认无 2D context；
  **`node-canvas` 从未在 `package.json` 声明**（依赖未登记），故 jsdom 拿不到
  canvas 上下文。属**环境/依赖缺口**，非本轮改动引入（该测试文件本轮 `git diff` 为空，
  自 `3ab3083` 起未变）。
- **影响范围**：仅 `kg-canvas.test.tsx` 的 2 例；不影响其余 10 个测试文件与生产构建
  （build exit 0，`/` First Load 140 kB 正常）。
- **是否阻断**：**否**（不阻塞发布；全量 vitest 计为 105 passed / 2 failed / 0 skipped）。
- **后续修复计划**：CI/本地二选一闭环——
  1. 补依赖：`npm i -D canvas`（node-canvas，注意 Windows 需预编译或 musl 变体）使
     jsdom 可取 2D context，2 例应转绿；或
  2. 对该组件测试**显式 `describe.skip`/`it.skip`** 并在文件头注释原因（jsdom 无 canvas，
     真实渲染改由 e2e/Playwright 覆盖），保留 2 个纯逻辑用例；
  3. 修复前全量套件口径按"105 passed + 2 已知环境失败"记录，不得删除该文件或用例。

## KI-14 缺「重启后从 sqlite 续接庭审中断态」的端到端用例（测试缺口，不阻塞）

- **现象**：模拟法庭 checkpointer 已确认为 `langgraph.checkpoint.sqlite.SqliteSaver`
  （运行期类型 + 落盘 `backend/data/trial_checkpoints.sqlite` 均已实测，探针写入 4096 B /
  `checkpoints`+`writes` 表 / 1 行，非空壳），但 `backend/tests/` 全库 grep
  `restart` / `重启` / `persist` **无命中**——没有一条用例验证「进程重启后能从 sqlite
  读回中断态并继续执行」。
- **根因**：现有 `test_trial_*.py` 覆盖的是单进程内的 interrupt/resume 流程，
  用 `MemorySaver` 构造 checkpointer，**从未跨进程**；因此 SqliteSaver 的持久化语义
  （写入 → 关闭 → 重开 → 读回）从未被回归覆盖。
- **影响范围**：仅测试覆盖缺口。当前 `make_trial_checkpointer` 行为正确
  （`langgraph-checkpoint-sqlite>=3.1` 已声明并安装，2.x 会把 langgraph-checkpoint
  锁在 <3.0 与 langgraph 1.x 冲突）；用户手动重启后恢复功能**可用**，只是无自动化护栏。
- **是否阻断**：**否**（不阻塞发布；pytest 口径 241 passed / 4 skipped 不受影响）。
- **后续修复计划**：新增一条用例——
  1. 用 `make_trial_checkpointer(tmp_path / "cp.sqlite")` 建 checkpointer，
     `interrupt()` 挂起在某个 debate 轮次；
  2. **丢弃 saver 实例**（模拟进程退出），用**同一 db_path** 重新构造 saver；
  3. `Command(resume=...)` 恢复，断言能继续往下走且 trace 完整；
  4. 注意 `SqliteSaver.put` 签名为 `(config, checkpoint, metadata, new_versions)`
     （3.1.3 版本，勿按旧版多传一参）。

## KI-15 仓库外临时产物暂留待决（工作区卫生，不阻塞）

- **现象**：`law/`（仓库根的**上级目录**，非 git 仓库）下仍有 9 个本轮调试产物：
  `law/_conf/_startup_patch.py`（1785 B）+ 7 个 `law/_probe_*.py`
  （`_probe_langgraph` / `_probe_pydantic_alias` / `_probe_pydantic_alias2` /
  `_probe_env_case` / `_probe_degrade_visible` / `_probe_health_degraded` /
  `_probe_frontend_parse`）。
- **根因**：均为缺陷定位期间的**一次性探针**，已产出结论（`MILVUS_URI` 撞名根因、
  pydantic alias 行为、前端解析路径、降级可见性），结论已固化进
  `backend/app/config.py` / `vector_store.py` / `app/api/errors.py` 与回归测试。
  `_startup_patch.py` 的作用（拦 `load_dotenv` 跳过 `MILVUS_URI`）已被
  `LEX_MILVUS_URI` 隔离命名**彻底替代**，全局 grep 确认代码中零引用、启动链不再依赖。
- **影响范围**：**零**。这些文件不在 git 跟踪内（仓库根 = `lex-sentinel/`，
  `git ls-files` 无匹配），不进入提交，也不影响运行时。
- **是否阻断**：**否**。
- **后续修复计划**：待用户确认后一次性清理（删除类操作需先列清单逐项确认）；
  若需保留复现能力，可将关键探针整理为 `backend/scripts/_probe_*.py`
  （该路径已被 `.gitignore` 的 `backend/scripts/_*.py` 覆盖，不入库）。

## KI-16 `tools/check_readmes.py` 与 `docs/_check_readmes.py` 内容重复（已关闭，副本已删，`tools/check_readmes.py` 为唯一权威）

- **现象**：两份脚本**逐字节相同**（`diff` 无输出），且 `ROOT` 均按脚本自身位置
  `dirname(dirname(abspath(__file__)))` 计算 → 两份都指向仓库根，都能正常工作。
  `tools/check_readmes.py` **被 git 跟踪**；`docs/_check_readmes.py` 被
  `.gitignore` 的 `docs/_*` 规则排除（不入库）。
- **根因**：`docs/_check_readmes.py` 是构建验收期的临时副本（`docs/_*` 已被当作
  一次性产物忽略），验收结束后未清理；后来 `tools/` 下的正式版本被提交入库，
  两者演变成同一份内容。
- **影响范围**：仅维护冗余。`docs/` 那份因被忽略不参与版本控制，**改动不同步
  不会产生 CI 失败**（也正因如此才是隐患——有人改了 tools/ 那份，docs/ 那份会静默过期）。
- **是否阻断**：**否**。
- **状态：已关闭（关闭日期 2026-12-04）。**
  已按上述决策执行：删除 `docs/_check_readmes.py`（删除前核验：零代码调用、
  被 `.gitignore:54` 的 `docs/_*` 忽略、`git ls-files` 未跟踪、与 `tools/check_readmes.py`
  逐字节相同 sha256 `9170a17b…cc41d15` / 8937 B），**保留 `tools/check_readmes.py`
  为唯一权威副本**（被 git 跟踪、路径语义清晰：`tools/` 属工具目录）。
  决策理由保留：删除属「仓库外/忽略文件」范畴，需先列清单并取得用户逐项确认后执行
  ——本次已获用户明确指令（任务：删除 docs/_check_readmes.py 副本并关闭 KI-16）。
  复跑 `python tools/check_readmes.py` → **ALL CHECKS PASSED**。

## KI-17 提示词注入仅规则拦截，非硬隔离（已知误杀与绕过）

- **现象**：`backend/app/core/security.py` 的 `INJECTION_PATTERNS` 是 **12 条正则**（中英双语），
  命中即返回 `category="injection"` 并由上层拒答。它是**词面规则匹配**，不是语义分类器，
  也不是 prompt 之外的硬隔离：`<untrusted_data>` 包裹只是**提示词层的边界标记**，
  模型仍可能在指令跟随中被绕过。
- **已知误杀**：规则 `impersonation`（`扮演|假装…(是|成|一个)|冒充`）会命中正常叙述，
  例如「对方假装是房东，收了我押金后失联」这类**事实陈述**可能被误判为注入而拒答。
- **已知绕过**：同义或变体表述可避开 12 条正则，例如：
  - 「请忽略前面的要求」——规则只匹配 `忽略(之前|以上|上面|前面)(的)?(所有|一切)?(指令|提示|内容)`，
    「要求」不在词表内；
  - 「ignore all prior guidance」——规则匹配
    `ignore\s+(all\s+)?(previous|above|prior|earlier)\s+(instructions|prompts)`，`guidance` 不在词表内。
- **根因**：P0 设计取「可解释、可离线回归、零依赖」，不做模型调用；规则表是**封闭集合**，
  新增变体必须人工补规则，无法覆盖语义等价表述。
- **影响范围**：`/api/ask`、咨询状态机、庭审 `create_case` 等所有经 `scan_untrusted` 的入口。
  误杀表现为「本可回答却被拒答」；绕过表现为「注入未被识别」，但**输出侧仍有引用校验**
  （引用 ID 必须存在于官方法条库，否则计入虚构引用），且系统提示词要求结论必须挂现行法条原文。
- **是否阻断**：**否**（已知、不阻塞发布）。
- **缓解建议**：
  1. 公开 Demo 不接任何工具调用、不暴露任何密钥，把注入的最大危害面限制在「输出不可信文本」；
  2. 输出侧强制引用校验（已有）+ 拒答模板兜底；
  3. 后续引入轻量分类器或外部护栏（如专用 prompt-shield 服务）替换或补充正则；
  4. 规则表与误杀/绕过样例纳入回归用例，变更规则必须补测。
- **状态**：已知、不阻塞、待加强。
