const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const ROOT = path.resolve(__dirname, '../..');
const intent = require(path.join(ROOT, 'utils/publish/publish-intent.js'));
const submitProgress = require(path.join(ROOT, 'utils/community-submit-progress.js'));
const OWNER = '7';
const SCOPE = 'square:wire:square:compose';

function storage() {
  const map = Object.create(null);
  return { map, getStorageSync: k => (k in map ? JSON.parse(JSON.stringify(map[k])) : ''),
    setStorageSync: (k, v) => { map[k] = JSON.parse(JSON.stringify(v)); }, removeStorageSync: k => { delete map[k]; } };
}
function bundle(id, body, extra) {
  return { post: Object.assign({ id, authorId: OWNER, version: 0, lifecycle: 'DRAFT', body, audience: 'PUBLIC', postType: 'MOMENT',
    commentPolicy: 'EVERYONE', locationPrecision: 'NONE', safetyLabelsJson: '[]' }, extra || {}),
  media: [], references: [], viewerIsAuthor: true, topicCodes: [], mentions: [] };
}
// 一个最小服务端:新建 → 草稿 → 发布;草稿列表按 cursor 分页、不给 hasMore(同线上)
function server(opts) {
  const calls = [], drafts = (opts && opts.drafts) || [];
  let row = null;
  async function call(p, method, body) {
    calls.push(method + ' ' + p + (body && body.cursor != null ? '?cursor=' + body.cursor : ''));
    if (p === '/guidelines/active') return { id: 3, title: '公约', content_json: JSON.stringify({ rules: [{ title: '友善' }] }) };
    if (p === '/guidelines/ack') return {};
    if (p === '/drafts') {
      const start = body.cursor == null ? 0 : Number(body.cursor);
      const items = drafts.slice(start, start + 10);
      return { items, nextCursor: start + 10 < drafts.length ? start + 10 : null };
    }
    if (p === '/posts' && method === 'POST') { row = bundle(90, body.body, { clientRequestId: body.clientRequestId }); return row; }
    const m = p.match(/^\/posts\/(\d+)(\/publish)?$/);
    if (m && (!row || String(row.post.id) !== m[1])) { const hit = drafts.find(b => String(b.post.id) === m[1]); if (hit) row = JSON.parse(JSON.stringify(hit)); }
    if (m && m[2]) { row.post.lifecycle = 'PUBLISHED'; row.post.version += 1; return {}; }
    if (m) return JSON.parse(JSON.stringify(row));
    throw { code: 500, msg: 'unexpected ' + method + ' ' + p };
  }
  return { calls, call, setRow: r => { row = r; } };
}
function env(wxApi, srv, form) {
  return { app: { getUserID: () => OWNER }, wxApi, task: { owner: OWNER, aborted: false, isCurrent: () => true },
    call: srv.call, modal: async () => {}, requestId: () => 'req-' + Math.random().toString(36).slice(2), uploads: {},
    form, options: { intentScope: 'square:compose' } };
}
function seed(wxApi, patch) {
  const started = intent.begin(wxApi, { scope: SCOPE, memberId: OWNER, payload: ['seed'] });
  assert.ok(intent.saveStage(wxApi, SCOPE, OWNER, started.key, patch));
  return started.key;
}

test('r16 B19:一条被内容安全拒掉的「修改」记录不再挡住新帖', async () => {
  const wxApi = storage(), srv = server();
  seed(wxApi, { input: { id: 82, contents: '敏感修改' }, status: 'rejected', rejectedPhase: 'patch', rejectionCode: 400, wireKey: 'sqOLDEDIT0000000001' });
  const result = await submitProgress(env(wxApi, srv, { contents: '一条全新的帖子', pics: '' }));
  assert.equal(result.post.lifecycle, 'PUBLISHED');
  assert.ok(srv.calls.includes('POST /posts'), '新帖照常创建');
  assert.equal(wxApi.getStorageSync(intent.storageKey(SCOPE, OWNER)), '', '本次确认后进度清掉');
  assert.equal(wxApi.getStorageSync(intent.storageKey(SCOPE + ':previous', OWNER)).input.id, 82, '旧修改记录挪到痕迹位,不静默丢');
});

test('r16 B19:改帖与新帖不再共用一个进度槽', () => {
  const src = fs.readFileSync(path.join(ROOT, 'pages/square/components/cy/post-compose/index.js'), 'utf8');
  assert.match(src, /intentScope: editing \? 'square:compose:edit:' \+ editing : 'square:compose'/);
});

test('r16 Q10:丢回包后同稿重发,草稿列表没有 hasMore 也按 nextCursor 翻到底、按 clientRequestId 认回原草稿', async () => {
  const wxApi = storage();
  const wireKey = 'sqLOSTCREATE0000001';
  const others = Array.from({ length: 12 }, (_, i) => bundle(40 + i, 'x' + i, { clientRequestId: 'other' + i, lifecycle: 'REMOVED' }));
  const mine = bundle(86, '丢了回包的帖子', { clientRequestId: wireKey });
  const srv = server({ drafts: others.concat([mine]) });
  const form = { contents: '丢了回包的帖子', pics: '' };
  seed(wxApi, { input: form, captures: {}, registrations: {}, mediaSelections: {}, wireKey, createdAsNew: true,
    guideline: { id: 3 }, acked: true, createWasSent: true, status: 'unknown', writePhase: 'create',
    createBody: { clientRequestId: wireKey, body: form.contents, postType: 'MOMENT', audience: 'PUBLIC', commentPolicy: 'EVERYONE',
      guidelineVersionId: 3, mediaIds: [], references: [], locationPrecision: 'NONE' } });
  srv.setRow(null);
  const result = await submitProgress(env(wxApi, srv, form));
  assert.deepEqual(srv.calls.filter(c => c.startsWith('GET /drafts')), ['GET /drafts', 'GET /drafts?cursor=10']);
  assert.ok(!srv.calls.includes('POST /posts'), '认回原草稿,不再新建第二条');
  assert.ok(srv.calls.includes('POST /posts/86/publish'));
  assert.equal(result.post.id, 86);
});

test('r16 Q10:旧的未确认新建记录不挡住一条内容不同的新帖', async () => {
  const wxApi = storage(), srv = server();
  seed(wxApi, { input: { contents: '旧帖', pics: '' }, captures: {}, registrations: {}, wireKey: 'sqLOSTCREATE0000002', createdAsNew: true,
    createWasSent: true, status: 'unknown', writePhase: 'create' });
  const result = await submitProgress(env(wxApi, srv, { contents: '另一条新帖', pics: '' }));
  assert.ok(!srv.calls.some(c => c.startsWith('GET /drafts')), '新帖不去确认旧草稿');
  assert.equal(result.post.lifecycle, 'PUBLISHED');
});

test('r16 B13:同一版社区规范只在第一次发帖时弹,换版再弹', async () => {
  const wxApi = storage();
  let modals = 0;
  const run = async (text, guidelineId) => {
    const srv = server();
    const base = srv.call;
    srv.call = async (p, m, b) => p === '/guidelines/active' ? { id: guidelineId, title: '公约', content_json: JSON.stringify({ rules: [{ title: '友善' }] }) } : base(p, m, b);
    const e = env(wxApi, srv, { contents: text, pics: '' });
    e.call = srv.call; e.modal = async () => { modals += 1; };
    await submitProgress(e);
  };
  await run('第一条', 3); assert.equal(modals, 1);
  await run('第二条', 3); assert.equal(modals, 1, '同一版不再弹');
  await run('第三条', 4); assert.equal(modals, 2, '换版再弹');
});
