<h1 align="center">EXCLUSLAWYER</h1>

<p align="center"><strong>开源的多法域法律推理工作台——每一个结论都绑定现行法条的原文。</strong></p>

<p align="center">
  <a href="README.md">English</a> · <a href="README.zh-CN.md">简体中文</a> · <a href="README.ja.md">日本語</a> · <a href="README.ko.md">한국어</a>
</p>

<p align="center">
  <a href="#概览">概览</a> ·
  <a href="#功能特性">功能特性</a> ·
  <a href="#核心原则">核心原则</a> ·
  <a href="#系统架构">系统架构</a> ·
  <a href="#法域与数据源">法域</a> ·
  <a href="#快速开始">快速开始</a> ·
  <a href="#仓库结构">仓库</a> ·
  <a href="#文档">文档</a> ·
  <a href="#状态与路线图">路线图</a> ·
  <a href="#已知限制">限制</a> ·
  <a href="#安全隐私与合规">安全</a> ·
  <a href="#参与贡献">贡献</a> ·
  <a href="#许可证">许可证</a>
</p>

<p align="center">
  <a href="#状态与路线图"><img src="https://img.shields.io/badge/release-v0.1.0%20%C2%B7%20pre--release-C8861A?style=flat-square" alt="release v0.1.0 pre-release"></a>
  <a href="#法域与数据源"><img src="https://img.shields.io/badge/statutes-7%2C147-C8861A?style=flat-square" alt="7147 official statutes"></a>
  <a href="#法域与数据源"><img src="https://img.shields.io/badge/jurisdictions-CN%20%C2%B7%20JP%20%C2%B7%20KR%20%C2%B7%20SG-5EA9C9?style=flat-square" alt="China Japan Korea Singapore"></a>
  <a href="docs/regression-report.md"><img src="https://img.shields.io/badge/pytest-224%20passed%20%C2%B7%204%20skipped-5EA9C9?style=flat-square" alt="backend 224 passed 4 skipped"></a>
  <a href="docs/regression-report.md"><img src="https://img.shields.io/badge/vitest-105%20passed%20%C2%B7%202%20skipped-5EA9C9?style=flat-square" alt="frontend 105 passed 2 skipped"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/code-AGPL--3.0-5EA9C9?style=flat-square" alt="code license AGPL-3.0"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/dataset%20annotations-CC%20BY--NC%204.0-5EA9C9?style=flat-square" alt="dataset annotations CC BY-NC 4.0"></a>
  <a href="#快速开始"><img src="https://img.shields.io/badge/BYOK-key%20stays%20in%20your%20browser-5EA9C9?style=flat-square" alt="BYOK key stays in your browser"></a>
</p>

<p align="center">
  <img src="docs/banner.svg" alt="EXCLUSLAWYER 横幅" width="100%">
</p>

---

> **免责声明。** EXCLUSLAWYER 是法律信息研究与推演工具。其输出仅为研究参考性质的法律推演，不具法律效力，不构成法律意见，不可用于真实诉讼。本项目不提供刑事辩护策略、诉讼代理等需要执业资质的服务。对于影响真实权利与利益的重大事项，请咨询对应法域的持证律师。

## 概览

EXCLUSLAWYER 是一套法律推理引擎，而不是一个聊天壳。它从官方公开源检索法条原文，把每一个结论绑定到它真正读过的条文，从对方律师视角反复拷问每一个立场，对已失效的条文降权，并把中国、日本、韩国、新加坡放进同一套 schema 里横向比较。

当检索没有产出能通过质量闸门的结果时，引擎回答**证据不足**，而不是编造一条法条。这种"拒绝"才是本项目最重要的行为。

本工作台面向两类场景：在私有设备上做研究与学习，以及在不能把案件材料交给第三方 API 的机构内部自建部署。模型密钥是可选的——检索与校验内核在完全没有 LLM 的情况下也能运行，答案会降级为"只给法条摘录"模式。

<div align="center">

| | |
| --- | --- |
| **入库法条** | 7,147 条，全部来自官方源 |
| **法域** | 中国 · 日本 · 韩国 · 新加坡 |
| **后端测试** | 224 passed · 4 skipped · 0 failed |
| **前端测试** | 105 passed · 2 skipped · 0 failed |
| **虚构引用率** | 100 条 Golden Set 上引用 ID 不在库的比例为 0 % |
| **部署方式** | Docker Compose，或源码运行 |
| **密钥** | 可选——BYOK 只留在浏览器 |

</div>

## 功能特性

以下条目均已在本仓库中实现，并有测试覆盖。

**带引用校验闸门的溯源检索。** 官方法条提供两条可互换的嵌入路径：完全离线、零依赖的哈希嵌入器，以及生产质量的 BGE-M3 与 bge-reranker-v2-m3。候选条文必须与查询达到 0.08 的字符 2-gram 重叠率，或语义相似度达到 0.35，才会被召回。时效状态参与排序加权（现行 1.0 · 已修订 0.85 · 时效不明 0.7 · 已废止 0.3）——废止条文被降权并标注，绝不静默删除。

**咨询状态机。** LangGraph 工作流依次执行事实结构化 → 检索 → 双视角对抗 → NLI 校验 → 意见组装；任何未通过校验的结论在发布前都会中断等待人工裁决。操作员可批准或驳回，检查点存储保证会话可恢复。

**模拟法庭。** 七阶段庭审模拟——案情受理 → 事实固定 → 起诉立案 → 证据审查 → 对抗辩论 → 辩论终结 → 模拟宣判——由 LangGraph 状态机驱动，以 SSE 流式推送，按会话持久化，可导出带完整引用链的 Markdown 或 PDF。

**案件事实板。** 案情被结构化为四分区面板——当事人关系、时间线、争议焦点、证据矩阵——面板数据由浏览器持有，服务端不存案情。证据可与事实节点、争议焦点双向绑定。事实只有经过一次显式状态流转、且必须给出确认依据，才能成为 `confirmed`；当事人陈述永远不会被自动确认。

**五段式法律意见书。** 意见书按固定五段输出——事实认定 → 法律适用 → 风险等级 → 行动建议 → 限制提示——每一段结论都挂着支撑它的引用，文档返回前还会校验引用完整性。

**带已核验时效的程序指引。** 针对给定事实集，引擎列出可用路径（协商 → 调解 → 劳动仲裁 → 商事仲裁 → 诉讼），标出尚未满足的前置条件，并把每条路径的时效挂到它实际依据的条文上。只有被引条文确实存在于官源库时，期限才标记为已核验；否则一律标为待核实，绝不编造。

**分步问卷。** 八种生活场景进入一份简短且带校验的问卷，问卷的结构化摘要会预填咨询框。问卷收集到的所有内容都记为"主张"，而不是已确认事实——只有显式状态流转能确认陈述，因此问卷摘要的已确认计数恒为 0。

**大白话解释层。** 开关（默认开启）把答案的大白话解读放在专业分析之上，内置 26 个法律术语，点击即释义并附一句日常类比。措辞完全由后端实际返回的引用组装而成——绝不引入未被检索到的法律依据。

**场景化入口。** 八种生活场景（租房押金、劳动关系、消费维权、交通、家庭、继承、合同、邻里纠纷）进入短问卷，问卷的结构化摘要会预填咨询框，且保持可编辑。

**跨法域对比与知识图谱。** 同一主题可以横跨四个法域拉取，`ANALOGOUS_TO` 边连接对应规则。图谱有 Neo4j 时走 Neo4j，没有时回退到 55 节点 / 64 边的快照，问答链路不中断。

**配套工具。** 合同文本扫描（PDF 与粘贴文本；PDF 解析需本机安装 pypdf，否则扫描降级为粘贴文本输入），运行在脱敏示例记录种子数据上的类案匹配（不是裁判文书库），法定经济补偿、二倍工资、人身损害赔偿三类计算器，以及一个把用户反馈回流到 Golden Set 的通道。

**界面细节。** 亮暗双主题、玻璃拟态与新拟态表面（由 CSS 自定义属性驱动）、骨架屏、键盘可达控件、`prefers-reduced-motion` 支持，图标全部内联 SVG——无 emoji、无图标字体、运行时无外部资源。

## 验收与基准

| 指标 | 结果 | 门槛 |
| --- | --- | --- |
| Golden Set 主集（100 条） | **100 / 100** 行为闸门全过 | 全通过 |
| 虚构引用率（引用 ID 不在官方法条库） | **0 %** | ≤ 3 % |
| 法条引用召回率 | **100 %** | ≥ 98 % |
| 词面重叠支撑校验未降级（启发式，非语义 NLI） | **100 %** | ≥ 90 % |
| 时效判定准确率 | **100 %** | ≥ 99 % |
| 庭审 Golden Set（10 例） | 行为闸门全过，四项指标在阈值内 | — |
| 后端测试（pytest） | **224 passed · 4 skipped · 0 failed** | 0 failed |
| 前端测试（vitest） | **105 passed · 2 skipped**，分布在 11 个测试文件 | 0 failed |
| 生产构建（`next build`） | **exit 0 · 0 警告**——`/` 30.3 kB，First Load 140 kB | — |
| Lighthouse，场景页（`/`） | perf **0.99** · a11y **1.00** · LCP **2.0 s** · CLS **0** · TBT 90 ms | LCP < 2.5 s，CLS < 0.1 |
| Lighthouse，模拟法庭（`/mock-trial`） | perf **1.00** · a11y **1.00** · LCP **1.9 s** · CLS **0** · TBT 50 ms | LCP < 2.5 s，CLS < 0.1 |
| 交互延迟（INP） | **N/A**——无头审计不产生交互样本，待复测 | < 200 ms，未验证 |

后端跳过的 4 例是 Neo4j 真库校验：需要运行中的 Docker 实例，而覆盖同一路径的快照后端每次测试都会跑。前端跳过的 2 例是 G6 画布渲染测试：jsdom 没有 2D 画布上下文（`node-canvas` 依赖从未声明），因此这两例被跳过而不是删除，真实渲染改由端到端测试覆盖。INP 标注为 N/A 而不是猜测值，因为无头 Lighthouse 运行不记录指针或键盘交互。

方法论、阈值与完整矩阵见 [docs/eval.md](docs/eval.md) · [docs/regression-report.md](docs/regression-report.md)。

## 核心原则

四条规则贯穿整条链路。它们不是风格偏好，而是写进代码并有测试覆盖的硬约束。

1. **结论必挂现行法条原文。** 没有法条原文支撑的结论一律不输出。检索没有产出能通过质量闸门的结果时，答案就是*证据不足*。
2. **双视角对抗。** 每个立场都要从对方律师的视角审视：主动寻找事实漏洞，而法律风险只有在定向检索确实命中支撑时才被提出。
3. **时效感知。** 每一条文都连同状态、生效日期与修订沿革一起入库。已被取代的条文降权保留以备查考，绝不悄悄删除。
4. **多法域可比。** 中国、日本、韩国共用一套大陆法系 schema；新加坡是普通法系，另设判例层。法域之间的差异是数据问题，不是架构问题。

另有四条约束落在数据层，而不是提示词里：

5. **事实只能经显式流转成为 `confirmed`。** 其余状态——待核实、待查、假设、主张——彼此独立，确认时必须说明依据。陈述永远不会被自动确认。
6. **问卷作答一律记为主张。** 问卷摘要的已确认计数恒为 0，场景走查永远不会自动升级为既定事实基础。
7. **无引用即降级。** 无法与检索到的条文对应的结论会被标为证据不足，而不是当作事实陈述。
8. **时效只有挂上真实条文才算已核验。** 条文要在官源库中查得到；查不到时期限标为待核实，对应路径一并降级。

## 系统架构

```mermaid
flowchart TB
  subgraph FE["前端 — Next.js 14"]
    UI["咨询 · 意见书 · 事实板<br/>问卷 · 程序指引 · 模拟法庭<br/>工具箱 · 知识图谱"]
    KEYS["BYOK 密钥<br/>仅存于浏览器 localStorage"]
  end
  subgraph GW["网关 — FastAPI"]
    GUARD["注入扫描 · untrusted_data 包裹<br/>assertNoSecretsToBackend · 密钥打码"]
  end
  subgraph CORE["推理内核"]
    LG["LangGraph 状态机<br/>咨询机 + 庭审机 · interrupt / resume<br/>SQLite 检查点"]
    RAG["RAG 内核<br/>哈希 / BGE-M3 嵌入 · 检索 · 重排<br/>2-gram 闸门 · 状态权重 · NLI 校验"]
    FACTS["事实管线<br/>结构化 · 事实板 · 状态流转 · 证据关联"]
    KGC["知识与计算<br/>Neo4j 图谱 · 跨法域对比<br/>计算器 · MD/PDF 导出"]
  end
  subgraph DATA["数据面"]
    VS["Milvus Lite / Milvus Standalone / NumPy 存储"]
    STAT["official_statutes.json — 7,147 条"]
    GOLD["Golden Set 100 + 庭审集 10"]
  end

  UI -->|"REST + SSE"| GW
  KEYS -.->|"浏览器直连服务商"| LLM["LLM 服务商"]
  GUARD --> LG
  GUARD --> RAG
  GUARD --> FACTS
  GUARD --> KGC
  LG --> RAG
  LG --> FACTS
  LG --> KGC
  RAG --> VS
  VS --> STAT
  GOLD --> RAG
  KGC --> STAT
```

### 技术栈

| 层次 | 技术 | 说明 |
| --- | --- | --- |
| 前端 | Next.js 14.2.5 · React 18.3.1 · TypeScript 5.5.3 · Tailwind CSS 3.4 | App Router，两条路由均为静态导出 |
| 图谱与图标 | AntV G6 5.1 · lucide-react 0.408 | 知识图谱画布；内联 SVG，不用 emoji |
| API | FastAPI ≥ 0.110 · Pydantic ≥ 2.6 · pydantic-settings ≥ 2.2 · uvicorn ≥ 0.29 | REST 加 SSE 流式 |
| 编排 | LangGraph ≥ 0.2 · langgraph-checkpoint-sqlite ≥ 2.0 | 两台状态机，支持中断与恢复 |
| 检索 | sentence-transformers（BGE-M3、bge-reranker-v2-m3）· pymilvus ≥ 3.0 · NumPy 兜底 | 两条嵌入路径——离线哈希或 BGE-M3；模型源不可达时重排自动退回向量相似度排序 |
| 文档 | pypdf ≥ 4.0 · reportlab ≥ 4.0 | 合同扫描、法条 PDF 清洗、庭审记录导出 |
| 基础设施 | Docker Compose · Redis 7 · Milvus 2.4.4（etcd + MinIO）· Neo4j 5.20 · Celery worker | 最小与完整两档 profile |
| 测试 | pytest 9.2.0 · vitest 2.1.9 · Lighthouse 12.8 · Playwright（Chromium） | 后端 228 例、前端 107 例，含可访问性与性能闸门 |
| 运行时 | Python ≥ 3.11（实测 3.13.14）· Node 20+（实测 22.22.2） | 前端工具链建议 Node 22 |

## 法域与数据源

**入库 7,147 条，全部取自官方公开门户。** 不使用也不支持任何商业数据库——Westlaw、LexisNexis、北大法宝、威科先行被明确排除在范围之外，数据管道里也没有对应的适配器。

| 法域 | 条数 | 官方来源 | 备注 |
| --- | --- | --- | --- |
| 中国 | 2,392 | [flk.npc.gov.cn](https://flk.npc.gov.cn) | 国家法律与行政法规；`sxx` 标志区分废止 / 旧版 / 现行 |
| 日本 | 2,610 | [laws.e-gov.go.jp](https://laws.e-gov.go.jp) | e-Gov 法令检索，含 134 条附则（`附則`） |
| 韩国 | 1,856 | [law.go.kr](https://law.go.kr) | 韩国法令信息中心；宪法以官方名称入库 |
| 新加坡 | 289 | [sso.agc.gov.sg](https://sso.agc.gov.sg) | 新加坡法令在线：宪法 107、雇佣法 71、货物买卖法 63、时效法 39、第三方权利法 9 |

中国、日本、韩国共用一套大陆法系 schema，因此像时效期限这样的概念可以在三者之间横向查询。新加坡是普通法系，另设判例层，锚定判例而不是法条。

每一条文都连同法域、语言、状态、生效日期与修订沿革一起保存。重跑入库是幂等的：写入以条文 id 为键覆盖。

## 快速开始

环境要求：Node 20+ 与 Python ≥ 3.11。前端工具链实测于 Node 22.22.2，后端实测于 Python 3.13.14。

```bash
git clone https://github.com/zyh798-cell/excluslawyer.git
cd excluslawyer
```

### Docker

```bash
# 最小栈 — API + Web + Redis（向量库为本地文件）
docker compose up --build

# 完整栈 — 追加 Milvus Standalone、Neo4j 与 Celery worker
docker compose --profile full up --build
```

- Web 界面 — <http://localhost:3000>
- 接口文档 — <http://localhost:8000/docs>

### 源码运行

```bash
cd backend
python -m venv .venv
source .venv/bin/activate          # Windows: .venv\Scripts\activate
pip install -r requirements.txt     # 核心运行时，不含 torch
pip install -r requirements-ml.txt  # 可选：BGE-M3 嵌入与重排
python scripts/ingest_cn.py         # 灌入向量库种子
uvicorn app.main:app --reload --port 8000

cd ../frontend
npm install
npm run dev
```

不装 `requirements-ml.txt` 引擎依然端到端可跑：嵌入退回哈希向量，语言模型进入"只给法条摘录"的演示模式。确实降级，但绝不编造法条引用。

HF 缓存 / 镜像 / 离线等环境变量为可选项，可按 `.env.example` 中的注释示例配置。

若要用官方门户刷新法条库，而不是使用随仓库附带的种子：

```bash
cd backend
python scripts/fetch_statutes.py --jur --ingest      # 空 --jur：不联网，只合并并重建索引
python scripts/build_kg.py                            # 重建知识图谱快照
```

### BYOK —— 自带密钥

模型接入是可选的，密钥不会到达服务端。

1. 打开 Web 界面，展开页头的 **BYOK 设置**。
2. 填入 OpenAI 兼容的接口地址、API Key 与模型名。
3. 密钥写入浏览器 `localStorage` 的 `excluslawyer.byok` 键，并留在那里。

浏览器直接调用你选的服务商。后端只暴露无状态的检索（`/api/retrieve`）与校验（`/api/verify`）；发往后端的每个载荷都断言不含密钥，服务端也拒绝持有密钥。没有密钥时，答案退回抽取式模式——只给法条摘录，不做自由文本生成。

如需服务端演示模式，把 `.env.example` 复制为 `.env`，并设置 `LLM_BASE_URL`、`LLM_API_KEY` 与 `LLM_MODEL`。BYOK 部署下保持为空。

## 仓库结构

```text
excluslawyer/
├── backend/
│   ├── app/
│   │   ├── api/             # REST 与 SSE 路由
│   │   ├── core/            # 模型客户端 · 提示词 · 安全守卫
│   │   ├── data_pipeline/   # 官方源抓取器与归一化
│   │   ├── eval/            # Golden Set 运行器
│   │   ├── graph/           # LangGraph 咨询机与庭审机
│   │   ├── kg/              # schema · 构建器 · Neo4j 后端 · 快照
│   │   ├── rag/             # 嵌入器 · 检索器 · 向量存储
│   │   ├── services/        # 咨询 · 意见书 · 事实 · 问卷 · 程序指引 · 庭审 · 对比 · 导出
│   │   └── main.py
│   ├── data/                # 法条 · Golden Set · 图谱快照（部分被 git 忽略）
│   ├── scripts/             # fetch_statutes · ingest_cn · build_kg · golden_regression
│   └── tests/               # 收集 228 例 — 224 passed · 4 skipped
├── frontend/
│   ├── src/app/             # 路由：/ 与 /mock-trial
│   ├── src/components/      # 界面组件
│   ├── src/config/          # 场景配置
│   ├── src/lib/             # 接口客户端 · 主题 · 白话引擎 · 术语表
│   └── src/test/            # vitest 套件 — 107 例（105 passed · 2 skipped）
├── assets/                  # 品牌矢量源（logo.svg）
├── tools/                  # 品牌素材构建器与 README 一致性校验器
├── docs/                    # 文档集与品牌素材
├── docker-compose.yml
├── .env.example
└── LICENSE
```

## 文档

| 文档 | 内容 |
| --- | --- |
| [docs/architecture.md](docs/architecture.md) | 双后端检索、BGE-M3 管线、知识图谱、官方源入库、SGA 1979 PDF 清洗 |
| [docs/scenario-entry.md](docs/scenario-entry.md) | 场景化入口层：八种生活场景、分步问卷、结构化摘要预填、无障碍工作 |
| [docs/plain-explain.md](docs/plain-explain.md) | 白话解释层：模式开关、生成规则、版式布局、26 词术语表 |
| [docs/mock-court.md](docs/mock-court.md) | 模拟法庭状态机、七阶段庭审、证据与限制机制、MD 与 PDF 导出 |
| [docs/mock-trial.md](docs/mock-trial.md) | 实现说明：检查点序列化、SSE 分帧、导出结构 |
| [docs/eval.md](docs/eval.md) | Golden Set 方法论、引用校验与局限、回归矩阵 |
| [docs/regression-report.md](docs/regression-report.md) | 本轮回归报告：测试数字、构建产物、Lighthouse 结果、人工核验矩阵 |
| [docs/known-issues.md](docs/known-issues.md) | 已知问题清单：现象、根因、影响范围、修复计划、逐项状态 |
| [docs/deployment.md](docs/deployment.md) | 部署注意事项：反向代理、客户端 IP 与可信代理、限流口径（仅单 worker）、多 worker 需 Redis |
| [docs/data-sources.md](docs/data-sources.md) | 各法域官方法条来源：门户地址、使用条款、库内条数、核查日期与未核实事项 |

品牌素材与文档放在一起：[docs/banner.svg](docs/banner.svg)（流光横幅）、[docs/logo.svg](docs/logo.svg)（120 × 120 动效标识）、[docs/favicon.svg](docs/favicon.svg)（16 / 24 / 32 px 单色剪影）与 [assets/logo.svg](assets/logo.svg)（静态矢量母版）。每个文件都是自包含 SVG，内联 CSS 动效，无外部依赖；在 `prefers-reduced-motion: reduce` 下动效关闭。

当前标识有两个文件。`assets/logo.svg` 是静态矢量母版，构建管线以它为准；`docs/logo.png` 是同一幅原稿经抠图合成产出的位图渲染。本文件的 Hero 区只放文字标题：黑猫正式稿仍在定稿中，因此暂不嵌图，待正式稿到位后再补上标识。

## 状态与路线图

**v0.1.0 是预发布版本。** 引擎、模拟法庭、白话解释层、事实管线与数据管道均已跑通并有测试覆盖。界面目前仅有简体中文。

### 进行中

- 多语言界面——文档已有四种语言，产品界面还没有
- 白话个性化生成——后端可能返回 `plain_answer` 字段，前端会优先采用它而不是确定性模板
- 证据助手、文书模板生成、跨境专题包
- 26 个中文术语之外的多语言术语表
- 黑猫正式标识——正式稿定稿后补入 Hero 区
- OCR——实现为可选插拔层（先 PaddleOCR，再 pytesseract）；未安装 OCR 后端时引擎如实降级为文本粘贴，不会假装读图
- 类案参考——目前只有脱敏的示例记录种子数据，不是裁判文书库

### 规划中

- 公开评测看板
- 脱敏演示案例库
- 浏览器扩展
- 移动端 PWA
- 更多法域

## 已知限制

- **一致性校验是词面的，不是语义的。** NLI 阶段用字符与词面重叠近似"结论是否与依据一致"。它的取舍是保守的——不匹配会降级而不是放行——但换一种正确说法也可能得分偏低。
- **交互延迟未测量。** Lighthouse 无头运行不产生交互轨迹，因此 INP 标注为 N/A 而不是猜测值。两条路由的 LCP 与 CLS 都在预算内。
- **图谱测试需要 Docker。** 跑不到 Neo4j 实例时跳过 4 例，改由快照后端覆盖。
- **两套庭审接口并存。** 旧的轮次制接口（`/api/trial/start`、`/api/trial/turn`）已无界面调用，标记待移除；受支持的是 `/api/trial/graph/*` 下的状态机。
- **OCR 是插拔层，不是已交付能力。** 没有 PaddleOCR 或 Tesseract 后端时，多模态通路会明确提示改为粘贴文本，而不是静默失败。
- **类案参考跑在种子数据上。** 其语料是一小批脱敏示例，只能演示匹配机制，不能代表真实判例。
- **新加坡门户对频率敏感。** 其 WAF 会间歇拒绝自动化请求；管道选择等冷却后增量补齐，而不是盲目重试。
- **跨法域种子条目需要核验。** 部分主题级对比行是概括性种子，已标注需要官方确认。
- **白话解释层是模板化的。** 它做翻译与解释，不调用语言模型，因此不会比它拿到的引用更具体。
- **界面语言仅有简体中文。** 文档是多语言的，产品还不是。

## 安全、隐私与合规

- **案件数据留在本地。** 文档与案件材料在运行引擎的机器上解析。除非你自己配置，否则不会有任何内容上传到第三方服务，也不会用于模型训练。
- **文档不会自行留存。** 解析出的文本只保留在当前会话，需要显式操作才会保存。
- **提示词注入仅被缓解，未被根除。** 检索到的文档与用户文本以 `untrusted_data` 包裹、经规则检测，命中即走拒答模板；**这不是硬隔离**，也无法保证识别所有注入。已知误杀与绕过见 [docs/known-issues.md](docs/known-issues.md)。
- **密钥永不到达服务端。** BYOK 密钥存放在浏览器 `localStorage`，浏览器直连服务商，发往后端的载荷断言不含密钥，错误输出也会打码。
- **只用官方公开源。** 法条文本来自公开法律门户；裁判文书入库前先做隐私清洗。没有连接任何商业数据库。
- **按设计拒绝。** 刑事辩护策略、诉讼代理等需要执业资质的产出一律拒绝，并引导至持证律师。
- **本仓库只交付代码。** 部署公开实例的运营者自行承担法律、隐私与安全责任；项目不提供担保，也不提供托管。

## 参与贡献

欢迎提 issue 与 pull request，尤其是能收紧一处引用、改进一个失败检索用例，或把覆盖扩展到另一个法域的改动。

- 提交前先跑后端套件：`cd backend && python -m pytest tests/ -q`
- 跑前端套件：`cd frontend && npm test`
- 保持四条核心原则不被削弱——削弱溯源、对抗审查、时效感知或法域可比性的改动不会合入。
- 新增法域支持必须使用官方公开源，并写明入库方法、质量闸门与测试。
- 沿用既有代码风格，用户可见文案不得含 emoji——图标一律内联 SVG。

## 许可证

- **代码** — [AGPL-3.0](LICENSE)。引擎源码以 GNU Affero 通用公共许可证 v3 授权。
- **数据集（注释层）** — 项目自有的清洗、结构化、注释与知识图谱构建以 [CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/) 发布。**法条原文不适用该许可**：仍受各官源条款约束（flk.npc.gov.cn、laws.e-gov.go.jp、law.go.kr、sso.agc.gov.sg），本项目不再许可法条原文。各法域条款与核查记录见 [docs/data-sources.md](docs/data-sources.md)。

**新加坡法令声明（SSO 使用条款第 13 条要求，以下为英文原文）**
The Singapore legislation is subject to copyright of the Singapore Government and is used/reproduced for the purposes of the relevant material/platform with the permission of the Attorney-General's Chambers of Singapore.
Users of the relevant material/platform may check Singapore Statutes Online for the latest version of the Singapore legislation.

> 中文摘要：新加坡法令的版权归新加坡政府所有，本仓库经新加坡总检察长办公室（AGC）许可、为本项目之目的使用或复现该等法令；本材料的使用者应前往 Singapore Statutes Online 核对新加坡法令的最新版本。

---

<p align="center"><em>智能 · 精准 · 开放设计</em></p>
