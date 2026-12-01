import app from '../src/app.js';

/**
 * EdgeOne Makers Node.js 云函数全路径入口（[[default]].js 捕获所有路由）
 * 将平台传入的 Web Standard Request 与环境变量转交给 Hono 处理
 */
export function onRequest(context) {
  return app.fetch(context.request, context.env, context);
}
