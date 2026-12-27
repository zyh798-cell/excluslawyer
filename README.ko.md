<h1 align="center">EXCLUSLAWYER</h1>

<p align="center"><strong>오픈소스 다법역 법률 추론 워크벤치 — 모든 결론을 현행 법조문 원문에 연결합니다.</strong></p>

<p align="center">
  <a href="README.md">English</a> · <a href="README.zh-CN.md">简体中文</a> · <a href="README.ja.md">日本語</a> · <a href="README.ko.md">한국어</a>
</p>

<p align="center">
  <a href="#개요">개요</a> ·
  <a href="#기능">기능</a> ·
  <a href="#핵심-원칙">핵심 원칙</a> ·
  <a href="#아키텍처">아키텍처</a> ·
  <a href="#관할과-데이터-소스">관할</a> ·
  <a href="#빠른-시작">빠른 시작</a> ·
  <a href="#저장소-구조">저장소</a> ·
  <a href="#문서">문서</a> ·
  <a href="#상태-및-로드맵">로드맵</a> ·
  <a href="#알려진-제약">제약</a> ·
  <a href="#보안-개인정보-및-컴플라이언스">보안</a> ·
  <a href="#기여하기">기여</a> ·
  <a href="#라이선스">라이선스</a>
</p>

<p align="center">
  <a href="#상태-및-로드맵"><img src="https://img.shields.io/badge/release-v0.1.3%20%C2%B7%20pre--release-C8861A?style=flat-square" alt="release v0.1.3 pre-release"></a>
  <a href="#관할과-데이터-소스"><img src="https://img.shields.io/badge/statutes-7%2C147-C8861A?style=flat-square" alt="7147 official statutes"></a>
  <a href="#관할과-데이터-소스"><img src="https://img.shields.io/badge/jurisdictions-CN%20%C2%B7%20JP%20%C2%B7%20KR%20%C2%B7%20SG-5EA9C9?style=flat-square" alt="China Japan Korea Singapore"></a>
  <a href="docs/regression-report.md"><img src="https://img.shields.io/badge/pytest-265%20passed%20%C2%B7%204%20skipped-5EA9C9?style=flat-square" alt="backend 265 passed 4 skipped"></a>
  <a href="docs/regression-report.md"><img src="https://img.shields.io/badge/vitest-105%20passed%20%C2%B7%202%20skipped-5EA9C9?style=flat-square" alt="frontend 105 passed 2 skipped"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/code-AGPL--3.0-5EA9C9?style=flat-square" alt="code license AGPL-3.0"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/dataset%20annotations-CC%20BY--NC%204.0-5EA9C9?style=flat-square" alt="dataset annotations CC BY-NC 4.0"></a>
  <a href="#빠른-시작"><img src="https://img.shields.io/badge/BYOK-key%20stays%20in%20your%20browser-5EA9C9?style=flat-square" alt="BYOK key stays in your browser"></a>
</p>

<p align="center">
  <img src="docs/banner.svg" alt="EXCLUSLAWYER 배너" width="100%">
</p>

---

> **면책 조항.** EXCLUSLAWYER는 법률 정보 조사와 시뮬레이션을 위한 도구입니다. 그 출력은 연구·참고 목적의 법적 추론에 그칠 뿐 법적 효력이 없으며, 법률 자문이 아니고 실제 소송에 사용할 수 없습니다. 이 프로젝트는 형사 변호 전략, 소송 대리 등 전문 자격이 필요한 서비스를 제공하지 않습니다. 실제 권리와 이익에 영향을 미치는 중요한 사안은 해당 관할의 자격을 갖춘 변호사와 상담하십시오.

## 개요

EXCLUSLAWYER는 채팅 래퍼가 아니라 법률 추론 엔진입니다. 공식 공개 출처에서 법조문 본문을 검색하고, 모든 결론을 실제로 읽은 조문에 연결하며, 각 쟁점을 상대 변호 측 관점에서 반복 검증하고, 효력이 사라진 조문의 가중치를 낮추며, 중국·일본·한국·싱가포르를 하나의 schema로 나란히 비교합니다.

검색이 품질 게이트를 통과한 산출물을 내지 못하면 엔진은 조문을 만들어내는 대신 **근거 부족**으로 답합니다. 이 "거절"이 이 프로젝트에서 가장 중요한 동작입니다.

이 워크벤치는 두 가지 상황을 염두에 두고 설계되었습니다. 사설 기기에서 조사·학습하는 경우, 그리고 사건 자료를 제3자 API로 보낼 수 없는 조직 내부에서 직접 구축·운영하는 경우입니다. 모델 키는 선택 사항이며, 검색과 검증 코어는 LLM 없이도 동작하며 답은 "조문 발췌만" 모드로 낮아집니다.

<div align="center">

| | |
| --- | --- |
| **입고 조문** | 7,147건, 모두 공식 공개 출처 기준 |
| **관할** | 중국 · 일본 · 한국 · 싱가포르 |
| **백엔드 테스트** | 265 passed · 4 skipped · 0 failed |
| **프론트엔드 테스트** | 105 passed · 2 skipped · 0 failed |
| **허위 인용률** | 100건 Golden Set에서 인용 ID가 법령 라이브러리에 없을 비율 0 % |
| **배포** | Docker Compose 또는 소스 실행 |
| **키** | 선택 사항 — BYOK는 브라우저에만 존재 |

</div>

## 기능

아래 항목은 모두 이 저장소에 구현되어 있으며 테스트로 검증됩니다.

**인용 검증 게이트를 갖춘 근거 기반 검색.** 공적인 법조문 본문은 서로 교체 가능한 두 경로로 임베딩·재순위화됩니다. 의존성 없이 완전 오프라인으로 동작하는 해시 임베더와, 프로덕션 품질의 BGE-M3 및 bge-reranker-v2-m3입니다. 후보가 검색 결과에 포함되려면 질의와의 문자 2-gram 중복률이 0.08에 이르거나 의미 유사도가 0.35에 이르러야 합니다. 시효 상태는 순위에 가중치로 반영됩니다(현행 1.0 · 개정 0.85 · 시효 불명 0.7 · 폐지 0.3) — 폐지 조문은 가중치를 낮추고 표기할 뿐, 조용히 삭제하지 않습니다.

**상담 상태 기계.** LangGraph 워크플로가 사실 구조화 → 검색 → 쌍면 검증 → NLI 검증 → 의견서 작성 순으로 동작하며, 검증에 실패한 결론은 공개 전에 중단되어 사람의 판단을 기다립니다. 승인 또는 기각이 가능하고, 체크포인트 저장소 덕분에 세션이 재개됩니다.

**모의 법정.** 7단계 법정 시뮬레이션 — 사실 접수 → 사실 확정 → 소가 접수 → 증거 심리 → 대항 논쟁 → 최종 진술 → 모의 판결 — 을 LangGraph 상태 기계가 구동하고, SSE로 스트리밍하며, 세션별로 보존하며, 완전한 인용 경로를 담은 Markdown 또는 PDF로 내보냅니다.

**사건 사실 보드.** 사건은 당사자 관계·시간 경과·쟁점·증거 매트릭스의 4구분 보드로 구조화되며, 보드의 소유자는 서버가 아니라 브라우저입니다. 증거는 사실 노드와 쟁점에 양방향으로 연결됩니다. 사실이 `confirmed`가 되려면 확인 근거를 밝힌 명시적 상태 전이가 반드시 있어야 하며, 당사자의 진술이 자동으로 확정되는 일은 없습니다.

**5단 구성 법률 의견서.** 의견서는 사실 인정 → 적용 법 → 위험 등급 → 행동 제안 → 제한 고지의 5단으로 고정되어 출력되며, 각 결론에는 이를 뒷받침하는 인용이 달립니다. 문서를 반환하기 전에 인용의 완전성도 검증합니다.

**검증된 시효를 갖춘 절차 안내.** 주어진 사실 집합에 대해 엔진은 이용 가능한 경로(협상 → 중재 → 노동 중재 → 상사 중재 → 소송)를 제시하고, 아직 충족되지 않은 전제 조건을 표시하며, 각 경로의 시효를 실제로 근거로 삼는 조문에 연결합니다. 인용된 조문이 공식 코퍼스에 실제로 존재할 때에만 기간을 검증됨으로 표기하고, 그렇지 않으면 지어내지 않고 확인 필요로 처리합니다.

**단계별 설문.** 8가지 생활 상황이 짧고 검증이 걸린 설문으로 이어지고, 설문의 구조화된 요약이 상담 입력창을 미리 채웁니다. 설문이 수집한 모든 내용은 확정된 사실이 아니라 "주장"으로 기록되며, 명시적 상태 전이만 진술을 확정할 수 있으므로 설문 요약의 확정 건수는 언제나 0 입니다.

**평易于 말하는 설명 레이어.** 스위치(기본 켜짐)가 답변의 평이한 설명을 전문 분석보다 앞에 배치하며, 내장된 26개 법률 용어를 클릭하면 일상 비유가 붙은 설명이 열립니다. 문구는 백엔드가 실제로 반환한 인용만으로 구성되며, 검색되지 않은 법적 근거를 새로 끌어들이지 않습니다.

**시나리오 진입.** 8가지 생활 상황(임대 보증금, 근로, 소비자, 교통, 가족, 상속, 계약, 이웃 문제)에서 짧은 설문으로 이어지고, 설문의 구조화된 요약이 상담 입력창을 미리 채웁니다(수정 가능).

**관할 간 비교와 지식 그래프.** 같은 주제를 4개 관할에 걸쳐 조회할 수 있고, `ANALOGOUS_TO` 간선이 대응 규칙을 연결합니다. Neo4j가 있으면 Neo4j를, 없으면 55노드 / 64엣지 스냅샷으로 대체하므로 답변 경로가 끊기지 않습니다.

**보조 도구.** 계약 텍스트 스캐너(PDF와 붙여넣기 텍스트. PDF 파싱에는 로컬에 pypdf를 설치해야 하며, 없으면 텍스트 붙여넣기로 격하됩니다), 판결문 라이브러리가 아니라 비식별화한 샘플 기록 시드 위에서 동작하는 유사 사건 대조, 법정 경제보상·이중임금·인신손해배상 계산기, 그리고 사용자 피드백을 Golden Set으로 되돌리는 경로.

**UI 세부 사항.** 라이트/다크 테마, 글래스모피즘과 뉴모피즘 표면(CSS 커스텀 프로퍼티로 구동), 스켈레톤 로딩, 키보드로 접근 가능한 컨트롤, `prefers-reduced-motion` 지원. 아이콘은 모두 인라인 SVG이며 이모지·아이콘 폰트·런타임 외부 자원 없이 동작합니다.

## 검증 및 벤치마크

| 지표 | 결과 | 기준 |
| --- | --- | --- |
| Golden Set 메인 세트(100건) | 행동 게이트 **100 / 100** 통과 | 전부 통과 |
| 허위 인용률(인용 ID가 공식 법령 데이터베이스에 없음) | **0 %** | ≤ 3 % |
| 법조문 인용 회수율 | **100 %** | ≥ 98 % |
| 어면 중복 근거 검증(히어리스틱, 의미 NLI 아님) | **100 %** | ≥ 90 % |
| 시효 판정 정확도 | **100 %** | ≥ 99 % |
| 법정 Golden Set(10건) | 행동 게이트 전부 통과, 4개 지표 모두 기준 이내 | — |
| 백엔드 테스트(pytest) | **265 passed · 4 skipped · 0 failed** | 0 failed |
| 프론트엔드 테스트(vitest) | 11 파일에 걸쳐 **105 passed · 2 skipped** | 0 failed |
| 프로덕션 빌드(`next build`) | **exit 0 · 0 경고** — `/` 30.3 kB, First Load 140 kB | — |
| Lighthouse, 시나리오 페이지(`/`) | perf **0.99** · a11y **1.00** · LCP **2.0 s** · CLS **0** · TBT 90 ms | LCP < 2.5 s, CLS < 0.1 |
| Lighthouse, 모의 법정(`/mock-trial`) | perf **1.00** · a11y **1.00** · LCP **1.9 s** · CLS **0** · TBT 50 ms | LCP < 2.5 s, CLS < 0.1 |
| 조작 지연 시간(INP) | **N/A** — 헤드리스 감사에는 조작 샘플이 없어 재측정 예정 | < 200 ms, 미검증 |

건너뛴 백엔드 4건은 Neo4j 실제 데이터베이스 검증입니다. 실행 중인 Docker 인스턴스가 필요하며, 같은 경로를 다루는 스냅샷 백엔드는 매 테스트 실행마다 검증됩니다. 건너뛴 프론트엔드 2건은 G6 캔버스 렌더링 테스트입니다. jsdom에는 2D 캔버스 컨텍스트가 없고(`node-canvas` 의존성이 한 번도 선언되지 않았습니다), 이 2건은 삭제하지 않고 건너뛰도록 했으며 실제 렌더링은 종단간 검증으로 대신합니다. INP는 추정치가 아니라 N/A로 표기합니다. 헤드리스 Lighthouse 실행은 포인터나 키보드 조작을 기록하지 않기 때문입니다.

방법론, 기준, 전체 매트릭스는 [docs/eval.md](docs/eval.md) · [docs/regression-report.md](docs/regression-report.md)를 참고하십시오.

## 핵심 원칙

네 가지 규칙은 파이프라인 전체에 걸쳐 적용됩니다. 취향이 아니라 코드에 구현되고 테스트로 보장되는 확고한 제약입니다.

1. **결론은 반드시 현행 법조문 원문에 묶입니다.** 법조문 원문으로 뒷받침되지 않은 결론은 출력하지 않습니다. 검색이 품질 게이트를 통과한 산출물을 내지 못하면 답은 *근거 부족*입니다.
2. **쌍면 대립.** 모든 쟁점은 상대 변호 측 관점에서 검토됩니다. 사실의 빈틈은 적극적으로 찾아내고, 법적 위험은 표적 검색이 실제로 뒷받침을 반환한 경우에만 제기합니다.
3. **시효 인식.** 모든 조문은 상태, 발효일, 개정 이력과 함께 저장됩니다. 대체된 조문은 가중치를 낮춰 기록으로 남기고, 몰래 삭제하지 않습니다.
4. **관할 간 비교 가능성.** 중국·일본·한국은 대륙법계 공통 스키마를 공유하고, 싱가포르는 영미법계로 별도의 판례 계층을 갖습니다. 관할 간 차이는 아키텍처가 아니라 데이터의 문제입니다.

추가로 네 가지 제약은 프롬프트가 아니라 데이터 계층에서 강제됩니다.

5. **사실은 명시적 전이를 통해서만 `confirmed`가 됩니다.** 나머지 상태 — 보류, 확인 필요, 가정, 주장 — 는 서로 구분되며, 확정을 하려면 근거를 밝혀야 합니다. 진술이 자동으로 확정되는 일은 없습니다.
6. **설문 응답은 언제나 주장입니다.** 설문 요약의 확정 건수는 언제나 0 이므로, 시나리오를 한 번만 진행해도 확립된 사실 기반으로 승격되지 않습니다.
7. **인용이 없으면 출력물이 격하됩니다.** 검색된 조문에 연결할 수 없는 결론은 사실로 진술하지 않고 근거 부족으로 표시합니다.
8. **시효는 조문이 실재할 때에만 검증됨으로 봅니다.** 조문을 공식 코퍼스에서 조회하고, 조회에 실패하면 기간은 확인 필요로 표기하며 해당 경로도 함께 격하합니다.

## 아키텍처

```mermaid
flowchart TB
  subgraph FE["프론트엔드 — Next.js 14"]
    UI["상담 · 의견서 · 사실 보드<br/>설문 · 절차 안내 · 모의 법정<br/>도구함 · 지식 그래프"]
    KEYS["BYOK 키<br/>브라우저 localStorage 전용"]
  end
  subgraph GW["게이트웨이 — FastAPI"]
    GUARD["주입 스캔 · untrusted_data 래핑<br/>assertNoSecretsToBackend · 키 마스킹"]
  end
  subgraph CORE["추론 코어"]
    LG["LangGraph 상태 기계<br/>상담 + 법정 · interrupt / resume<br/>SQLite 체크포인트"]
    RAG["RAG 코어<br/>해시 / BGE-M3 임베드 · 검색 · 재순위화<br/>2-gram 게이트 · 상태 가중치 · NLI 검증"]
    FACTS["사실 파이프라인<br/>구조화 · 사실 보드 · 상태 전이 · 증거 연결"]
    KGC["지식과 계산<br/>Neo4j 그래프 · 관할 간 비교<br/>계산기 · MD/PDF 내보내기"]
  end
  subgraph DATA["데이터 평면"]
    VS["Milvus Lite / Milvus Standalone / NumPy 저장소"]
    STAT["official_statutes.json — 7,147건"]
    GOLD["Golden Set 100 + 법정 세트 10"]
  end

  UI -->|"REST + SSE"| GW
  KEYS -.->|"브라우저가 제공업체에 직접 연결"| LLM["LLM 제공업체"]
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

### 기술 스택

| 계층 | 기술 | 비고 |
| --- | --- | --- |
| 프론트엔드 | Next.js 14.2.5 · React 18.3.1 · TypeScript 5.5.3 · Tailwind CSS 3.4 | App Router, 두 라우트 모두 정적 출력 |
| 그래프와 아이콘 | AntV G6 5.1 · lucide-react 0.408 | 지식 그래프 캔버스, 인라인 SVG, 이모지 미사용 |
| API | FastAPI ≥ 0.110 · Pydantic ≥ 2.6 · pydantic-settings ≥ 2.2 · uvicorn ≥ 0.29 | REST와 SSE 스트리밍 |
| 오케스트레이션 | LangGraph ≥ 0.2 · langgraph-checkpoint-sqlite ≥ 2.0 | 두 개의 상태 기계, interrupt / resume 지원 |
| 검색 | sentence-transformers(BGE-M3, bge-reranker-v2-m3) · pymilvus ≥ 3.0 · NumPy 폴백 | 두 개의 임베드 경로 — 오프라인 해시 또는 BGE-M3. 모델 호스트 접근 불가 시 재순위화를 벡터 유사도로 자동 격하 |
| 문서 | pypdf ≥ 4.0 · reportlab ≥ 4.0 | 계약 스캔, 법조문 PDF 정제, 법정 기록 내보내기 |
| 인프라 | Docker Compose · Redis 7 · Milvus 2.4.4(etcd + MinIO) · Neo4j 5.20 · Celery worker | minimal / full 두 프로파일 |
| 테스트 | pytest 9.2.0 · vitest 2.1.9 · Lighthouse 12.8 · Playwright(Chromium) | 백엔드 269케이스, 프론트엔드 107케이스, 접근성과 성능 게이트 |
| 런타임 | Python ≥ 3.11(실측 3.13.14) · Node 20 이상(실측 22.22.2) | 프론트엔드 툴체인에는 Node 22 권장 |

## 관할과 데이터 소스

**7,147건 모두 공식 공개 포털에서 수집했습니다.** 상용 데이터베이스는 사용하지도 지원하지도 않으며 — Westlaw, LexisNexis, 北大法宝, 威科先行은 의도적으로 범위에서 제외되었고 데이터 파이프라인에도 해당 어댑터가 없습니다.

| 관할 | 건수 | 공식 출처 | 비고 |
| --- | --- | --- | --- |
| 중국 | 2,392 | [flk.npc.gov.cn](https://flk.npc.gov.cn) | 국가 법률 및 행정규칙, `sxx` 플래그로 폐지/구판/현행 구분 |
| 일본 | 2,610 | [laws.e-gov.go.jp](https://laws.e-gov.go.jp) | e-Gov 法令検索, 부칙(`附則`) 134건 포함 |
| 한국 | 1,856 | [law.go.kr](https://law.go.kr) | 한국 법령정보센터, 헌법은 정식 명칭으로 저장 |
| 싱가포르 | 289 | [sso.agc.gov.sg](https://sso.agc.gov.sg) | Singapore Statutes Online: 헌법 107, 고용법 71, 물건 매매법 63, 시효법 39, 제3자 권리법 9 |

중국·일본·한국은 대륙법계 공통 스키마를 공유하므로 "소송시효" 같은 개념을 세 관할에 걸쳐 한 번에 조회할 수 있습니다. 싱가포르는 영미법계로 조문이 아니라 판례에 연결되는 별도의 판례 계층을 갖습니다.

모든 조문은 관할, 언어, 상태, 발효일, 개정 이력을 보관합니다. 재수집은 멱등입니다. upsert는 조문 id를 키로 사용합니다.

## 빠른 시작

필요 환경: Node 20 이상과 Python ≥ 3.11. 프론트엔드 툴체인은 Node 22.22.2, 백엔드는 Python 3.13.14에서 실측했습니다.

```bash
git clone https://github.com/zyh798-cell/excluslawyer.git
cd excluslawyer
```

### Docker

```bash
# 최소 구성 — API + Web + Redis(벡터 저장소는 로컬 파일)
docker compose up --build

# 전체 구성 — Milvus Standalone, Neo4j, Celery 워커 추가
docker compose --profile full up --build
```

- 웹 인터페이스 — <http://localhost:3000>
- API 문서 — <http://localhost:8000/docs>

### 소스로 실행

```bash
cd backend
python -m venv .venv
source .venv/bin/activate          # Windows: .venv\Scripts\activate
pip install -r requirements.txt     # 핵심 런타임(torch 불필요)
pip install -r requirements-ml.txt  # 선택: BGE-M3 임베딩과 재순위화
python scripts/ingest_cn.py         # 벡터 저장소에 시드 적재
uvicorn app.main:app --reload --port 8000

cd ../frontend
npm install
npm run dev
```

`requirements-ml.txt`를 설치하지 않아도 엔진은 끝까지 동작합니다. 임베딩은 해시 벡터로 대체되고 언어 모델은 "조문 발췌만" 데모 모드로 들어갑니다. 성능은 떨어지지만 만들어내지는 않습니다.

HF 캐시 / 미러 / 오프라인 변수는 선택 사항이며 `.env.example`의 주석 예시를 참고해 설정할 수 있습니다.

내장 시드가 아니라 공식 포털에서 조문 모음을 갱신하려면:

```bash
cd backend
python scripts/fetch_statutes.py --jur --ingest      # 빈 --jur 은 네트워크 없이 통합·적재만 수행
python scripts/build_kg.py                            # 지식 그래프 스냅샷 재생성
```

### BYOK — 직접 가져오는 키

모델 접근은 선택 사항이며 키는 서버에 도달하지 않습니다.

1. 웹 인터페이스를 열고 헤더의 **BYOK 设置** 을 펼치십시오.
2. OpenAI 호환 엔드포인트, API 키, 모델 이름을 입력합니다.
3. 키는 브라우저의 `localStorage`(`excluslawyer.byok`)에 기록되고 그 자리에 남습니다.

브라우저가 선택한 모델 제공업체에 직접 연결합니다. 백엔드는 상태 없는 검색(`/api/retrieve`)과 검증(`/api/verify`)만 노출하며 서버로 보내는 모든 페이로드는 비밀정보가 없음을 단언하고, 서버는 설계상 키를 보유하지 않습니다. 키가 없으면 답은 발췌 모드 — 조문 본문만, 자유로운 문장 생성 없음 — 로 낮아집니다.

서버 측 데모 모드를 쓰려면 `.env.example`을 `.env`로 복사하고 `LLM_BASE_URL`, `LLM_API_KEY`, `LLM_MODEL`을 설정하십시오. BYOK 배포에서는 비워 두십시오.

## 저장소 구조

```text
excluslawyer/
├── backend/
│   ├── app/
│   │   ├── api/             # REST와 SSE 라우트
│   │   ├── core/            # LLM 클라이언트 · 프롬프트 · 보안 가드
│   │   ├── data_pipeline/   # 공식 출처 수집기와 정규화
│   │   ├── eval/            # Golden Set 러너
│   │   ├── graph/           # LangGraph 상담·법정 상태 기계
│   │   ├── kg/              # 스키마 · 빌더 · Neo4j 백엔드 · 스냅샷
│   │   ├── rag/             # 임베더 · 리트리버 · 벡터 저장소
│   │   ├── services/        # 상담 · 의견서 · 사실 · 설문 · 절차 · 법정 · 비교 · 내보내기
│   │   └── main.py
│   ├── data/                # 조문 · Golden Set · 그래프 스냅샷(일부 git 제외)
│   ├── scripts/             # fetch_statutes · ingest_cn · build_kg · golden_regression
│   └── tests/               # 269케이스 수집 — 265 passed · 4 skipped
├── frontend/
│   ├── src/app/             # 라우트: / 와 /mock-trial
│   ├── src/components/      # UI 컴포넌트
│   ├── src/config/          # 시나리오 정의
│   ├── src/lib/             # API 클라이언트 · 테마 · 평이한 설명 엔진 · 용어집
│   └── src/test/            # vitest 스위트 — 107케이스(105 passed · 2 skipped)
├── assets/                  # 브랜드 벡터 원본(logo.svg)
├── tools/                  # 브랜드 자산 빌더와 README 일관성 검사기
├── docs/                    # 문서 모음과 브랜드 자원
├── docker-compose.yml
├── .env.example
└── LICENSE
```

## 문서

| 문서 | 내용 |
| --- | --- |
| [docs/architecture.md](docs/architecture.md) | 듀얼 백엔드 검색, BGE-M3 파이프라인, 지식 그래프, 공식 출처 수집, SGA 1979 PDF 정제 |
| [docs/scenario-entry.md](docs/scenario-entry.md) | 시나리오 진입 레이어: 8개 생활 시나리오, 단계별 설문, 구조화 요약 프리필, 접근성 개선 기록 |
| [docs/plain-explain.md](docs/plain-explain.md) | 평이한 설명 레이어: 모드 스위치, 생성 규칙, 섹션 배치, 26개 용어 해설 |
| [docs/mock-court.md](docs/mock-court.md) | 모의 법정 상태 기계, 7개 법정 단계, 증거·시효 메커니즘, MD와 PDF 내보내기 |
| [docs/mock-trial.md](docs/mock-trial.md) | 구현 메모: 체크포인트 직렬화, SSE 프레이밍, 내보내기 스키마 |
| [docs/eval.md](docs/eval.md) | Golden Set 방법론, 인용 검증과 한계, 회귀 매트릭스 |
| [docs/regression-report.md](docs/regression-report.md) | 이번 반복의 회귀 보고서: 테스트 수, 빌드 산출물, Lighthouse 결과, 수동 확인 매트릭스 |
| [docs/known-issues.md](docs/known-issues.md) | 알려진 문제 목록: 증상, 원인, 영향, 수정 계획, 항목별 상태 |
| [docs/deployment.md](docs/deployment.md) | 배포 참고 사항: 리버스 프록시, 클라이언트 IP와 신뢰할 수 있는 프록시, 속도 제한 범위(단일 워커 전용), 다중 워커 시 Redis 필요 |
| [docs/data-sources.md](docs/data-sources.md) | 관할별 공식 법령 출처: 포털 URL, 이용 약관, 수록 건수, 확인일, 미확인 사항 |

브랜드 자원은 문서와 같은 위치에 있습니다: [docs/banner.svg](docs/banner.svg)(애니메이션 배너), [docs/logo.svg](docs/logo.svg)(120 × 120 애니메이션 마크), [docs/favicon.svg](docs/favicon.svg)(16 / 24 / 32 px 모노크롬 실루엣), [assets/logo.svg](assets/logo.svg)(정적 벡터 원본). 각 파일은 자체 완결형 SVG이며 움직임은 인라인 CSS로 구현되어 외부 의존성이 없습니다. `prefers-reduced-motion: reduce` 환경에서는 애니메이션이 멈춥니다.

현재 로고는 두 개의 파일로 이루어집니다. `assets/logo.svg`는 정적 벡터 원본으로, 빌드 파이프라인은 이를 정본으로 취급합니다. `docs/logo.png`는 같은 원화에서 컷아웃 합성으로 만든 래스터 렌더링입니다. 이 파일의 Hero 영역은 의도적으로 워드마크만 두고 있습니다. 검은 고양이 공식 아트워크가 아직 최종 정해지지 않아 아직 이미지를 넣지 않았으며, 공식 아트워크가 확정되면 로고를 배치합니다.

## 상태 및 로드맵

**v0.1.3은 프리릴리스입니다.** 엔진, 모의 법정, 평이한 설명 레이어, 사실 파이프라인, 데이터 파이프라인은 동작하고 테스트를 통과했습니다. 인터페이스는 현재 간체 중국어로만 제공됩니다.

### 진행 중

- 다국어 인터페이스 — 문서는 4개 언어로 준비됐지만 제품 인터페이스는 아직 없음
- 개인화된 평이한 설명 생성 — 백엔드가 `plain_answer` 필드를 반환하면 결정론적 템플릿보다 그 값을 우선 사용
- 증거 도우미, 문서 템플릿 생성, 국경 간 주제 패키지
- 중국어 26개 용어를 넘어서는 다국어 용어집
- Hero 영역용 검은 고양이 공식 마크 — 공식 아트워크 확정 후
- OCR — 선택적 교체 가능 계층으로 구현(PaddleOCR, 그다음 pytesseract). OCR 백엔드가 없으면 이미지를 읽은 척하지 않고 텍스트 붙여넣기로 정직하게 격하
- 유사 사건 참조 — 현재는 비식별화한 샘플 기록 시드뿐이며, 판결문 라이브러리가 아님

### 계획

- 공개 평가 대시보드
- 비식별 데모 사례 라이브러리
- 브라우저 확장 프로그램
- 모바일 PWA
- 새로운 관할 추가

## 알려진 제약

- **일관성 검사는 어휘적이지 의미적이 아닙니다.** NLI 단계는 "결론이 근거와 일치하는가"를 문자와 어휘 집합의 겹침으로 근사합니다. 방향은 보수적이어서 맞지 않으면 통과시키지 않고 하향 표기합니다. 다만 표현이 옳아도 어휘가 다른 결론은 낮게 평가될 수 있습니다.
- **조작 지연 시간은 측정되지 않았습니다.** Lighthouse는 헤드리스로 실행되어 조작 트레이스를 만들지 않으므로 INP는 추정치가 아니라 N/A로 표기합니다. 두 라우트 모두 LCP와 CLS는 예산 이내입니다.
- **그래프 테스트에는 Docker가 필요합니다.** 연결 가능한 Neo4j가 없으면 4개 케이스가 건너뜁니다. 대체 스냅샷 백엔드는 커버리지가 있습니다.
- **두 가지 법정 API가 공존합니다.** 예전 라운드 기반 엔드포인트(`/api/trial/start`, `/api/trial/turn`)는 인터페이스에서 더 이상 호출되지 않고 제거 예정으로 표시되어 있습니다. 지원 경로는 `/api/trial/graph/*` 하의 상태 기계입니다.
- **OCR은 교체 가능한 계층이지 납품된 기능이 아닙니다.** PaddleOCR이나 Tesseract 백엔드가 없으면 멀티모달 경로는 조용히 실패하지 않고 텍스트 붙여넣기 지시를 분명히 내보냅니다.
- **유사 사건 참조는 시드 데이터 위에서 동작합니다.** 그 뒤를 받치는 코퍼스는 소수의 비식별 샘플로, 실제 판례가 아니라 매칭 메커니즘을 보여줍니다.
- **싱가포르 포털은 요청 빈도에 민감합니다.** WAF가 자동 요청을 간헐적으로 거부하므로 파이프라인은 무작정 재시도하지 않고 쿨다운을 기다린 뒤 증분 보완합니다.
- **관할 간 시드 항목은 확인이 필요합니다.** 일부 주제 단위 비교 항목은 요약 시드이며 공식 확인이 필요하다는 표시가 되어 있습니다.
- **평이한 설명 레이어는 템플릿 방식입니다.** 번역과 설명만 하며 언어 모델을 호출하지 않습니다. 따라서 받은 인용보다 더 구체적인 내용은 말하지 않습니다.
- **인터페이스 언어는 간체 중국어뿐입니다.** 문서는 다국어지만 제품은 아직 아닙니다.

## 보안, 개인정보 및 컴플라이언스

- **사건 데이터는 로컬에 남습니다.** 문서와 사건 자료는 엔진을 실행하는 컴퓨터에서 파싱됩니다. 직접 설정하지 않는 한 제3자 서비스로 전송되지 않고 모델 학습에도 쓰이지 않습니다.
- **문서는 요청하지 않으면 저장되지 않습니다.** 파싱된 텍스트는 현재 세션 동안만 유지되며, 저장하려면 명시적 조치가 필요합니다.
- **프롬프트 주입은 완화될 뿐, 근절되지 않습니다.** 검색된 문서와 이용자 입력은 untrusted data로 감싸고 규칙 기반 탐지를 거치며, 걸리면 거부 템플릿으로 응답합니다. **하드 격리가 아니며** 모든 주입을 식별할 수 있다는 보장도 없습니다. 알려진 오탐과 우회 사례는 [docs/known-issues.md](docs/known-issues.md)에 있습니다.
- **키는 서버에 도달하지 않습니다.** BYOK 키는 브라우저의 `localStorage`에 있고 브라우저가 제공업체에 직접 연결하며, 서버로 보내는 페이로드에는 비밀정보가 없음을 단언하고 오류 출력은 마스킹됩니다.
- **공식 공개 출처만 사용합니다.** 조문 본문은 공개 법령 포털에서 오며, 법원 문서는 적재 전에 개인정보 가공을 거칩니다. 상용 데이터베이스는 연결하지 않습니다.
- **설계상 거절합니다.** 형사 변호 전략, 소송 대리 등 자격이 필요한 산출물은 거절하고 자격을 갖춘 변호사로 안내합니다.
- **이 저장소는 코드만 제공합니다.** 공개 인스턴스를 운영하는 쪽이 법적·개인정보·보안 책임을 직접 집니다. 프로젝트는 어떠한 보증도 제공하지 않으며 호스팅도 하지 않습니다.

## 기여하기

Issue와 Pull Request를 환영합니다. 특히 인용을 더 단단히 하거나, 실패하는 검색 사례를 고치거나, 다른 관할로 커버리지를 넓히는 기여가 큰 도움이 됩니다.

- 제출 전 백엔드 테스트를 돌리십시오: `cd backend && python -m pytest tests/ -q`
- 프론트엔드 테스트를 돌리십시오: `cd frontend && npm test`
- 네 가지 핵심 원칙을 유지하십시오. 근거, 대립, 시효, 관할 비교를 약화시키는 변경은 병합되지 않습니다.
- 새 관할 추가는 공식 공개 출처를 사용하고 수집 방법, 품질 게이트, 테스트를 문서화해야 합니다.
- 기존 코드 스타일을 따르고 사용자 대상 문구에 이모지를 쓰지 마십시오. 아이콘은 인라인 SVG입니다.

## 라이선스

- **코드** — [AGPL-3.0](LICENSE). 엔진 소스는 GNU Affero General Public License v3으로 라이선스됩니다.
- **데이터셋(주석 레이어)** — 본 프로젝트가 만든 정제·구조화·주석·지식 그래프 구축은 [CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/)으로 공개합니다. **조문 본문 자체에는 이 라이선스가 적용되지 않습니다**: 각 공식 출처의 이용 조건(flk.npc.gov.cn, laws.e-gov.go.jp, law.go.kr, sso.agc.gov.sg)을 따르며, 본 프로젝트는 조문 본문을 재라이선스하지 않습니다. 관할별 조건과 확인 기록은 [docs/data-sources.md](docs/data-sources.md)를 참조하십시오.

**싱가포르 법령에 대한 고지 (SSO 이용 약관 제13조 요구사항, 아래는 영어 원문)**
The Singapore legislation is subject to copyright of the Singapore Government and is used/reproduced for the purposes of the relevant material/platform with the permission of the Attorney-General's Chambers of Singapore.
Users of the relevant material/platform may check Singapore Statutes Online for the latest version of the Singapore legislation.

> 한국어 요약: 싱가포르 법령의 저작권은 싱가포르 정부에 귀속됩니다. 본 저장소는 싱가포르 검찰총장실(AGC)의 허가를 받아 본 프로젝트의 목적으로 해당 법령을 사용·복제합니다. 이용자는 Singapore Statutes Online에서 법령의 최신판을 확인할 수 있습니다.

---

<p align="center"><em>지능 · 정밀 · 열린 설계</em></p>
