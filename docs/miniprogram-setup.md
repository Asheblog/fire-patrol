# 微信小程序与统一码配置指南

## 1. 构建小程序

先在 `apps/miniprogram/.env.local` 设置部署后的 HTTPS API 地址和小程序 AppID：

```dotenv
TARO_APP_API_BASE=https://firepatrol.example.com
TARO_APP_ID=wx...
```

在微信公众平台将 API 的 HTTPS 域名加入 request 和 uploadFile 合法域名，再执行：

```bash
pnpm --filter @fire-patrol/shared build
pnpm miniprogram:build:weapp
```

使用微信开发者工具导入 `apps/miniprogram/dist` 目录（包含构建后的项目配置和 AppID），测试登录、相机和上传后，再提交体验版或正式版。

若使用过预览版，请在升级前核对并补录未同步的点检。预览版的离线记录没有账号归属，升级后保留在设备上，不会自动分配给任何账号或上传。

## 2. 开启工号绑定

在部署的 `.env` 中填写 `WECHAT_APP_ID` 和 `WECHAT_APP_SECRET`，然后用 Compose 重新创建应用容器。用户首次使用时用工号和密码绑定，之后可直接用微信登录。

## 3. 让扫码直达点检页

在微信公众平台的「扫普通链接二维码打开小程序」中新增规则：

- **二维码规则前缀**：部署域名下的 `/q/`。
- **测试链接**：一条已登记器材的实际二维码链接。
- **校验文件**：按微信提示，将校验文件交给反向代理静态托管。
- **小程序路径**：`pages/inspection/index`。微信在 `q` 参数中传入二维码原始链接。

旧贴纸仍使用 `/inspection/` 前缀时，可为旧前缀另建微信规则。用普通浏览器扫 `/q/<code>` 时，服务会跳转到 `/m/inspection/<code>` 移动点检页。
