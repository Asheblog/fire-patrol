# 1Panel + Docker Compose 一键部署指南

## 一、前置说明

推送 `main` 分支后，GitHub Actions 会自动构建并推送多架构镜像（`linux/amd64` / `linux/arm64`）至 GHCR：
`ghcr.io/asheblog/fire-patrol:latest`。

> 若 1Panel 拉取 GHCR 镜像提示无权限，请将 GitHub 仓库下的 Package `fire-patrol` 可见性设为 `Public`，或在服务器执行 `docker login ghcr.io`。

## 二、目录准备

在服务器执行：

```bash
mkdir -p /opt/fire-patrol/storage/{postgres,redis,uploads,logs}
cd /opt/fire-patrol
```

将仓库的 `deploy/1panel-compose.yml` 复制为 `1panel-compose.yml`，将 `deploy/1panel.env.example` 复制为 `.env`。

## 三、必改环境变量（`.env`）

| 变量 | 说明 | 示例 |
| :--- | :--- | :--- |
| `APP_IMAGE` | GHCR 镜像地址 | `ghcr.io/asheblog/fire-patrol:latest` |
| `APP_PORT` | 宿主机映射端口 | `3001` |
| `PUBLIC_BASE_URL` | 对外域名（用于统一码 `/q/<code>` 生成） | `https://fire.yourcorp.com` |
| `POSTGRES_PASSWORD` | PostgreSQL 密码 | 随机强密码 |
| `REDIS_PASSWORD` | Redis 密码 | 随机强密码 |
| `JWT_SECRET` | Access Token 签名密钥（≥32位） | `openssl rand -hex 32` |
| `JWT_REFRESH_SECRET` | Refresh Token 签名密钥（≥32位） | `openssl rand -hex 32` |
| `INIT_ADMIN_USERNAME` | 首次创建的超级管理员账号 | `admin` |
| `INIT_ADMIN_PASSWORD` | 首次创建的超级管理员密码 | 自定义强密码 |
| `INIT_BRAND_NAME` / `INIT_BRAND_SHORT_NAME` | 初始品牌名/企业简称 | `示例科技` |
| `SEED_DEMO_DATA` | 首次建库是否生成示例厂区与 2 台器材 | `true` / `false` |

示例数据默认关闭。数据库与 Redis 密码直接填写原值，无需手动做 URL 编码；包含 `$` 时，请用单引号包住密码，避免 Compose 把它当作变量。

## 四、一键启动与校验

```bash
docker compose --env-file .env -f 1panel-compose.yml up -d
docker compose --env-file .env -f 1panel-compose.yml logs -f --tail=100 fire-patrol
```

健康检查：
```bash
curl http://127.0.0.1:3001/status
# 预期返回 {"ok":true,"service":"fire-patrol-api","version":"2.0.0","db":"ok","cache":"redis"}
```

访问 `http://<服务器IP>:3001`，使用 `.env` 中的 `INIT_ADMIN_USERNAME` / `INIT_ADMIN_PASSWORD` 登录。登录后进入「品牌白标与配置」上传公司 Logo 与自定义主色，全端立即生效。

首次正式部署不会创建示例厂区。请先用超级管理员账号调用 `POST /api/factories`，提交厂区 `code` 和 `name`；随后可在管理后台为该厂区登记器材和分配用户。公开隐患上报使用同一个厂区编码。

## 五、升级与备份

- **升级**：拉取最新镜像并重建容器（数据全部在 `./storage/` 持久化目录中，不会丢失）：
  ```bash
  docker compose --env-file .env -f 1panel-compose.yml pull
  docker compose --env-file .env -f 1panel-compose.yml up -d
  ```
- **备份**：用 `pg_dump` 导出数据库，同时备份 `storage/uploads` 和 `.env`。不要直接复制运行中的 PostgreSQL 数据目录；妥善保管包含凭据的 `.env`。
