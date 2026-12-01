function formatUser(user, fallback = '未知用户') {
  if (!user) return fallback;
  return user.nickname || user.username || user.userId || fallback;
}

function formatProjectItem(data) {
  const projectTitle = data.project?.title || '未知企划';
  const itemTitle = data.item?.title || '未知项目';
  return `企划「${projectTitle}」- 项目「${itemTitle}」`;
}

const APPLICATION_TYPE_LABELS = {
  register: '邀请码注册',
  join: '登录用户申请加入',
};

const TARGET_TYPE_LABELS = {
  project: '企划',
  item: '项目',
};

// 各事件类型对应的文案格式化函数，参考：https://app.shirohako.cn/docs/webhook
const EVENT_FORMATTERS = {
  'webhook.ping': (payload) => {
    const { data = {} } = payload;
    return `连通性测试成功（endpointId=${data.endpointId || '-'}，message=${data.message || 'pong'}）`;
  },

  'project.created': (payload) => {
    const { data = {} } = payload;
    const typeName = data.projectType?.name || '未分类';
    const creator = formatUser(data.creator || payload.actor);
    return `${creator} 新建了${typeName}企划「${data.title || '未命名'}」（企划 ID：${data.projectId || '-'}）`;
  },

  'item.created': (payload) => {
    const { data = {} } = payload;
    const projectTitle = data.project?.title || '未知企划';
    const templateName = data.taskTemplate?.name || '默认流程';
    const creator = formatUser(data.creator || payload.actor);
    return `${creator} 在企划「${projectTitle}」下新建了项目「${data.title || '未命名'}」（流程模板：${templateName}，项目 ID：${data.itemId || '-'}）`;
  },

  'item.completed': (payload) => {
    const { data = {} } = payload;
    return `${formatProjectItem(data)} 已全部完成（完成时间：${data.completedAt || payload.occurredAt || '-'}）`;
  },

  'task.claimed': (payload) => {
    const { data = {} } = payload;
    const assignee = formatUser(data.assignee || payload.actor);
    return `${assignee} 认领了 ${formatProjectItem(data)} 的「${data.nodeName || '-'}」节点（第 ${data.revision ?? '-'} 版）`;
  },

  'task.abandoned': (payload) => {
    const { data = {} } = payload;
    const prev = formatUser(data.previousAssignee || payload.actor);
    return `${prev} 放弃了 ${formatProjectItem(data)} 的「${data.nodeName || '-'}」节点（第 ${data.revision ?? '-'} 版）`;
  },

  'task.submitted': (payload) => {
    const { data = {} } = payload;
    const actor = formatUser(payload.actor);
    const submitMode = data.isProxySubmit ? '代理提交' : '提交';
    return `${actor} ${submitMode}了 ${formatProjectItem(data)} 的「${data.nodeName || '-'}」节点（第 ${data.revision ?? '-'} 版，提交 ID：${data.submissionId || '-'}）`;
  },

  'task.unlocked': (payload) => {
    const { data = {} } = payload;
    const tasks = Array.isArray(data.tasks) ? data.tasks : [];
    const taskDesc = tasks.length
      ? tasks
          .map((t) => `「${t.nodeName || '-'}」(${t.assignee ? formatUser(t.assignee) : '待认领'})`)
          .join('、')
      : '无';
    return `${formatProjectItem(data)} 解锁了 ${tasks.length} 个新任务：${taskDesc}（解锁时间：${data.unlockedAt || payload.occurredAt || '-'}）`;
  },

  'task.rejected': (payload) => {
    const { data = {} } = payload;
    const actor = formatUser(payload.actor, '审核人');
    const assignee = formatUser(data.assignee);
    const comment = data.reviewComment ? `，驳回意见：「${data.reviewComment}」` : '';
    return `${actor} 驳回了 ${formatProjectItem(data)} 的「${data.nodeName || '-'}」节点（第 ${data.revision ?? '-'} 版，原负责人：${assignee}）${comment}`;
  },

  'member.join_applied': (payload) => {
    const { data = {} } = payload;
    const typeLabel = APPLICATION_TYPE_LABELS[data.applicationType] || data.applicationType || '申请加入';
    return `收到新的加入组织申请（${typeLabel}）：${data.nickname || '-'}（用户名：${data.username || '-'}，申请 ID：${data.applicationId || '-'}）`;
  },

  'deletion.requested': (payload) => {
    const { data = {} } = payload;
    const requester = formatUser(data.requester || payload.actor);
    const targetLabel = TARGET_TYPE_LABELS[data.targetType] || data.targetType || '资源';
    const projectTitle = data.project?.title || '未知企划';
    const reason = data.reason ? `，原因：「${data.reason}」` : '';
    return `${requester} 申请删除${targetLabel}「${data.targetTitle || '-'}」（所属企划：${projectTitle}）${reason}`;
  },
};

export const SUPPORTED_EVENTS = Object.keys(EVENT_FORMATTERS);

/**
 * 将白箱 Webhook 事件体格式化为人类可读的中文文案。
 */
export function formatWebhookMessage(payload, { eventTypeOverride, deliveryId } = {}) {
  const eventType = payload?.eventType || eventTypeOverride || 'unknown';
  const formatter = EVENT_FORMATTERS[eventType];
  const summary = formatter
    ? formatter(payload)
    : `收到事件 ${eventType}（eventId=${payload?.eventId || '-'}，orgId=${payload?.orgId || '-'}）`;

  const time = payload?.occurredAt || new Date().toISOString();
  const meta = [
    `event=${eventType}`,
    payload?.eventId ? `eventId=${payload.eventId}` : null,
    deliveryId ? `deliveryId=${deliveryId}` : null,
  ]
    .filter(Boolean)
    .join(', ');

  return `[白箱 Webhook][${time}] ${summary} (${meta})`;
}
