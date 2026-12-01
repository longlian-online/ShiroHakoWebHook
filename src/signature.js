import { createHmac, timingSafeEqual } from 'node:crypto';

/**
 * 校验白箱 Webhook 请求签名（X-Longlian-Signature）。
 * 签名算法：sha256= + lowercase HMAC-SHA256(secret, `${timestamp}.${rawBody}`)
 */
export function verifyWebhookSignature({
  secret,
  timestamp,
  signature,
  rawBody,
  toleranceSec = 300,
  nowSec = Math.floor(Date.now() / 1000),
}) {
  if (!timestamp || !signature) {
    return { valid: false, reason: '缺少 X-Longlian-Timestamp 或 X-Longlian-Signature 请求头' };
  }

  const ts = Number(timestamp);
  if (!Number.isInteger(ts) || ts <= 0) {
    return { valid: false, reason: 'X-Longlian-Timestamp 格式无效' };
  }

  if (toleranceSec > 0 && Math.abs(nowSec - ts) > toleranceSec) {
    return { valid: false, reason: '请求时间戳超出允许偏差范围，可能为重放请求' };
  }

  const expected = `sha256=${createHmac('sha256', secret).update(`${timestamp}.${rawBody}`).digest('hex')}`;
  const expectedBuf = Buffer.from(expected, 'utf8');
  const actualBuf = Buffer.from(signature.trim(), 'utf8');

  if (expectedBuf.length !== actualBuf.length || !timingSafeEqual(expectedBuf, actualBuf)) {
    return { valid: false, reason: '签名校验不通过' };
  }

  return { valid: true };
}
