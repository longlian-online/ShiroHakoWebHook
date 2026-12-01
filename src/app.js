import { Hono } from 'hono';
import { formatWebhookMessage, SUPPORTED_EVENTS } from './formatter.js';

const app = new Hono();

app.get('/', (c) => {
  return c.json({
    service: 'shirohako-webhook-example',
    endpoint: 'POST /webhook',
    supportedEvents: SUPPORTED_EVENTS,
  });
});

app.post('/webhook', async (c) => {
  let payload;
  try {
    payload = await c.req.json();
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
