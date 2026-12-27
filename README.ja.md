<h1 align="center">EXCLUSLAWYER</h1>

<p align="center"><strong>オープンソースのマルチ法域リーガル推論ワークベンチ——すべての結論を、現行法令の条文そのものに結びつけます。</strong></p>

<p align="center">
  <a href="README.md">English</a> · <a href="README.zh-CN.md">简体中文</a> · <a href="README.ja.md">日本語</a> · <a href="README.ko.md">한국어</a>
</p>

<p align="center">
  <a href="#概要">概要</a> ·
  <a href="#機能">機能</a> ·
  <a href="#コア原則">コア原則</a> ·
  <a href="#システム構成">システム構成</a> ·
  <a href="#法域とデータソース">法域</a> ·
  <a href="#クイックスタート">クイックスタート</a> ·
  <a href="#リポジトリ構成">リポジトリ</a> ·
  <a href="#ドキュメント">ドキュメント</a> ·
  <a href="#ステータスとロードマップ">ロードマップ</a> ·
  <a href="#既知の制限">制限</a> ·
  <a href="#セキュリティプライバシーコンプライアンス">セキュリティ</a> ·
  <a href="#貢献する">貢献</a> ·
  <a href="#ライセンス">ライセンス</a>
</p>

<p align="center">
  <a href="#ステータスとロードマップ"><img src="https://img.shields.io/badge/release-v0.1.4%20%C2%B7%20pre--release-C8861A?style=flat-square" alt="release v0.1.4 pre-release"></a>
  <a href="#法域とデータソース"><img src="https://img.shields.io/badge/statutes-7%2C147-C8861A?style=flat-square" alt="7147 official statutes"></a>
  <a href="#法域とデータソース"><img src="https://img.shields.io/badge/jurisdictions-CN%20%C2%B7%20JP%20%C2%B7%20KR%20%C2%B7%20SG-5EA9C9?style=flat-square" alt="China Japan Korea Singapore"></a>
  <a href="docs/regression-report.md"><img src="https://img.shields.io/badge/pytest-274%20passed%20%C2%B7%204%20skipped-5EA9C9?style=flat-square" alt="backend 274 passed 4 skipped"></a>
  <a href="docs/regression-report.md"><img src="https://img.shields.io/badge/vitest-105%20passed%20%C2%B7%202%20skipped-5EA9C9?style=flat-square" alt="frontend 105 passed 2 skipped"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/code-AGPL--3.0-5EA9C9?style=flat-square" alt="code license AGPL-3.0"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/dataset%20annotations-CC%20BY--NC%204.0-5EA9C9?style=flat-square" alt="dataset annotations CC BY-NC 4.0"></a>
  <a href="#クイックスタート"><img src="https://img.shields.io/badge/BYOK-key%20stays%20in%20your%20browser-5EA9C9?style=flat-square" alt="BYOK key stays in your browser"></a>
</p>

<p align="center">
  <img src="docs/banner.svg" alt="EXCLUSLAWYER バナー" width="100%">
</p>

---

> **免責事項。** EXCLUSLAWYER は法的情報の調査と推演のためのツールです。その出力は研究・参照目的の法的推演にとどまり、法律上の効力を有さず、法律意見ではなく、実際の訴訟に使用することはできません。本プロジェクトは刑事辯護戦略、訴訟代理人業務など、資格を要するサービスを提供しません。実際の権利と利益に関わる重要な案件については、当該法域の有資格弁護士にご相談ください。

## 概要

EXCLUSLAWYER はチャットラッパーではなく、リーガル推論エンジンです。公的公開ソースから法条本文を取得し、すべての結論を実際に読んだ条文に結びつけ、各立場を相手側の弁護士の視点から問い直し、失効した条文の重みを下げ、中国・日本・韓国・シンガポールを同じスキーマで並列比較します。

検索が品質ゲートを通る成果物を返せなかった場合、エンジンは条文を作り出す代わりに**証拠不足**と答えます。この「拒否」こそが本プロジェクトで最も重要な振る舞いです。

本ワークベンチは二つの利用場面を想定しています。私有の端末で調査・学習する用途と、案件資料をサードパーティ API に送れない組織内で自行構築・運用する用途です。モデルキーは任意です。検索と検証のコアは LLM が一切ない状態でも動作し、回答は「条文抜粋のみ」モードにフォールバックします。

<div align="center">

| | |
| --- | --- |
| **登録法条数** | 7,147（すべて公式ソース由来） |
| **法域** | 中国 · 日本 · 韓国 · シンガポール |
| **バックエンドテスト** | 274 passed · 4 skipped · 0 failed |
| **フロントエンドテスト** | 105 passed · 2 skipped · 0 failed |
| **架空引用率** | 100 件の Golden Set で、引用 ID が法令ライブラリに存在しない割合 0 % |
| **デプロイ** | Docker Compose、またはソースから実行 |
| **キー** | 任意——BYOK はブラウザ内のみ |

</div>

## 機能

以下はすべて本リポジトリに実装済みであり、テストで検証されています。

**引用検証ゲート付きの根拠検索。** 公的な法条本文は 2 本の経路で埋め込み・再順位付けできます。依存なしで完全オフラインに動くハッシング埋込と、本番向けの BGE-M3 および bge-reranker-v2-m3 です。候補が採用されるには、クエリとの文字 2-gram 重複率が 0.08 に達するか、意味類似度が 0.35 に達することが必要です。時効状態はランキングの重み付けに使われます（現行 1.0 · 改正済み 0.85 · 時効不明 0.7 · 廃止済み 0.3）——廃止条文は重みを下げ注記するだけで、静かに削除することはありません。

**相談ステートマシン。** LangGraph のワークフローが事実構造化 → 検索 → 両論視点の検証 → NLI 検証 → 意見書生成を順に実行し、検証に落ちた結論は公開前に中断して人の判断を待ちます。承認または却下が可能で、チェックポイントによりセッションは再開できます。

**模擬法廷。** 7 段階の法廷シミュレーション——事案受付 → 事実確定 → 提訴 → 証拠審理 → 対抗討論 → 最終陳述 → 模擬判決——を LangGraph のステートマシンが駆動し、SSE でストリーミングし、セッションごとに永続化し、引用履歴をすべて含んだ Markdown / PDF として書き出せます。

**案件事実ボード。** 事案を当事者関係・時系列・紛争焦点・証拠マトリクスの 4 分割ボードに構造化し、ボードの所有者はサーバーではなくブラウザです。証拠は事実ノードと紛争焦点に双方向で結び付けられます。事実が `confirmed` になるのは、確認根拠を明示した状態遷移という経路だけです。当事者の陳述が自動的に確定されることはありません。

**5 段落構成の法務意見書。** 意見書は事実認定 → 適用法 → リスク評価 → 行動提案 → 制限注記の 5 段落で構成され、各結論に裏づけとなる引用が付きます。返す前に引用の完全性も検証します。

**検証済みの時効を伴う手続ガイド。** 事案の事実セットに対して利用可能な経路（交渉 → 調停 → 労働仲裁 → 商事仲裁 → 訴訟）を提示し、まだ満たされていない前提条件を明示し、各経路の時効を実際に依拠する条文に結びつけます。引用条文が公式コーパスに実在するときのみ期限を検証済みと表示し、そうでない場合は捏造せず要確認として扱います。

**段階式質問票。** 8 つの生活場面から短い検証付きの質問票へ進み、その構造化サマリーが相談欄をプレフィルします。質問票で集めた内容はすべて主張として記録され、確定した事実ではありません。確定させる手段は明示的な状態遷移のみなので、質問票サマリーの確定件数は常に 0 です。

**平易な言葉レイヤー。** スイッチ（既定でオン）により、回答の平易な説明を緻密な分析より前に表示します。組み込みの 26 の法律用語はクリックで解説され、日常の比喩が付きます。文言はバックエンドが実際に返した引用だけから組み立てられ、取得されていない法的根拠を新たに持ち込むことはありません。

**シナリオ入口。** 8 つの生活場面（賃貸敷金、労働、消費、交通、家族、相続、契約、近隣トラブル）から短い質問票に進み、質問票の構造化サマリーが相談欄をプレフィルします（編集は可能です）。

**法域横断比較とナレッジグラフ。** 同一テーマを 4 法域にわたって取得でき、`ANALOGOUS_TO` エッジが対応する規則を結びます。Neo4j があれば Neo4j を、なければ 55 ノード / 64 エッジのスナップショットへフォールバックするため、回答経路は切れません。

**周辺ツール。** 契約テキストスキャナ（PDF と貼り付けテキスト。PDF の解析にはローカルへの pypdf 導入が必要で、無い場合はテキスト貼り付けへ退避します）、裁判例集ではなく秘匿化したサンプル記録のシード上で動く類似事件の照合、法定経済補償・二倍賃金・人身損害賠償の 3 種の計算器、そしてユーザー評価を Golden Set へ戻すフィードバック経路。

**UI の細部。** ライト／ダークテーマ、ガラスモーフィズムとニューモーフィズムの面（CSS カスタムプロパティで駆動）、スケルトンローディング、キーボード到達可能なコントロール、`prefers-reduced-motion` 対応。アイコンはすべてインライン SVG で、絵文字もアイコンフォントも実行時の外部アセットもありません。

## 検証とベンチマーク

| 指標 | 結果 | しきい値 |
| --- | --- | --- |
| Golden Set メイン（100 件） | **100 / 100** の挙動ゲート通過 | すべて通過 |
| 架空引用率（引用 ID が官方法令ライブラリに存在しない） | **0 %** | ≤ 3 % |
| 引用の再現率 | **100 %** | ≥ 98 % |
| 語面重複の裏付け検証（ヒューリスティック、意味 NLI ではない） | **100 %** | ≥ 90 % |
| 時効判定の正確性 | **100 %** | ≥ 99 % |
| 法廷 Golden Set（10 例） | 挙動ゲート通過、4 指標ともしきい値内 | — |
| バックエンドテスト（pytest） | **274 passed · 4 skipped · 0 failed** | 0 failed |
| フロントエンドテスト（vitest） | **105 passed · 2 skipped**、11 ファイル | 0 failed |
| 本番ビルド（`next build`） | **exit 0 · 警告 0 件**——`/` 30.3 kB、First Load 140 kB | — |
| Lighthouse、シナリオページ（`/`） | perf **0.99** · a11y **1.00** · LCP **2.0 s** · CLS **0** · TBT 90 ms | LCP < 2.5 s、CLS < 0.1 |
| Lighthouse、模擬法廷（`/mock-trial`） | perf **1.00** · a11y **1.00** · LCP **1.9 s** · CLS **0** · TBT 50 ms | LCP < 2.5 s、CLS < 0.1 |
| 操作レイテンシ（INP） | **N/A**——ヘッドレス監査は操作サンプルを生成しない、再計測待ち | < 200 ms、未検証 |

バックエンドの skip 4 件は Neo4j の実データベース検証です。稼働中の Docker インスタンスが必要で、同じ経路をカバーするスナップショット実装は毎回のテストで走ります。フロントエンドの skip 2 件は G6 のキャンバス描画テストです。jsdom には 2D キャンバスコンテキストがなく（`node-canvas` 依存は宣言されたことがない）、この 2 件は削除ではなく skip とし、実描画はエンドツーエンドで代替検証します。INP は推定値ではなく N/A と表示します。ヘッドレスの Lighthouse 実行はポインタやキーボード操作を記録しないためです。

方法論、しきい値、全マトリクスは [docs/eval.md](docs/eval.md) · [docs/regression-report.md](docs/regression-report.md) を参照してください。

## コア原則

4 つの規則がパイプライン全体を貫きます。スタイル上の好みではなく、コードに実装されテストで担保された制約です。

1. **結論は現行条文の原文に紐づける。** 現行有効の条文原文に支えのない結論は出力しません。品質ゲートを通る検索成果物がなければ、答えは*証拠不足*です。
2. **両論視点の対抗。** すべての立場を相手側弁護士の視点から検討します。事実の穴は積極的に探り、法的リスクは標的検索が実際に裏づけを返した場合にのみ提起します。
3. **時効を区別する。** 各条文に状態、発効日、改正沿革を付して保存します。失効した条文は重みを落とし、記録として残します。黙って削除することはありません。
4. **法域を比較可能に。** 中国・日本・韓国は一つの大陸法系スキーマを共有し、シンガポールは普通法系として別個の判例層を持ちます。法域間の差はアーキテクチャではなくデータの問題です。

さらに 4 つの制約は、プロンプトではなくデータ層で担保されています。

5. **事実は明示的な遷移によってのみ `confirmed` になる。** 保留・要確認・仮定・主張の各状態は互いに独立で、確認には根拠の明示が必要です。陳述が自動的に確定されることはありません。
6. **質問票の回答は常に主張である。** 質問票サマリーの確定件数は常に 0 であり、シナリオを 1 通り布雷しただけで既定の事実基盤に格上げされることはありません。
7. **引用がなければ降格する。** 検索された条文に紐づけられない結論は、事実として述べるのではなく証拠不足と表示します。
8. **時効は条文が実在して初めて検証済み。** 条文を公式コーパスから照合します。照合できなければ期限は要確認とし、該当経路も降格します。

## システム構成

```mermaid
flowchart TB
  subgraph FE["フロントエンド — Next.js 14"]
    UI["相談 · 意見書 · 事実ボード<br/>質問票 · 手続ガイド · 模擬法廷<br/>ツール · ナレッジグラフ"]
    KEYS["BYOK キー<br/>ブラウザ localStorage のみ"]
  end
  subgraph GW["ゲートウェイ — FastAPI"]
    GUARD["インジェクション検出 · untrusted_data ラップ<br/>assertNoSecretsToBackend · キーマスキング"]
  end
  subgraph CORE["推論コア"]
    LG["LangGraph ステートマシン<br/>相談機 + 法廷機 · interrupt / resume<br/>SQLite チェックポイント"]
    RAG["RAG コア<br/>ハッシング / BGE-M3 埋込 · 検索 · 再順位付け<br/>2-gram ゲート · 状態重み · NLI 検証"]
    FACTS["事実パイプライン<br/>構造化 · 事実ボード · 状態遷移 · 証拠紐付け"]
    KGC["知識と計算<br/>Neo4j グラフ · 法域横断比較<br/>計算器 · MD/PDF 書き出し"]
  end
  subgraph DATA["データ層"]
    VS["Milvus Lite / Milvus Standalone / NumPy ストア"]
    STAT["official_statutes.json — 7,147 条"]
    GOLD["Golden Set 100 + 法廷セット 10"]
  end

  UI -->|"REST + SSE"| GW
  KEYS -.->|"ブラウザがプロバイダへ直接"| LLM["LLM プロバイダ"]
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

### 技術スタック

| レイヤ | 技術 | 備考 |
| --- | --- | --- |
| フロントエンド | Next.js 14.2.5 · React 18.3.1 · TypeScript 5.5.3 · Tailwind CSS 3.4 | App Router、2 ルートとも静的出力 |
| グラフとアイコン | AntV G6 5.1 · lucide-react 0.408 | ナレッジグラフのキャンバス。インライン SVG、絵文字なし |
| API | FastAPI ≥ 0.110 · Pydantic ≥ 2.6 · pydantic-settings ≥ 2.2 · uvicorn ≥ 0.29 | REST と SSE ストリーミング |
| オーケストレーション | LangGraph ≥ 0.2 · langgraph-checkpoint-sqlite ≥ 2.0 | 2 台のステートマシン、中断と再開に対応 |
| 検索 | sentence-transformers（BGE-M3、bge-reranker-v2-m3）· pymilvus ≥ 3.0 · NumPy フォールバック | 埋込は 2 経路——オフラインのハッシングか BGE-M3。モデルホスト到達不能時は再順位付けがベクトル類似度へ降格 |
| 文書 | pypdf ≥ 4.0 · reportlab ≥ 4.0 | 契約スキャン、法条 PDF 整形、法廷記録書き出し |
| インフラ | Docker Compose · Redis 7 · Milvus 2.4.4（etcd + MinIO）· Neo4j 5.20 · Celery worker | 最小構成と完全構成の 2 種 |
| テスト | pytest 9.2.0 · vitest 2.1.9 · Lighthouse 12.8 · Playwright（Chromium） | バックエンド 278 ケース、フロントエンド 107 ケース、アクセシビリティと性能のゲート |
| 実行環境 | Python ≥ 3.11（実測 3.13.14）· Node 20 以上（実測 22.22.2） | フロントエンドのツールチェーンは Node 22 推奨 |

## 法域とデータソース

**7,147 条を登録し、すべて公式の公開ポータル由来です。** 商用データベースは一切使用せずサポートしません。Westlaw、LexisNexis、北大法宝、威科先行は対象範囲から明示的に外しており、データパイプラインにもそのアダプタはありません。

| 法域 | 条数 | 公式ソース | 備考 |
| --- | --- | --- | --- |
| 中国 | 2,392 | [flk.npc.gov.cn](https://flk.npc.gov.cn) | 国家法律と行政法規。`sxx` フラグが廃止／旧版／現行を区別 |
| 日本 | 2,610 | [laws.e-gov.go.jp](https://laws.e-gov.go.jp) | e-Gov 法令検索。附則 134 条を含む |
| 韓国 | 1,856 | [law.go.kr](https://law.go.kr) | 韓国法令情報センター。憲法は正式名称で登録 |
| シンガポール | 289 | [sso.agc.gov.sg](https://sso.agc.gov.sg) | Singapore Statutes Online：憲法 107、雇用法 71、物品売買法 63、時効法 39、第三者権利法 9 |

中国・日本・韓国は一つの大陸法系スキーマを共有するため、時効期間のような概念を 3 法域にわたって問い合わせられます。シンガポールは普通法系で、法条ではなく判例に依拠する独立した判例層を持ちます。

すべての条文は法域、言語、状態、発効日、改正沿革とあわせて保存されます。再登録は冪等です。upsert は条文 id をキーに上書きします。

## クイックスタート

必要環境：Node 20 以上、Python 3.11 以上。フロントエンドのツールチェーンは Node 22.22.2、バックエンドは Python 3.13.14 で実測済みです。

```bash
git clone https://github.com/zyh798-cell/excluslawyer.git
cd excluslawyer
```

### Docker

```bash
# 最小構成 — API + Web + Redis（ベクトルストアはローカルファイル）
docker compose up --build

# 完全構成 — Milvus Standalone、Neo4j、Celery worker を追加
docker compose --profile full up --build
```

- Web インターフェース — <http://localhost:3000>
- API ドキュメント — <http://localhost:8000/docs>

### ソースから実行

```bash
cd backend
python -m venv .venv
source .venv/bin/activate          # Windows: .venv\Scripts\activate
pip install -r requirements.txt     # コア実行環境、torch 不要
pip install -r requirements-ml.txt  # 任意：BGE-M3 の埋込と再順位付け
python scripts/ingest_cn.py         # ベクトルストアのシード登録
uvicorn app.main:app --reload --port 8000

cd ../frontend
npm install
npm run dev
```

`requirements-ml.txt` を入れなくてもエンジンはエンドツーエンドで動作します。埋込はハッシングベクトルに退避し、言語モデルは条文引用のみのデモモードに入ります。退避はしますが、法令の引用を捏造することはありません。

HF キャッシュ / ミラー / オフラインの各変数は任意で、`.env.example` のコメント例に従って設定できます。

同梱のシードではなく公式ポータルから条文集を更新する場合:

```bash
cd backend
python scripts/fetch_statutes.py --jur --ingest      # 空の --jur：ネットワークなしで統合と索引付けのみ
python scripts/build_kg.py                            # ナレッジグラフのスナップショットを再構築
```

### BYOK — 自分のキーで動かす

モデル利用は任意で、キーがサーバーに届くことはありません。

1. Web インターフェースを開き、ヘッダーの **BYOK 设置** を展開します。
2. OpenAI 互換のエンドポイント、API キー、モデル名を記入します。
3. キーはブラウザの `localStorage` の `excluslawyer.byok` に書き込まれ、そこに留まります。

ブラウザが選んだプロバイダへ直接呼び出します。バックエンドが公開するのはステートレスな検索（`/api/retrieve`）と検証（`/api/verify`）だけで、バックエンドへ送るペイロードはすべて秘密情報を含まないことを表明し、サーバーはキーを持つこと自体を拒否します。キーがない場合、回答は抽出モードへ退避し、法条の抜粋のみを返し、自由な文章生成は行いません。

サーバー側のデモモードを使う場合は `.env.example` を `.env` にコピーし、`LLM_BASE_URL`、`LLM_API_KEY`、`LLM_MODEL` を設定します。BYOK 運用では空のままにしてください。

## リポジトリ構成

```text
excluslawyer/
├── backend/
│   ├── app/
│   │   ├── api/             # REST と SSE のルート
│   │   ├── core/            # モデルクライアント · プロンプト · セキュリティガード
│   │   ├── data_pipeline/   # 公式ソースの取得と正規化
│   │   ├── eval/            # Golden Set ランナー
│   │   ├── graph/           # LangGraph の相談機と法廷機
│   │   ├── kg/              # スキーマ · ビルダー · Neo4j バックエンド · スナップショット
│   │   ├── rag/             # 埋込器 · リトリーバー · ベクトルストア
│   │   ├── services/        # 相談 · 意見書 · 事実 · 質問票 · 手続 · 法廷 · 比較 · 書き出し
│   │   └── main.py
│   ├── data/                # 条文 · Golden Set · グラフスナップショット（一部 git 無視）
│   ├── scripts/             # fetch_statutes · ingest_cn · build_kg · golden_regression
│   └── tests/               # 278 ケース収集 — 274 passed · 4 skipped
├── frontend/
│   ├── src/app/             # ルート：/ と /mock-trial
│   ├── src/components/      # UI コンポーネント
│   ├── src/config/          # シナリオ定義
│   ├── src/lib/             # API クライアント · テーマ · 平易な言葉エンジン · 用語集
│   └── src/test/            # vitest スイート — 107 ケース（105 passed · 2 skipped）
├── assets/                  # ブランドベクター原版（logo.svg）
├── tools/                  # ブランド素材ビルダーと README 一致性チェッカー
├── docs/                    # ドキュメント一式とブランド素材
├── docker-compose.yml
├── .env.example
└── LICENSE
```

## ドキュメント

| 文書 | 内容 |
| --- | --- |
| [docs/architecture.md](docs/architecture.md) | 2 系統のバックエンド検索、BGE-M3 パイプライン、ナレッジグラフ、公式ソース登録、SGA 1979 の PDF 整形 |
| [docs/scenario-entry.md](docs/scenario-entry.md) | シナリオ入口層：8 つの生活場面、段階式質問票、構造化サマリーのプレフィル、アクセシビリティ作業 |
| [docs/plain-explain.md](docs/plain-explain.md) | 平易な言葉レイヤー：スイッチ、生成規則、版面設計、26 語の用語集 |
| [docs/mock-court.md](docs/mock-court.md) | 模擬法廷のステートマシン、7 段階の法廷、証拠と制限の仕組み、MD と PDF の書き出し |
| [docs/mock-trial.md](docs/mock-trial.md) | 実装メモ：チェックポイントの直列化、SSE のフレーミング、書き出しスキーマ |
| [docs/eval.md](docs/eval.md) | Golden Set の方法論、引用検証と限界、回帰マトリクス |
| [docs/regression-report.md](docs/regression-report.md) | 本反復の回帰報告：テスト数、ビルド出力、Lighthouse 結果、手動検証マトリクス |
| [docs/known-issues.md](docs/known-issues.md) | 既知問題リスト：現象、根本原因、影響範囲、修正計画、各項の状態 |
| [docs/deployment.md](docs/deployment.md) | デプロイ時の注意：リバースプロキシ、クライアント IP と信頼できるプロキシ、レート制限の範囲（単一ワーカーのみ）、マルチワーカーでは Redis が必要 |
| [docs/data-sources.md](docs/data-sources.md) | 法域ごとの公式法令ソース：ポータルの URL、利用規約、収録件数、確認日、未確認の論点 |

ブランド素材はドキュメントと同じ場所にあります。[docs/banner.svg](docs/banner.svg)（アニメーションするバナー）、[docs/logo.svg](docs/logo.svg)（120 × 120 のアニメーション表示）、[docs/favicon.svg](docs/favicon.svg)（16 / 24 / 32 px 用のモノクロシルエット）、[assets/logo.svg](assets/logo.svg)（静的ベクター原版）。いずれも自己完結型の SVG でインライン CSS アニメーションを含み、外部依存はありません。`prefers-reduced-motion: reduce` の下では動作を止めます。

現在のロゴは 2 ファイルあります。`assets/logo.svg` は静的ベクター原版で、ビルドパイプラインはこれを正本として扱います。`docs/logo.png` は同じ原画から切り抜き合成で生成したラスター画像です。本ファイルの Hero 欄は意図的に文字タイトルだけをおいています。黒猫の正式アートワークはまだ最終化しておらず、公式アートワークが確定し次第、ロゴを配置します。

## ステータスとロードマップ

**v0.1.4 はプレリリースです。** エンジン、模擬法廷、平易な言葉レイヤー、事実パイプライン、データパイプラインは動作し、テスト済みです。インターフェースは简体中文のみです。

### 進行中

- 多言語インターフェース——ドキュメントは 4 言語そろっていますが、製品インターフェースは未対応です
- 平易な言葉のパーソナライズ生成——バックエンドが `plain_answer` フィールドを返す場合、フロントエンドは決定論的テンプレートよりそちらを優先します
- 証拠アシスタント、文書テンプレート生成、越境トピックパック
- 中国語 26 語以外の用語集
- Hero 欄用の黒猫の正式マーク——公式アートワーク確定後
- OCR——任意の差し替え可能な層として実装（PaddleOCR、次に pytesseract）。OCR バックエンドが無い場合は、画像を読んだかのようなふりをせず、テキスト貼り付けへ正直に退避します
- 類似事件の参照——現時点では秘匿化したサンプル記録のシードのみで、裁判例集ではありません

### 計画中

- 公開評価ダッシュボード
- 秘匿化したデモケース集
- ブラウザ拡張
- モバイル PWA
- 追加の法域

## 既知の制限

- **整合性チェックは語彙的で、意味的ではありません。** NLI の段階は文字と語の重なりで「結論が根拠と一致するか」を近似します。保守側に倒した設計で、不一致は通過ではなく降格しますが、正しい言い換えでも点数が低くなることがあります。
- **操作レイテンシは未計測です。** Lighthouse はヘッドレスで動作し操作トレースを生成しないため、INP は推定せず N/A とします。2 ルートとも LCP と CLS は予算内です。
- **グラフのテストには Docker が要ります。** Neo4j インスタンスに到達できない場合は 4 例を skip し、スナップショット実装が代替を担保します。
- **2 つの法廷 API が並存しています。** 旧式のラウンド単位のインターフェース（`/api/trial/start`、`/api/trial/turn`）はインターフェースから呼び出されず、削除予定です。サポート対象は `/api/trial/graph/*` 配下のステートマシンです。
- **OCR は差し替え可能な層であり、納品済みの機能ではありません。** PaddleOCR か Tesseract のバックエンドが無い場合、マルチモーダル経路は黙って失敗せず、テキスト貼り付けの指示を明示します。
- **類似事件の参照はシードデータ上の動作です。** 裏づけとなるコーパスは少数の秘匿化サンプルで、照合の仕組みを示しますが実際の判例を示すものではありません。
- **シンガポールのポータルは頻度に敏感です。** WAF が自動要求を断続的に拒否するため、パイプラインは盲目的な再試行ではなく、クールダウンを待って逐次埋め戻します。
- **法域横断のシード項目は検証を要します。** 一部のテーマ単位の比較行は要約シードであり、公的確認が必要と注記しています。
- **平易な言葉のレイヤーはテンプレートです。** 翻訳と解説を行いますが言語モデルを呼び出さないため、渡された引用以上に具体的にことはありません。
- **インターフェース言語は简体中文のみです。** ドキュメントは多言語ですが、製品はまだです。

## セキュリティ、プライバシー、コンプライアンス

- **案件データはローカルに留まります。** 文書と案件資料はエンジンを動かす端末で解析されます。自分で設定しない限り、第三者のサービスへ送られることも、モデル学習に使われることもありません。
- **文書は明示的に保存するまで残りません。** 解析したテキストは現在のセッション内だけ保持され、保存には明示的な操作が必要です。
- **プロンプト注入は緩和策であり、完全な対策ではありません。** 取得した文書と利用者テキストは信頼できないデータとして包み、ルールベースの検出にかけ、一致した場合に拒否テンプレートで応答します。**物理的な分離ではありません**。すべての注入を検出できる保証もありません。既知の誤検知と回避例は [docs/known-issues.md](docs/known-issues.md) にあります。
- **キーはサーバーに届きません。** BYOK キーはブラウザの `localStorage` に置かれ、ブラウザがプロバイダへ直接呼び、バックエンドへ送るペイロードは秘密情報を含まないと表明し、エラー出力はマスキングします。
- **公式の公開ソースのみです。** 条文テキストは公開の法律ポータルから取得し、裁判文書は登録前にプライバシー除去します。商用データベースは一切接続しません。
- **設計上拒否します。** 刑事辯護戦略、訴訟代理人業務など資格を要する産出物は拒否し、有資格弁護士へ案内します。
- **本リポジトリが納品するのはコードのみです。** 公開インスタンスを運用する側は法・プライバシー・セキュリティ上の責任を自行して負います。本プロジェクトは保証もホスティングも提供しません。

## 貢献する

Issue と Pull Request を歓迎します。とくに引用を締める、失われた検索事例を改善する、別の法域へカバレッジを広げる変更を歓迎します。

- 提出前にバックエンドのスイートを実行: `cd backend && python -m pytest tests/ -q`
- フロントエンドのスイートを実行: `cd frontend && npm test`
- 4 つのコア原則を損なわないこと。根拠付け、対抗的検証、時効認識、法域比較を弱める変更は取り込まれません。
- 新しい法域的支持は公式の公開ソースを使い、登録方法、品質ゲート、テストを文書化してください。
- 既存のコードスタイルに合わせ、利用者に見える文言に絵文字を置かないこと。アイコンはインライン SVG です。

## ライセンス

- **コード** — [AGPL-3.0](LICENSE)。エンジンのソースは GNU Affero General Public License v3 でライセンスされています。
- **データセット（注釈レイヤー）** — 本プロジェクトが作成した整形・構造化・注釈・ナレッジグラフ構築は [CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/) で公開します。**条文本文自体にはこのライセンスは適用されません**：各公式ソースの利用条件（flk.npc.gov.cn、laws.e-gov.go.jp、law.go.kr、sso.agc.gov.sg）に従い、本プロジェクトは条文本文を再ライセンスしません。法域ごとの条件と核查記録は [docs/data-sources.md](docs/data-sources.md) を参照してください。

**シンガポール法令の注記（SSO 利用規約第 13 条の要求、以下英語原文）**
The Singapore legislation is subject to copyright of the Singapore Government and is used/reproduced for the purposes of the relevant material/platform with the permission of the Attorney-General's Chambers of Singapore.
Users of the relevant material/platform may check Singapore Statutes Online for the latest version of the Singapore legislation.

> 日本語要約：シンガポール法令の著作権はシンガポール政府に帰属します。本リポジトリは、シンガポール総検察長室（AGC）の許可を得て、本プロジェクトの目的でこれらの法令を使用・複製しています。利用者は Singapore Statutes Online で法令の最新版を確認できます。

---

<p align="center"><em>知性 · 精度 · オープン設計</em></p>
