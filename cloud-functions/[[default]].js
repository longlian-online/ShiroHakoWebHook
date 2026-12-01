import { getRequestListener } from '@hono/node-server';
import app from '../src/app.js';

/**
 * EdgeOne Makers Node.js 云函数全路径入口（[[default]].js）
 * 部署构建器期望 export default 一个标准的 Node.js (req, res) 请求处理函数（与 Express 一致），
 * 因此使用 @hono/node-server 的 getRequestListener 将 Hono 适配为 Node.js (req, res) handler
 */
export default getRequestListener(app.fetch);
