# ShiroHako Webhook Example (Hono + EdgeOne Makers)

白箱（[ShiroHako](https://app.shirohako.cn/docs/openapi)）组织级 Webhook 接收示例，基于 **Hono** 实现，支持一键部署到**腾讯云 EdgeOne Makers**。

收到白箱推送的 Webhook 事件后，服务会打印人类可读的中文文案并返回 JSON 响应。

## 目录结构

```text
├── cloud-functions/
│   └── [[default]].js   # EdgeOne Makers Node.js 云函数入口
├── src/
│   ├── app.js           # Hono 应用（GET / 与 POST /webhook）
│   └── formatter.js     # 11 种 Webhook 事件的人类可读文案格式化
├── test/
│   └── webhook.test.js  # 单元测试
└── package.json
```

## 端点与支持的事件

- `GET /`：查看服务信息与支持的事件列表
- `POST /webhook`：接收白箱 Webhook 事件并打印中文文案

已内置格式化文案的 11 种事件：`webhook.ping`、`project.created`、`item.created`、`item.completed`、`task.claimed`、`task.abandoned`、`task.submitted`、`task.unlocked`、`task.rejected`、`member.join_applied`、`deletion.requested`。

## 一键上线到腾讯云 EdgeOne Makers

### 方式一：通过 EdgeOne CLI 一键部署

```bash
npm install
npm install -g edgeone@latest
edgeone login --site china
edgeone makers deploy -n shirohako-webhook
```

### 方式二：在控制台连接 Git 仓库一键部署

在腾讯云 EdgeOne Makers 控制台导入本仓库，平台会自动识别 `package.json` 与 `cloud-functions/[[default]].js` 并完成构建部署。

## 本地调试与测试

```bash
# 使用 EdgeOne CLI 启动本地服务（端口 8088）
edgeone makers dev

# 运行单元测试
npm test
```
