import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import test from 'node:test';
import app from '../src/app.js';
import { onRequest } from '../cloud-functions/[[default]].js';

const BASE_PROJECT = {
  id: '2127762282834251777',
  title: '某漫画汉化',
  coverUrl: 'https://cos.example.com/cover.png?sign=abc',
  coverUrlExpireAt: '2026-12-08 21:50:40',
};

const BASE_ITEM = {
  id: '2127762284465836034',
  title: '第 1 话',
};

const BASE_USER = {
  userId: '2127762278082105345',
  nickname: '小王',
};

const EVENT_CASES = [
  {
    eventType: 'webhook.ping',
    path: '/webhook/ping',
    data: { endpointId: '2127762279164235778', message: 'pong' },
    expectedText: '连通性测试成功',
  },
  {
    eventType: 'project.created',
    path: '/webhook',
    data: {
      projectId: BASE_PROJECT.id,
      title: BASE_PROJECT.title,
      projectType: { id: '2127762280141508609', name: '漫画' },
      creator: BASE_USER,
    },
    expectedText: '新建了漫画企划「某漫画汉化」',
  },
  {
    eventType: 'item.created',
    path: '/webhook',
    data: {
      project: BASE_PROJECT,
      itemId: BASE_ITEM.id,
      title: BASE_ITEM.title,
      taskTemplate: { id: '2127762280816791553', name: '漫画标准流程' },
      creator: BASE_USER,
    },
    expectedText: '在企划「某漫画汉化」下新建了项目「第 1 话」',
  },
  {
    eventType: 'item.completed',
    path: '/webhook',
    data: {
      project: BASE_PROJECT,
      item: BASE_ITEM,
      completedAt: '2026-12-01 21:50:37',
    },
    expectedText: '已全部完成',
  },
  {
    eventType: 'task.claimed',
    path: '/webhook/task.claimed',
    data: {
      project: BASE_PROJECT,
      item: BASE_ITEM,
      taskInstanceId: '2127762284889460738',
      nodeName: '翻译',
      revision: 1,
      assignee: BASE_USER,
    },
    expectedText: '小王 认领了 企划「某漫画汉化」- 项目「第 1 话」 的「翻译」节点',
  },
  {
    eventType: 'task.abandoned',
    path: '/webhook',
    data: {
      project: BASE_PROJECT,
      item: BASE_ITEM,
      taskInstanceId: '2127762284889460738',
      nodeName: '翻译',
      revision: 2,
      previousAssignee: BASE_USER,
    },
    expectedText: '小王 放弃了 企划「某漫画汉化」- 项目「第 1 话」 的「翻译」节点',
  },
  {
    eventType: 'task.submitted',
    path: '/webhook',
    data: {
      project: BASE_PROJECT,
      item: BASE_ITEM,
      taskInstanceId: '2127762284889460738',
      nodeName: '翻译',
      revision: 4,
      submissionId: '2127762289192816641',
      isProxySubmit: false,
    },
    expectedText: '小王 提交了 企划「某漫画汉化」- 项目「第 1 话」 的「翻译」节点',
  },
  {
    eventType: 'task.unlocked',
    path: '/webhook',
    data: {
      project: BASE_PROJECT,
      item: BASE_ITEM,
      tasks: [{ taskInstanceId: '2127762284964958210', nodeName: '校对', assignee: null }],
      unlockedAt: '2026-12-01 21:50:36',
    },
    expectedText: '解锁了 1 个新任务：「校对」(待认领)',
  },
  {
    eventType: 'task.rejected',
    path: '/webhook',
    data: {
      project: BASE_PROJECT,
      item: BASE_ITEM,
      taskInstanceId: '2127762284889460738',
      nodeName: '翻译',
      revision: 5,
      assignee: BASE_USER,
      submissionId: '2127762289192816641',
      reviewComment: '请核对第 3 页人名译法',
    },
    expectedText: '驳回意见：「请核对第 3 页人名译法」',
  },
  {
    eventType: 'member.join_applied',
    path: '/webhook',
    data: {
      applicationId: '2127762302371319810',
      applicationType: 'register',
      username: 'new_member',
      nickname: '新成员',
    },
    expectedText: '邀请码注册',
  },
  {
    eventType: 'deletion.requested',
    path: '/webhook',
    data: {
      requestId: '2127762296524460034',
      targetType: 'item',
      targetId: BASE_ITEM.id,
      project: BASE_PROJECT,
      targetTitle: BASE_ITEM.title,
      reason: '重复创建',
      requester: BASE_USER,
    },
    expectedText: '申请删除项目「第 1 话」',
  },
];

test('GET / and GET /health return service metadata', async () => {
  const rootRes = await app.request('/');
  assert.equal(rootRes.status, 200);
  const rootBody = await rootRes.json();
  assert.equal(rootBody.framework, 'Hono');
  assert.equal(rootBody.supportedEvents.length, 11);

  const healthRes = await app.request('/health');
  assert.equal(healthRes.status, 200);
  assert.deepEqual(await healthRes.json(), { ok: true });
});

for (const tc of EVENT_CASES) {
  test(`POST ${tc.path} formats ${tc.eventType}`, async () => {
    const payload = {
      eventId: 'evt_2127762292711837697',
      eventType: tc.eventType,
      occurredAt: '2026-12-01 21:50:37',
      orgId: '2127762278124048386',
      actor: BASE_USER,
      data: tc.data,
    };

    const res = await app.request(tc.path, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Longlian-Event': tc.eventType,
        'X-Longlian-Delivery': 'dlv_001',
      },
      body: JSON.stringify(payload),
    });

    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.ok, true);
    assert.equal(body.eventType, tc.eventType);
    assert.ok(
      body.message.includes(tc.expectedText),
      `Expected "${body.message}" to include "${tc.expectedText}"`
    );
  });
}

test('signature verification accepts valid signature and rejects invalid signature', async () => {
  const secret = 'whsec_test_secret';
  const rawBody = JSON.stringify({
    eventId: 'evt_ping_1',
    eventType: 'webhook.ping',
    occurredAt: '2026-12-01 21:50:37',
    orgId: '2127762278124048386',
    actor: { userId: '2127762278082105345' },
    data: { endpointId: '1', message: 'pong' },
  });
  const timestamp = String(Math.floor(Date.now() / 1000));
  const signature = `sha256=${createHmac('sha256', secret).update(`${timestamp}.${rawBody}`).digest('hex')}`;

  const okRes = await app.fetch(
    new Request('https://example.com/webhook', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Longlian-Timestamp': timestamp,
        'X-Longlian-Signature': signature,
      },
      body: rawBody,
    }),
    { SHIROHAKO_WEBHOOK_SECRET: secret }
  );
  assert.equal(okRes.status, 200);

  const badRes = await app.fetch(
    new Request('https://example.com/webhook', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Longlian-Timestamp': timestamp,
        'X-Longlian-Signature': 'sha256=deadbeef',
      },
      body: rawBody,
    }),
    { SHIROHAKO_WEBHOOK_SECRET: secret }
  );
  assert.equal(badRes.status, 401);
});

test('EdgeOne Makers onRequest entry works with EventContext', async () => {
  const res = await onRequest({
    request: new Request('https://example.com/health'),
    env: {},
  });
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { ok: true });
});
