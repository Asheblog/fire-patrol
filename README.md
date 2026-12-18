# FirePatrol

> 现代化多厂区消防器材扫码点检与隐患闭环管理平台（PostgreSQL 16 + 微信小程序 + 品牌白标 + 1Panel 一键部署）。

[![CI](https://github.com/Asheblog/fire-patrol/actions/workflows/ci.yml/badge.svg)](https://github.com/Asheblog/fire-patrol/actions/workflows/ci.yml)
[![Docker](https://github.com/Asheblog/fire-patrol/actions/workflows/docker-image.yml/badge.svg)](https://github.com/Asheblog/fire-patrol/actions/workflows/docker-image.yml)

## 核心特性

- **多端统一接入**：PC 管理后台（React 19 + Vite + Tailwind v4）+ 移动 H5 应急点检 + 微信小程序（Taro 4 React）。
- **一码通扫（兼容旧标签）**：每台器材二维码统一为 `https://<domain>/q/<equipmentCode>`；微信扫码自动唤起小程序，浏览器扫码自动 302 进入 H5 点检。
- **微信小程序点检**：工号绑定、已绑定账号免密登录、扫码点检、拍照和断网补传。
- **PostgreSQL 16 + Redis 7**：原生 ENUM、JSONB 检查记录、`pg_trgm` 模糊检索与 Redis 会话状态。
- **品牌白标与企业定制**：支持公司 Logo 上传（深色/浅色/Favicon/报告章）、5 套品牌主色实时热切换（CSS Variables，零重新打包）、独立域名、标签打印抬头与迎检合规报告封面。
- **点检模板与隐患闭环**：内置点检预设模板与数值阈值判异、隐患整改与复核、全员免登录隐患上报。

## 仓库结构

```text
fire-patrol/
├── apps/
│   ├── api/            # NestJS 11 + Prisma 6 + PostgreSQL 16 + Redis 7
│   ├── web/            # React 19 管理后台 + /m 移动 H5
│   └── miniprogram/    # Taro 4 微信小程序
├── packages/
│   └── shared/         # 共享枚举、Zod 校验、统一码协议、GB 模板与生命周期计算
├── deploy/             # 1Panel 一键编排、环境变量模板、容器入口脚本
├── docs/               # 1Panel 部署与微信小程序配置指南
├── Dockerfile          # 多架构 (amd64/arm64) 生产镜像
└── .github/workflows/  # CI 与自动构建推送 GHCR 镜像
```

## 1Panel 一键部署（3 步上线）

1. 在 1Panel 服务器创建目录并进入：
   ```bash
   mkdir -p /opt/fire-patrol && cd /opt/fire-patrol
   mkdir -p storage/postgres storage/redis storage/uploads storage/logs
   ```
2. 复制仓库中的 `deploy/1panel-compose.yml` 和 `deploy/1panel.env.example` 到该目录：
   ```bash
   cp 1panel.env.example .env
   ```
3. 编辑 `.env`，设置二维码使用的 **PUBLIC_BASE_URL**，并填写 **PostgreSQL/Redis 密码、JWT_SECRET、JWT_REFRESH_SECRET、INIT_ADMIN_PASSWORD**，然后在 1Panel 或 CLI 启动：
   ```bash
   docker compose --env-file .env -f 1panel-compose.yml up -d
   ```

> 详细说明见 [docs/1panel-deploy.md](docs/1panel-deploy.md)，微信小程序配置见 [docs/miniprogram-setup.md](docs/miniprogram-setup.md)。

## 本地开发

```bash
# 1. 安装依赖（Node.js 22、pnpm 8.15.0）并构建共享包
pnpm install --frozen-lockfile
pnpm --filter @fire-patrol/shared build

# 2. 启动本地 PostgreSQL 16 & Redis 7
docker compose up -d

# 3. 在启动 API 的终端设置本地服务连接，并迁移数据库
export DATABASE_URL='postgresql://firepatrol:firepatrol@127.0.0.1:5432/firepatrol?schema=public'
export REDIS_URL='redis://127.0.0.1:6379/0'
pnpm db:generate
pnpm db:migrate
pnpm --filter @fire-patrol/api start:dev

# 4. 另开一个终端启动前端
pnpm --filter @fire-patrol/web dev
```

在 PowerShell 7 中，用 `$env:变量名 = '值'` 替代 `export`。首次启动前可用 `INIT_ADMIN_USERNAME` 和 `INIT_ADMIN_PASSWORD` 设置管理员；生产部署必须设置专用密码。

v2 首次部署由 Prisma 自动建表。若使用过预览版，旧 H5 离线队列没有账号归属，升级后仍留在原浏览器，但不会分配给任何登录账号或自动上传；请在升级前用原账号核对并补录。

## 许可证

MIT
