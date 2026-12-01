import { createHmac, timingSafeEqual } from 'node:crypto';
import { Hono } from 'hono';
import { formatWebhookMessage, SUPPORTED_EVENTS } from './formatter.js';

const app = new Hono();

/**
 * 校验白箱 Webhook 请求签名（X-Longlian-Signature）
 * 算法：sha256= + lowercase HMAC-SHA256(secret, "{timestamp}.{rawBody}")
 * 注意：必须使用原始请求体字符串 rawBody，不能先 JSON.parse 再序列化
 */
function verifySignature({ secret, timestamp, signature, rawBody }) {
  if (!timestamp || !signature) return false;

  const expected = `sha256=${createHmac('sha256', secret).update(`${timestamp}.${rawBody}`).digest('hex')}`;
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(signature.trim(), 'utf8');
  return a.length === b.length && timingSafeEqual(a, b);
}

// 服务概览，方便在浏览器或健康检查时确认服务已启动
app.get('/', (c) => {
  return c.json({
    service: 'shirohako-webhook-example',
    endpoint: 'POST /webhook',
    supportedEvents: SUPPORTED_EVENTS,
  });
});

// 白箱 Webhook 统一接收端点
app.post('/webhook', async (c) => {
  // 先读取原始文本请求体，以便后续进行签名校验
  const rawBody = await c.req.text();
  const secret = c.env?.SHIROHAKO_WEBHOOK_SECRET || process.env.SHIROHAKO_WEBHOOK_SECRET;

  // 若在环境变量中配置了密钥（whsec_...），则强制校验签名；未配置时跳过，方便本地或初次调试
  if (secret) {
    const valid = verifySignature({
      secret,
      timestamp: c.req.header('X-Longlian-Timestamp'),
      signature: c.req.header('X-Longlian-Signature'),
      rawBody,
    });
    if (!valid) {
      return c.json({ ok: false, error: 'Invalid signature' }, 401);
    }
  }

  let payload;
  try {
    payload = JSON.parse(rawBody);
  } catch {
    return c.json({ ok: false, error: 'Invalid JSON body' }, 400);
  }

  // 优先读取请求体中的 eventType，其次读取请求头 X-Longlian-Event
  const headerEvent = c.req.header('X-Longlian-Event');
  const deliveryId = c.req.header('X-Longlian-Delivery');
  const eventType = payload?.eventType || headerEvent || 'unknown';

  const message = formatWebhookMessage(payload, {
    eventTypeOverride: eventType,
    deliveryId,
  });

  // 打印人类可读的中文文案到控制台（可在 EdgeOne Makers 函数日志中查看）
  console.log(message);

  // 返回 2xx 告知白箱投递成功，同时在响应中附带格式化后的文案
  return c.json({
    ok: true,
    eventId: payload?.eventId || null,
    eventType,
    deliveryId: deliveryId || null,
    message,
  });
});

export default app;
