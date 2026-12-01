# ShiroHako Webhook Example (Hono + EdgeOne Makers)

白箱（[ShiroHako](https://app.shirohako.cn/docs/openapi)）组织级 Webhook 接收示例，基于 **Hono** 实现，支持一键部署到**腾讯云 EdgeOne Makers**。

收到白箱推送的各 Webhook 事件后，服务会在控制台打印人类可读的中文文案，并返回 JSON 响应。

## 目录结构

```text
├── cloud-functions/
│   └── [[default]].js   # EdgeOne Makers Node.js 云函数全路径入口
├── src/
│   ├── app.js           # Hono 应用（路由、验签、日志输出）
│   ├── formatter.js     # 11 种 Webhook 事件的人类可读文案格式化
│   ├── signature.js     # X-Longlian-Signature (HMAC-SHA256) 验签
│   └── dev.js           # 本地 Node.js 开发服务器
├── test/
│   └── webhook.test.js  # 单元测试（覆盖所有事件与验签逻辑）
├── .env.example
└── package.json
```

## 支持的端点与事件

- `GET /`：查看服务信息、端点列表与支持的事件类型
- `GET /health`：健康检查
- `POST /webhook`：统一接收所有白箱 Webhook 事件（推荐配置为订阅 `*` 的端点 URL）
- `POST /webhook/:eventType`：按事件类型接收（如 `/webhook/task.submitted`、`/webhook/ping`）

已内置格式化文案的全部 11 种白箱 Webhook 事件：

| 事件类型 | 说明 |
| --- | --- |
| `webhook.ping` | 端点连通性测试 |
| `project.created` | 新建企划 |
| `item.created` | 新建项目 |
| `item.completed` | 项目完成 |
| `task.claimed` | 认领任务 |
| `task.abandoned` | 放弃任务 |
| `task.submitted` | 提交任务（含代理提交） |
| `task.unlocked` | 解锁下一阶段任务 |
| `task.rejected` | 驳回任务 |
| `member.join_applied` | 申请加入组织 |
| `deletion.requested` | 申请删除企划或项目 |

## 一键上线到腾讯云 EdgeOne Makers

### 方式一：通过 EdgeOne CLI 一键部署

```bash
# 1. 安装依赖
npm install

# 2. 全局安装 EdgeOne CLI（需 >= 1.6.0）
npm install -g edgeone@latest

# 3. 登录（国内站选 china，国际站选 global）
edgeone login --site china

# 4. 一键部署到 EdgeOne Makers
edgeone makers deploy -n shirohako-webhook
```

### 方式二：在控制台连接 Git 仓库一键部署

在腾讯云 EdgeOne Makers 控制台导入本仓库，平台会自动识别 `package.json` 与 `cloud-functions/[[default]].js` 并完成构建部署。

### 可选：开启签名校验

在 EdgeOne Makers 控制台的环境变量中配置 `SHIROHAKO_WEBHOOK_SECRET`（白箱创建 Webhook 端点时生成的 `whsec_...` 密钥），服务会自动校验请求头中的 `X-Longlian-Timestamp` 与 `X-Longlian-Signature`。未配置时默认跳过验签，方便快速调试。

## 本地开发与测试

```bash
# 启动本地开发服务（默认端口 3000）
npm run dev

# 或使用 EdgeOne CLI 本地模拟环境（端口 8088）
edgeone makers dev

# 运行自动化测试
npm test
```

使用 `curl` 模拟白箱推送一条 `task.submitted` 事件：

```bash
curl -X POST http://127.0.0.1:3000/webhook \
  -H "Content-Type: application/json" \
  -H "X-Longlian-Event: task.submitted" \
  -H "X-Longlian-Delivery: dlv_test_001" \
  -d '{
    "eventId": "evt_2127762292711837697",
    "eventType": "task.submitted",
    "occurredAt": "2026-12-01 21:50:37",
    "orgId": "2127762278124048386",
    "actor": { "userId": "2127762278082105345", "nickname": "小王" },
    "data": {
      "project": { "id": "2127762282834251777", "title": "某漫画汉化" },
      "item": { "id": "2127762284465836034", "title": "第 1 话" },
      "taskInstanceId": "2127762284889460738",
      "nodeName": "翻译",
      "revision": 4,
      "submissionId": "2127762289192816641",
      "isProxySubmit": false
    }
  }'
```
