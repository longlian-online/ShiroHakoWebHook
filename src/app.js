import { createHmac, timingSafeEqual } from 'node:crypto';
import { Hono } from 'hono';
import { formatWebhookMessage, SUPPORTED_EVENTS } from './formatter.js';

const app = new Hono();

function verifySignature({ secret, timestamp, signature, rawBody }) {
  if (!timestamp || !signature) return false;

  const expected = `sha256=${createHmac('sha256', secret).update(`${timestamp}.${rawBody}`).digest('hex')}`;
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(signature.trim(), 'utf8');
  return a.length === b.length && timingSafeEqual(a, b);
}

app.get('/', (c) => {
  return c.json({
    service: 'shirohako-webhook-example',
    endpoint: 'POST /webhook',
    supportedEvents: SUPPORTED_EVENTS,
  });
});

app.post('/webhook', async (c) => {
  const rawBody = await c.req.text();
  const secret = c.env?.SHIROHAKO_WEBHOOK_SECRET;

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

  const headerEvent = c.req.header('X-Longlian-Event');
  const deliveryId = c.req.header('X-Longlian-Delivery');
  const eventType = payload?.eventType || headerEvent || 'unknown';
  const message = formatWebhookMessage(payload, {
    eventTypeOverride: eventType,
    deliveryId,
  });

  console.log(message);

  return c.json({
    ok: true,
    eventId: payload?.eventId || null,
    eventType,
    deliveryId: deliveryId || null,
    message,
  });
});

export default app;
