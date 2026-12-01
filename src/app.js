import { Hono } from 'hono';
import { formatWebhookMessage, SUPPORTED_EVENTS } from './formatter.js';
import { verifyWebhookSignature } from './signature.js';

const app = new Hono();

app.get('/', (c) => {
  return c.json({
    service: 'shirohako-webhook-example',
    framework: 'Hono',
    docs: 'https://app.shirohako.cn/docs/webhook',
    endpoints: {
      health: 'GET /health',
      unifiedWebhook: 'POST /webhook',
      eventWebhook: 'POST /webhook/:eventType',
    },
    supportedEvents: SUPPORTED_EVENTS,
  });
});

app.get('/health', (c) => {
  return c.json({ ok: true });
});

async function handleWebhook(c, routeEventType) {
  const rawBody = await c.req.text();
  const headerEvent = c.req.header('X-Longlian-Event');
  const deliveryId = c.req.header('X-Longlian-Delivery');
  const timestamp = c.req.header('X-Longlian-Timestamp');
  const signature = c.req.header('X-Longlian-Signature');

  const secret = c.env?.SHIROHAKO_WEBHOOK_SECRET;
  if (secret) {
    const toleranceRaw = c.env?.WEBHOOK_TIMESTAMP_TOLERANCE_SEC;
    const toleranceSec = toleranceRaw !== undefined && toleranceRaw !== '' ? Number(toleranceRaw) : 300;
    const verification = verifyWebhookSignature({
      secret,
      timestamp,
      signature,
      rawBody,
      toleranceSec: Number.isFinite(toleranceSec) ? toleranceSec : 300,
    });

    if (!verification.valid) {
      console.warn(`[白箱 Webhook] 验签失败 (${deliveryId || '-'}): ${verification.reason}`);
      return c.json({ ok: false, error: verification.reason }, 401);
    }
  }

  let payload;
  try {
    payload = rawBody ? JSON.parse(rawBody) : {};
  } catch {
    console.warn(`[白箱 Webhook] 请求体不是合法 JSON (${deliveryId || '-'})`);
    return c.json({ ok: false, error: 'Invalid JSON body' }, 400);
  }

  const normalizedRouteEvent = routeEventType === 'ping' ? 'webhook.ping' : routeEventType;
  const eventType = payload.eventType || headerEvent || normalizedRouteEvent || 'unknown';
  const message = formatWebhookMessage(payload, {
    eventTypeOverride: eventType,
    deliveryId,
  });

  console.log(message);

  return c.json({
    ok: true,
    eventId: payload.eventId || null,
    eventType,
    deliveryId: deliveryId || null,
    message,
  });
}

app.post('/webhook', (c) => handleWebhook(c));
app.post('/webhook/:eventType', (c) => handleWebhook(c, c.req.param('eventType')));

export default app;
