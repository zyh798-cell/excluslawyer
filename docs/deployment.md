# 部署注意事项

面向自托管 / 生产部署的运维说明：反向代理、客户端 IP 与限流口径、compose 生产环境变量、上线冒烟清单。

## 反向代理与客户端 IP

应用默认把 `request.client.host`（直连对端）当作客户端 IP。部署在 Nginx / Caddy
等反向代理之后时，所有请求的直连对端都是代理本身，限流会退化成「全站点共用一个
桶」。因此需要让代理补上 `X-Forwarded-For`，并在 `TRUSTED_PROXIES` 中登记代理地址。

### Nginx 生产样例

```nginx
server {
    listen 443 ssl http2;
    server_name example.com;

    # 与应用的 max_request_bytes 对齐（16 MiB）。超出的请求由反代以 413 直接兜底拒绝，
    # 不会等到应用层才发现 —— 应用层只按 Content-Length 拦，缺失该头的分块请求拦不住。
    client_max_body_size 16m;

    # ---- 后端 API（FastAPI / uvicorn，compose 发布在 127.0.0.1:8000）----
    location /api/ {
        proxy_pass http://127.0.0.1:8000;

        proxy_set_header Host              $host;
        proxy_set_header X-Real-IP         $remote_addr;
        proxy_set_header X-Forwarded-For   $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;

        # SSE（/api/trial/graph/stream 等）必须关闭缓冲，否则事件被攒住、前端看不到实时进度
        proxy_buffering off;
        proxy_cache off;
        proxy_http_version 1.1;
        proxy_set_header Connection "";

        # 长任务（庭审流式、意见书生成）单请求可能远超默认 60s
        proxy_read_timeout 300s;
        proxy_send_timeout 300s;
    }

    # ---- 前端（Next.js，compose 发布在 127.0.0.1:3000）----
    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_set_header Host              $host;
        proxy_set_header X-Forwarded-For   $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_buffering off;
    }
}
```

### Caddy 生产样例

```caddyfile
example.com {
    # 与应用的 max_request_bytes 对齐；超出由反代以 413 兜底拒绝
    request_body {
        max_size 16MB
    }

    # 后端 API
    handle /api/* {
        reverse_proxy 127.0.0.1:8000
    }

    # 前端
    handle {
        reverse_proxy 127.0.0.1:3000
    }
}
```

Caddy 的 `reverse_proxy` 默认就追加 `X-Forwarded-For` / `X-Forwarded-Proto`，并对流式
响应按到达顺序 flush（SSE 不需要额外配置）。Nginx 则必须显式写 `proxy_buffering off`，
否则 `/api/trial/graph/stream` 的事件会被攒住。

### 登记代理地址

```bash
TRUSTED_PROXIES=["127.0.0.1"]
```

`TRUSTED_PROXIES` 是 JSON 数组。**只有**直连对端命中该列表时才采信 `X-Forwarded-For`，
否则整头忽略，防止外部伪造来源绕过限流。多个代理跳时取 `X-Forwarded-For` 的**最右一项**
（最靠近本机的那一跳）。

**注意这个值在容器里通常不是 `127.0.0.1`**，见下节「compose 生产环境变量」。

## compose 生产环境变量

`docker-compose.yml` 已把常用变量透传给 backend，默认值保持本地开发口径，生产按需覆盖：

| 变量 | 默认值 | 说明 |
| --- | --- | --- |
| `CORS_ORIGINS` | `["http://localhost:3000","http://127.0.0.1:3000"]` | JSON 数组。**必须包含浏览器访问的完整 Origin**（含协议与端口，如 `["https://example.com"]`），漏了会直接 CORS 预检失败 |
| `NEXT_PUBLIC_API_BASE` | `http://localhost:8000` | **构建时变量**（Next.js 内联进产物）。修改后必须重新 `docker compose build frontend`，只改运行期 environment 无效。填浏览器可达入口，如 `https://api.example.com` |
| `TRUSTED_PROXIES` | `[]` | JSON 数组，见下 |
| `LLM_BASE_URL` / `LLM_API_KEY` / `LLM_MODEL` | 空 / 空 / `Qwen2.5-7B-Instruct` | 服务端演示模式；BYOK 模式下前端直连，这些可留空 |
| `RATE_LIMIT_ENABLED` | `true` | 设为 `false` 完全关闭限流 |
| `RATE_LIMIT_GENERAL_PER_MINUTE` | `120` | 通用桶 |
| `RATE_LIMIT_HEAVY_PER_MINUTE` | `20` | 重桶（`/api/ask`、`/api/opinion`、庭审等） |
| `RATE_LIMIT_FEEDBACK_PER_MINUTE` | `10` | 反馈桶 |
| `TOP_K` | `5` | 检索返回条数 |
| `TRIAL_SESSION_TTL_HOURS` | `168` | 庭审会话快照保留时长（小时） |

**两个 list 型变量必须是合法 JSON 字符串**，不要留空串 —— pydantic 解析空串会直接报错退出。
`docker compose config` 会把它们渲染成带引号的 JSON，可以直接拿来做校验。

### TRUSTED_PROXIES 在容器里填什么

宿主机反代（Nginx/Caddy）转发到 compose 发布端口（`127.0.0.1:8000`）时，**容器内看到的
直连 peer 通常是 compose 网关 IP**（形如 `172.x.0.1`），**不是 `127.0.0.1`** ——
`127.0.0.1` 是容器自己的回环地址。

实际地址以启动后的请求观测或 `docker network inspect` 为准：

```bash
docker network inspect excluslawyer_default \
  --format '{{range .IPAM.Config}}{{.Gateway}}{{"\n"}}{{end}}'
```

- **compose + 宿主机反代**：填上面查到的网关 IP，如 `TRUSTED_PROXIES=["172.30.0.1"]`。
- **裸机 uvicorn + 本机反代**（不走 compose）：才用 `TRUSTED_PROXIES=["127.0.0.1"]`。

填错（比如容器里填 `127.0.0.1`）不会报错，只会**静默失效**：`X-Forwarded-For` 被整头忽略，
所有限流计数都按代理 IP 算 → 退化成全站共享代理桶。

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

**反代请求体上限**：应用层只按 `Content-Length` 拦请求体（缺失该头的分块请求无法在应用层兜底），
因此 Nginx/Caddy 必须设置 `client_max_body_size 16m;`（与应用的 `max_request_bytes` 对齐）——
超出的请求**由反代以 413 直接兜底拒绝**。同时反代必须设置 `X-Forwarded-For`（见上
「反向代理与客户端 IP」）。

## 上线冒烟清单

部署完成后逐项确认，全部通过才算上线：

| # | 检查项 | 期望 |
| --- | --- | --- |
| 1 | `GET /api/health` | `200`，且 `vector_count` = **7147**（不是 0 —— 为 0 说明向量库没加载或降级了） |
| 2 | 生产 Origin 的 CORS 预检 | 带 `Origin: https://你的域名` 请求 `/api/health`，响应含 `access-control-allow-origin: https://你的域名`（不是 `*`，也不是缺失） |
| 3 | 限流 | 连续超阈值请求返回 `429` 且带 `Retry-After`（秒） |
| 4 | 反馈接口 | `POST /api/feedback` 只回 `{"ok": true}`，**不回显**落盘内容 |
| 5 | 流式不被缓冲 | `GET /api/trial/graph/stream` 事件逐条到达，不是最后一次性返回（Nginx 需 `proxy_buffering off`） |
| 6 | 端口绑定 | `ss -lntp` / `netstat` 确认 8000、3000 等只监听 `127.0.0.1`，不是 `0.0.0.0` |

## 其他部署相关环境变量

- `LEX_MILVUS_URI`：向量库地址；默认使用本地文件库。
- `HF_HOME` / `HF_HUB_OFFLINE`：模型缓存目录与离线开关，详见后端 `main.py` 顶部说明。
