# 部署注意事项

面向自托管 / 生产部署的运维说明：反向代理、客户端 IP 与限流口径。

## 反向代理与客户端 IP

应用默认把 `request.client.host`（直连对端）当作客户端 IP。部署在 Nginx / Caddy
等反向代理之后时，所有请求的直连对端都是代理本身，限流会退化成「全站点共用一个
桶」。因此需要让代理补上 `X-Forwarded-For`，并在 `TRUSTED_PROXIES` 中登记代理地址。

Nginx：

```nginx
location / {
    proxy_pass http://127.0.0.1:8000;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_set_header Host $host;
}
```

Caddy：

```caddyfile
reverse_proxy 127.0.0.1:8000
```

Caddy 的 `reverse_proxy` 默认就会追加 `X-Forwarded-For`。

设置环境变量（注意：**只有**直连对端命中该列表时才采信 `X-Forwarded-For`，否则整头
忽略，防止外部伪造来源绕过限流）：

```bash
TRUSTED_PROXIES=["127.0.0.1"]
```

`TRUSTED_PROXIES` 是 JSON 数组。多个代理跳时取 `X-Forwarded-For` 的**最右一项**
（最靠近本机的那一跳）。若代理地址会变化（容器网络、云负载均衡），应把它设为
负载均衡器的固定出口地址，或直接改用 Redis 计数（见下）。

## 限流口径

限流分三档，阈值可用环境变量覆盖：

| 桶 | 覆盖路径 | 默认阈值（每分钟） | 环境变量 |
| --- | --- | --- | --- |
| heavy | `/api/ask`、`/api/opinion`、`/api/consult/graph`、`/api/trial/*`、`/api/multimodal/*`、`/api/contract/*` | 20 | `RATE_LIMIT_HEAVY_PER_MINUTE` |
| feedback | `/api/feedback` | 10 | `RATE_LIMIT_FEEDBACK_PER_MINUTE` |
| general | 其余接口 | 120 | `RATE_LIMIT_GENERAL_PER_MINUTE` |
| 豁免 | `/api/health` | 不限 | — |

- 计数窗口为 60 秒固定窗口，按 `(桶, 客户端 IP, 窗口)` 计数。
- 超阈值返回 `429` 并带 `Retry-After`（秒）。
- 可用 `RATE_LIMIT_ENABLED=false` 完全关闭限流（默认开启）。

## ⚠️ 仅单 worker 有效

计数保存在**进程内存**中，因此上述阈值只在**单 worker**部署下成立：

```bash
uvicorn app.main:app --workers 1
```

若使用 `--workers N`（N>1）或多副本 / 多机部署，每个进程各算各的，实际总阈值会被
放大 N 倍，无法形成统一限流。此时应改用外部共享存储（Redis）：

- 保留分桶与阈值配置，把 `core/rate_limit.py` 的内存字典换成 Redis `INCR` +
  `EXPIRE`（或令牌桶），键仍为 `(bucket, ip, window)`。
- 反向代理层（Nginx `limit_req`、Caddy 速率限制、云 WAF）也可分担第一层粗粒度限流，
  但同样要注意客户端 IP 必须是真实来源（依赖上面的 `X-Forwarded-For` 配置）。

内存表有清理逻辑（过期窗口定期清扫 + 条数上限兜底），不会无限增长；单 worker 场景
无需额外运维。

## docker-compose 部署

**full profile 必填口令**：`docker compose --profile full up` 前必须在 `.env`（或环境）中显式设置
`NEO4J_PASSWORD` / `MINIO_ACCESS_KEY` / `MINIO_SECRET_KEY`。compose 里由 `secrets-check` 前置服务
（`profiles: ["full"]`）统一校验，缺任一即非零退出；minio / neo4j / milvus 通过
`depends_on: service_completed_successfully` 等它通过后再启动。
不带 `--profile full` 的 minimal 栈不含该服务、也不做校验，可照常启动。
（之所以不用 `${VAR:?}`：compose 变量插值是全局的，会让 minimal 栈也被卡住。）

**端口只绑本机**：compose 中所有发布端口都带 `127.0.0.1:` 前缀（redis 6379、backend 8000、
frontend 3000、minio 9000/9001、milvus 19530/9091、neo4j 7474/7687）。公网访问由 Nginx/Caddy
在 80/443 终止并反向代理到这些本机端口；不要把 compose 端口改成 `0.0.0.0` 直接暴露。

**反代请求体上限**：应用层目前只按 `Content-Length` 拦请求体（缺失该头的分块请求无法在应用层兜底），
因此 Nginx/Caddy 必须设置 `client_max_body_size 16m;`（与应用的 `max_request_bytes` 对齐），
否则大请求会被反代先行截断。同时反代必须设置 `X-Forwarded-For`（见上「反向代理与客户端 IP」）。

## 其他部署相关环境变量

- `CORS_ORIGINS`：JSON 数组，前端来源白名单（默认仅本地 3000 端口）。
- `LEX_MILVUS_URI`：向量库地址；默认使用本地文件库。
- `HF_HOME` / `HF_HUB_OFFLINE`：模型缓存目录与离线开关，详见后端 `main.py` 顶部说明。
