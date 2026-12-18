# 微信小程序与统一码配置指南

## 1. 构建小程序

```bash
pnpm --filter @fire-patrol/miniprogram build:weapp
```

使用微信开发者工具导入 `apps/miniprogram` 目录，填入您的小程序 AppID 并上传体验版/正式版。

## 2. 服务端环境变量

在部署 `.env` 中配置：

```env
WECHAT_APP_ID=wx...
WECHAT_APP_SECRET=...
WECHAT_SUBSCRIBE_TEMPLATE_ID=...
```

重启 `fire-patrol` 容器即可开启 `/api/auth/wechat/login` 的 `code2session` 静默换绑与自动登录。

## 3. 「扫普通链接二维码打开小程序」一码通扫配置（无需重贴旧标签）

在小程序管理后台 →「开发管理」→「扫普通链接二维码打开小程序」新增规则：

- **二维码规则前缀**：`https://<你的域名>/q/`
- **测试链接**：`https://<你的域名>/q/FP-A-0012`
- **校验文件**：按微信提示放置校验文件，或在反向代理 Nginx 中将 `/<校验文件名>` 静态放行。
- **小程序路径**：`pages/inspection/index?code=<equipmentCode>`

配置生效后：
- 微信扫任意旧/新器材二维码（内容为 `https://<域名>/q/<code>` 或 `/m/inspection/<code>`）即可直达小程序点检页；
- 手机浏览器扫码访问 `/q/<code>` 自动 302 跳转 `/m/inspection/<code>` 移动 H5 点检页。
