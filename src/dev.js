import { serve } from '@hono/node-server';
import app from './app.js';

const port = Number(process.env.PORT || 3000);

serve(
  {
    fetch: (request) => app.fetch(request, process.env),
    port,
  },
  () => {
    console.log(`白箱 Webhook 示例服务已启动: http://127.0.0.1:${port}`);
    console.log(`接收端点: POST http://127.0.0.1:${port}/webhook 或 POST http://127.0.0.1:${port}/webhook/:eventType`);
  }
);
