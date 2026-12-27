# Data Sources — 四法域官方法条来源与许可核查

> [English](../README.md) | [简体中文](../README.zh-CN.md) | [日本語](../README.ja.md) | [한국어](../README.ko.md)

> **工程核查记录，不构成法律意见。** 本文只记录本次（2026-12-28）能直接在官方站点核到的条款与数字；
> 核不到的一律标注「未核实，需律师确认」，不做推断性补全。公开部署或商业使用前，请由执业律师复核。

---

## 1. 概览

| 法域 | 官源 | 采集入口 | 条款 / 许可页面 | 库内条数 |
| --- | --- | --- | --- | --- |
| 中国大陆（CN） | 国家法律法规数据库 `flk.npc.gov.cn` | `https://flk.npc.gov.cn/law-search` | 未核实（见 §2） | 2,392 |
| 日本（JP） | e-Gov 法令検索 `laws.e-gov.go.jp` | `https://laws.e-gov.go.jp/api/1/lawdata/{LawId}` | [e-Gov 法令検索 利用規約（PDL 1.0）](https://laws.e-gov.go.jp/terms) | 2,610 |
| 韩国（KR） | 국가법령정보센터 `law.go.kr` | `https://www.law.go.kr`（正文 POST `lsInfoR.do`） | [법적효력 및 저작권](https://www.law.go.kr/LSW/legalCopyright.do?subMenuId=79) | 1,856 |
| 新加坡（SG） | Singapore Statutes Online `sso.agc.gov.sg` | `https://sso.agc.gov.sg/Act/{ActCode}` | [SSO Terms of Use](https://sso.agc.gov.sg/Terms-of-Use) | 289 |
| **合计** | | | | **7,147** |

条数口径：`backend/data/official/official_statutes.json` 实测（2026-12-28），按 `jurisdiction` 字段分组统计。

本仓库对法条原文的再许可立场：**数据集（清洗、结构化、注释与知识图谱构建）以 CC BY-NC 4.0 发布；法条原文不适用该许可**，
仍受各官源条款约束，本项目不再许可法条原文。

---

## 2. 中国大陆（CN，2,392 条）

**官源**：国家法律法规数据库（全国人大常委会办公厅主办）— https://flk.npc.gov.cn/

**采集实现**：`backend/app/data_pipeline/cn_flk.py`，检索走 `/law-search/search/list`，正文走 `/download/pc?bbbs=…&format=docx`；
时效状态按站点字段 `sxx` 映射（1 废止 / 2 旧版 / 3 现行）。

**法律层面的可核事实**：《中华人民共和国著作权法》第五条第一款规定，本法不适用于「法律、法规，国家机关的决议、决定、命令和其他具有立法、行政、司法性质的文件，及其官方正式译文」。即此类文件本身不享有著作权。

**未核实项（需律师确认）**：

- `flk.npc.gov.cn` 页面上的版权 / 使用条款标注正文 —— 该页为动态渲染，本次抓取未取得版权声明文本，**未核实**。
- 数据库整体的抓取、批量汇编与再分发限制 —— 官源未提供可核到的开放许可条款，**未核实，需律师确认**。
- 在著作权法第五条之外，是否另有数据库特别权利或合同条款约束 —— **未核实，需律师确认**。

---

## 3. 日本（JP，2,610 条，含 134 附則）

**官源**：e-Gov 法令検索 — https://laws.e-gov.go.jp/

**采集实现**：`backend/app/data_pipeline/jp_egov.py`，走法令 API v1 的 `lawdata/{LawId}`，取「法令 XML」结构（含章 / 条 / 項 / 号层级与附則）。

**条款页面**：

- e-Gov 法令検索 利用規約 — https://laws.e-gov.go.jp/terms （e-Gov 法令検索 全域适用「公共データ利用規約（第1.0版）」= **PDL 1.0**）
- PDL 1.0 正文（デジタル庁）— https://www.digital.go.jp/en/resources/open_data/public_data_license_v1.0

**本次核到的条款内容（PDL 1.0）**：

- **商用**：PDL 1.0 第 1 条明文「**Commercial use of "This Content" is also permitted**」——商业使用明确允许。
- **出典义务**：使用内容时必须注明出处，示例格式为 `Source: Agency D website (URL of the relevant page) PDL1.0 (The License Original page URL)`。
- **改変表示**：对内容进行编辑后使用的，除注明出处外，必须明示该内容已被编辑；不得以可能被误认为由日本政府（或其省市・行政机构）制作的方式公开或使用。
- **第三方权利**：部分内容可能由第三方持有权利，使用者须自行确认；通过 API 链接外部数据库取得的内容，须遵守来源提供方的条件。
- **与 CC BY 4.0 的关系**：PDL 1.0 第 1.7(3) 条声明与 Creative Commons Attribution 4.0 国际兼容，可改用 CC BY 4.0。
- **不适用范围**：代表机构或特定业务的符号、标志、角色设计不适用；另有其他明确条款且理由具体合理者亦然。

**核验方式说明**：`https://laws.e-gov.go.jp/terms` 为客户端渲染页，本次直接抓取仅取得标题、未取到正文；PDL 1.0 的条文（商用、出典、改変表示）以デジタル庁官网公布的 PDL 1.0 正文为准核对。

**未核实项（需律师确认）**：

- 日本法令本文依著作权法第十三条第一项不属于「著作物」（通说）。此为法律解释结论，本次未做独立法律意见确认，标为**未核实，需律师确认**。

---

## 4. 韩国（KR，1,856 条）

**官源**：국가법령정보센터（国家法令信息中心，法制处运营）— https://www.law.go.kr

**采集实现**：`backend/app/data_pipeline/kr_law.py`，站点 `https://www.law.go.kr`，正文经 POST `lsInfoR.do` 取得。

**条款页面**：법적효력 및 저작권（法律效力与著作权）— https://www.law.go.kr/LSW/legalCopyright.do?subMenuId=79

**本次核到的条款内容（「저작권 및 공공데이터 이용정책」）**：

- **开放利用的法律依据**：该页明文，법령정보 중「**저작권법**」**제7조（보호받지 못하는 저작물，不受保护的著作物）**에 해당하는 정보 및 법제처가 저작재산권의 전부를 보유한 저작물 → 「**별도의 이용허락 없이 자유이용이 가능**」（无需许可、可自由利用）。
- **含营利利用**：该条未区分营利与非营利，故商业利用同样被允许。
- **服务提供可被限制的情形**（页面第 5 项）：利用显著侵害第三人权利；将法令信息用于犯罪等违法行为；其他为有效提供法令信息而必需的情形（更新延迟 / 输入错误 / 防范伪造变造等）。
- **禁止事项（可受刑事处罚）**：将法令信息伪造、变造后提供或作为依据资料提交。
- **法律效力**：该页另明文「국가법령정보센터에서 제공되는 법령정보는 **법적 효력이 없으므로 참고자료로 활용**하시기 바랍니다」——本站信息无法律效力，仅作参考；效力以政府公报（관보）为准。外文译本非官方译本，与韩文原本有歧义时以韩文为准。

**未核实项（需律师确认）**：

- 该页编号 1 之后直接跳到 5，**第 2–4 项正文本次未取到**，该段是否另含「출처 표시（注明出处）」等附随义务**未核实**。本项目按惯例在文档中标注来源，但不将其表述为已核到的条款强制义务。
- 著作权法第 7 条（不受保护著作物）的具体适用范围与解释，属法律解释结论，标为**未核实，需律师确认**。

**重要区分**：韩国立法研究所（KLRI）提供的**英文译本**另行主张著作权（其版权政策明确禁止未经授权的复制与传播）。本仓库只采集韩文原文，**未使用 KLRI 英译文本**，二者不得混用。

---

## 5. 新加坡（SG，289 条）

**官源**：Singapore Statutes Online（SSO，总检察长办公室立法司维护）— https://sso.agc.gov.sg/

**采集实现**：`backend/app/data_pipeline/sg_sso.py`，按 Act Code 取主页面与全文（优先 PDF 单请求，退回 HTML WholeDoc / Print 视图）；站点有 AWS WAF，管线以完整浏览器头 + 退避重试应对。

**条款页面**：SSO Terms of Use — https://sso.agc.gov.sg/Terms-of-Use （本次已直接抓取全文）

**条款第 13 条（Use/Reproduction of Singapore legislation）——本次核到的完整条件**：

AGC 许可 SSO 使用者为「任何印刷或电子材料或平台」（the relevant material/platform）之目的使用 / 复制新加坡法令，条件如下：

1. **许可范围不区分商业与非营利**：条款第 13 条未按用途区分，商业与非商业用途均在许可范围内。
2. **必须包含两句声明**（第 13(a) 条，原文）：
   - (i) that the Singapore legislation is subject to copyright of the Singapore Government and is used/reproduced for the purposes of the relevant material/platform with the permission of AGC;
   - (ii) that the users of the relevant material/platform may check SSO for the latest version of the Singapore legislation.
3. **生产者负责保证准确性**（第 13(b) 条）：材料与平台的「producers」须对其中使用 / 复制的新加坡法令之准确性负责。印刷或电子材料场景下 producers 指作者与出版者；电子平台场景下指平台的所有者与运营者。
4. **不得暗示背书**（第 13(c)(i) 条）：不得传达或制造 AGC 或 SSO 与本材料 / 平台、其生产者或其关联方 / 代理人存在关联、隶属或背书的任何暗示。
5. **不得干扰 SSO**（第 13(c)(ii) 条）：不得干扰或影响 SSO 性能、对 SSO 造成损害、违反或规避 SSO 的任何安全措施。
6. **自动抓取的时间与方式限制**（第 13(d) 条）：以自动方式从 SSO 抽取新加坡法令，须满足：
   - 仅在**新加坡时间 03:00–07:00** 之间进行；
   - 不得以滥用、侵入或欺骗的方式进行；
   - 不得干扰或影响 SSO 性能、造成损害、违反或规避安全措施。
7. **许可可被随时撤销**（第 14、15 条）：AGC 可随时、无理由、不事先通知地撤销或修改第 13 条许可；违反第 13(d) 条时可限制或拒绝访问。

**相关条款**：第 8 条明确 SSO 仅为新加坡法令的**非官方合并版本**，不应被视为权威文本；《1965 年解释法》第 48 条不适用于从 SSO 打印、下载或复制的内容。

**本项目对应动作**：四语 README 的许可段已按第 13(a) 条包含上述两句英文原文，并附本地语言摘要。

**已整改项**：

- **抓取时段闸门（2026-12-28 完成）**：`backend/app/data_pipeline/sg_sso.py` 已加入 SGT 03:00–07:00 时段闸门。`assert_sg_extraction_window()` 在 `fetch_act()` 开头与 `_get_with_retry()` 每次请求前校验，长任务跨 07:00 即停止继续请求；窗外直接抛 `RuntimeError`，**刻意不提供环境变量绕过**。覆盖用例见 `backend/tests/test_sg_window.py`（边界 02:59 / 03:00 / 06:59 / 07:00 + 窗外零请求 + 重试期跨窗拦截）。

**未核实 / 待确认项**：

- **历史采集是否在窗口内完成**：闸门是 2026-12-28 才加入的，**此前**的抓取是否在 SGT 03:00–07:00 内完成**未核实**（代码无时段记录，无法回溯）。
- 本项目作为公开仓库分发时，是否构成条款意义上的「producers of the relevant material/platform」，以及其准确性责任范围 —— **未核实，需律师确认**。

---

## 6. 未核实清单汇总

| # | 事项 | 法域 | 状态 |
| --- | --- | --- | --- |
| 1 | `flk.npc.gov.cn` 页面版权 / 使用条款正文 | CN | 未核实，需律师确认 |
| 2 | 数据库批量抓取、汇编与再分发的限制 | CN | 未核实，需律师确认 |
| 3 | 日本法令本文不属「著作物」的法律解释结论（著作权法第 13 条第 1 项） | JP | 未核实，需律师确认 |
| 4 | law.go.kr 政策页第 2–4 项正文（编号跳号未取到），是否含「출처 표시」等附随义务 | KR | 未核实，需律师确认 |
| 5 | 著作权法第 7 条（不受保护著作物）的具体适用范围与解释 | KR | 未核实，需律师确认 |
| 6 | 历史 SG 采集是否落在 SGT 03:00–07:00 窗口（闸门自 2026-12-28 起才有） | SG | 未核实 |
| 7 | 本仓库作为公开分发方的「producer」身份与责任范围 | SG | 未核实，需律师确认 |

已核到并移出清单的原条目（2026-12-28 补正）：

- 「JP 数据是否适用 PDL 1.0」→ 已核到：e-Gov 法令検索 利用規約适用 PDL 1.0，PDL 1.0 明文允许商用并要求出典。
- 「law.go.kr 저작권 정책 页面正文」→ 已核到：`legalCopyright.do?subMenuId=79`，依著作权法第 7 条开放自由利用（含营利）。

---

## 7. 核查方法与变更记录

- **核查日期**：2026-12-28（初版）；2026-12-28（补正 JP 条款页为 PDL 1.0、KR 条款页为 `legalCopyright.do`）。
- **方法**：直接抓取各官源条款页面正文；抓取失败的项一律记为「未核实」，不以二手资料或推理替代。JP 条款页为客户端渲染页、正文未直接取到，已改用デジタル庁官网公布的 PDL 1.0 正文核对并在 §3 说明。
- **条数口径**：以 `backend/data/official/official_statutes.json` 实测为准，不以文档推算值替代。
- **变更约束**：本文件与四语 README 的文档表、`tools/check_readmes.py` 的 `DOC_LINKS` 白名单三者须保持一致，改动任一处后需运行 `python tools/check_readmes.py` 验证。
- **更新触发条件**：任一官源条款变更、`official_statutes.json` 条数变动、或律师复核给出结论时，须同步更新本文件与 §6 清单。
