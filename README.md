# ShiroHako Webhook Example (Go Gin + EdgeOne Makers)

白箱（[ShiroHako](https://app.shirohako.cn/docs/openapi)）组织级 Webhook 接收示例，基于 **Go Gin** 实现，支持一键部署到**腾讯云 EdgeOne Makers**。

收到白箱推送的 Webhook 事件后，服务会校验签名（可选）、打印人类可读的中文文案，并返回 JSON 响应。

## 目录结构

```text
├── cloud-functions/
│   ├── api.go     # Gin 应用（GET /api 与 POST /api/webhook）
│   ├── go.mod     # Go 模块定义
│   └── go.sum     # Go 依赖校验和
└── README.md
```

## 端点与支持的事件

- `GET /api`：查看服务信息与支持的事件列表
- `POST /api/webhook`：接收白箱 Webhook 事件并打印中文文案

已内置格式化文案的 11 种事件：`webhook.ping`、`project.created`、`item.created`、`item.completed`、`task.claimed`、`task.abandoned`、`task.submitted`、`task.unlocked`、`task.rejected`、`member.join_applied`、`deletion.requested`。

### 签名验证（可选）

在 EdgeOne Makers 控制台环境变量中配置 `SHIROHAKO_WEBHOOK_SECRET`（白箱创建端点时生成的 `whsec_...` 密钥），服务会自动校验请求头 `X-Longlian-Timestamp` 与 `X-Longlian-Signature`（`sha256=HMAC-SHA256(secret, "{timestamp}.{rawBody}")`）。未配置时跳过验签。

## 一键上线到腾讯云 EdgeOne Makers

1. 在腾讯云 EdgeOne Makers 控制台导入本 Git 仓库（或使用 `edgeone makers deploy`）。
2. 平台会自动识别 `cloud-functions/api.go` 并完成 Go 云函数构建部署。
3. 在白箱后台「组织管理 -> Webhook」配置接收地址：`https://<你的域名>/api/webhook`。

## 本地调试

```bash
cd cloud-functions && go run api.go
```
