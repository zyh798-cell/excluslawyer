"""全局配置：环境变量驱动，数据层字段全部多法域可配，不写死中国法。"""

from pathlib import Path

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    # ---- 向量与检索 ----
    embedder: str = "auto"  # auto | bge_m3 | hash
    reranker: str = "auto"  # auto | bge_reranker | none
    vector_store: str = "auto"  # auto | milvus_lite | milvus | numpy
    # Milvus 库地址（Milvus Lite 为本地 .db 路径 / Standalone 为 http(s)://host:19530）。
    #
    # ⚠️ 环境变量名必须是 LEX_MILVUS_URI，**不能**是 MILVUS_URI：
    # pymilvus 在 import 时会自己执行 load_dotenv()，把 .env 的键写进 os.environ；
    # 而 Windows 的 os.environ 键名大小写不敏感 —— .env 里写 `milvus_uri=` 落进
    # os.environ 后即等价于 `MILVUS_URI=`，pymilvus 随即把它当「服务器地址」解析，
    # 本地 db 路径触发 ConnectionConfigException("Illegal uri") → import pymilvus 整体失败
    # → 应用静默降级 Numpy（仍返 200，检索质量断崖）。
    # 因此项目侧统一用隔离名 LEX_MILVUS_URI，.env / .env.example / docker-compose 同步。
    milvus_uri: str = Field(
        default="./data/milvus_lite.db",
        validation_alias="LEX_MILVUS_URI",
        description="Milvus 库地址；环境变量名固定为 LEX_MILVUS_URI（避开 pymilvus 的 MILVUS_URI）",
    )
    collection_name: str = "lex_statutes"
    top_k: int = 5

    # ---- LLM（服务端演示模式；BYOK 模式下前端直连，不读这些）----
    llm_base_url: str = ""
    llm_api_key: str = ""
    llm_model: str = "Qwen2.5-7B-Instruct"

    # ---- 校验与降级 ----
    nli_threshold: float = 0.35

    # ---- 上传与请求体上限（P0 加固）----
    # 单张图片上传上限；请求体整体上限（JSON/表单共用，含 multipart 包装开销）
    max_upload_bytes: int = 10 * 1024 * 1024
    max_request_bytes: int = 16 * 1024 * 1024
    # 多模态接口只接受位图图片；OCR 走文本，不接受 PDF（PDF 走 /api/contract/scan）
    allowed_image_types: list[str] = ["image/png", "image/jpeg", "image/webp"]

    # ---- 分层限流（P0 加固）----
    rate_limit_enabled: bool = True
    rate_limit_general_per_minute: int = 120
    rate_limit_heavy_per_minute: int = 20
    rate_limit_feedback_per_minute: int = 10
    # 仅当直连 peer 命中该列表时才采信 X-Forwarded-For；为空 = 完全不信任该头
    trusted_proxies: list[str] = []

    # ---- 反馈落盘上限（P0 加固）----
    # 单条反馈序列化后的字节上限；超出直接 413，不落盘
    feedback_max_bytes: int = 64 * 1024
    # feedback.jsonl 超过该体积即轮转（保留 .1/.2/.3 三个备份）
    feedback_max_file_bytes: int = 5 * 1024 * 1024

    # ---- 数据 ----
    data_dir: Path = Path("./data")
    auto_ingest: bool = True
    # 模拟法庭会话快照保留时长（小时）；过期即从磁盘清理
    trial_session_ttl_hours: int = 168

    # ---- 可选基础设施 ----
    redis_url: str = "redis://localhost:6379/0"
    neo4j_uri: str = "bolt://localhost:7687"
    neo4j_user: str = "neo4j"
    # 占位符：本地开发可自行设置；生产部署必须改为强密码，不要沿用默认值
    neo4j_password: str = "your-neo4j-password"

    # CORS：本地开发前端
    cors_origins: list[str] = ["http://localhost:3000", "http://127.0.0.1:3000"]

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")


settings = Settings()
