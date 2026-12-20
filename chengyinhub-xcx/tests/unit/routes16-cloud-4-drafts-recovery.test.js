'use strict';
// routes16 cloud-4 review (2026-12-20): proving tests for the P1 in
// docs/delivery/routes16-1219/cloud-4-app-review.md (F1).
// These tests describe the EXPECTED behaviour and are RED on origin/fix/routes16-1219 at a2ec3e4e8.
//
// Server contract after 751a852ce: GET /api/v1/community/drafts caps limit at 50 (boundedLimit),
// returns { items, hasMore, nextCursor, limit }. The client recovery asks for limit=100 and treats
// any hasMore !== false as "cannot confirm" without following nextCursor.
const test = require('node:test');
const assert = require('node:assert/strict');
const intent = require('../../utils/publish/publish-intent.js');
const submitProgress = require('../../utils/community-submit-progress.js');

const OWNER = '7';
const SCOPE = 'square:wire:square:compose'; // post-compose passes intentScope 'square:compose' for create AND edit
const KEY = 'sqrecovery0123456789abcd';

function memoryWx(seed) {
  const store = Object.assign({}, seed);
  return {
    store,
    getStorageSync: (k) => (Object.prototype.hasOwnProperty.call(store, k) ? JSON.parse(JSON.stringify(store[k])) : ''),
    setStorageSync: (k, v) => { store[k] = JSON.parse(JSON.stringify(v)); },
    removeStorageSync: (k) => { delete store[k]; },
  };
}

const INPUT = { contents: 'hello', pics: '', address: '', longitude: '', latitude: '', data_id: '', data_type: '' };
const CREATE_BODY = { clientRequestId: KEY, body: 'hello', postType: 'MOMENT', audience: 'PUBLIC', commentPolicy: 'EVERYONE',
  guidelineVersionId: 3, mediaIds: [], references: [], locationPrecision: 'NONE' };

// State left behind when POST /posts was sent but its reply was lost (transport failure).
function lostCreateReplyCtx() {
  return { key: KEY, payloadKey: JSON.stringify(INPUT), status: 'unknown', memberId: OWNER, createdAt: Date.now(),
    input: INPUT, captures: {}, registrations: {}, mediaSelections: {}, wireKey: KEY, createdAsNew: true,
    guideline: { id: 3 }, ackBody: { guidelineVersionId: 3, requestId: 'ack-1', scene: 'PUBLISH' }, acked: true,
    createBody: CREATE_BODY, createWasSent: true, writePhase: 'create' };
}

function bundle(post) {
  return { post: Object.assign({ authorId: OWNER, version: 0, body: 'hello', audience: 'PUBLIC', postType: 'MOMENT',
    commentPolicy: 'EVERYONE', locationPrecision: 'NONE', safetyLabelsJson: '[]' }, post),
    media: [], references: [], viewerIsAuthor: true, topicCodes: [], mentions: [] };
}

// 60 drafts (DRAFT/CHECKING/LIMITED/HIDDEN all count after 751a852ce); the lost create landed as id 945 (page 2).
function fakeServer() {
  const rows = [];
  for (let id = 1000; id > 940; id -= 1) rows.push({ id, lifecycle: 'DRAFT', clientRequestId: id === 945 ? KEY : 'other' + id });
  const calls = [];
  async function call(path, method, body) {
    calls.push({ path, method, body: body && JSON.parse(JSON.stringify(body)) });
    if (path === '/drafts' && method === 'GET') {
      const limit = Math.max(1, Math.min(Number(body.limit) || 20, 50)); // CommunityPostServiceImpl.boundedLimit
      const after = rows.filter((r) => body.cursor == null || r.id < Number(body.cursor));
      const page = after.slice(0, limit);
      const hasMore = after.length > limit;
      return { items: page.map(bundle), hasMore, nextCursor: hasMore ? page[page.length - 1].id : null, limit };
    }
    const m = /^\/posts\/(\d+)(\/publish)?$/.exec(path);
    if (m) {
      const row = rows.find((r) => r.id === Number(m[1]));
      if (!row) throw { code: 404, msg: 'not found' };
      if (m[2] && method === 'POST') { row.lifecycle = 'CHECKING'; row.version = 1; return {}; }
      if (method === 'GET') return bundle(row);
    }
    if (path === '/posts' && method === 'POST') return bundle(rows.find((r) => r.clientRequestId === body.clientRequestId));
    throw { code: 418, msg: 'unexpected ' + method + ' ' + path };
  }
  return { call, calls };
}

function env(wxApi, server, form) {
  let n = 0;
  return { wxApi, call: server.call, form, options: { intentScope: 'square:compose' },
    task: { owner: OWNER, aborted: false, isCurrent: () => true },
    modal: async () => {}, requestId: () => 'req-' + (++n), uploads: {},
    app: { getUserID: () => OWNER } };
}

test('F1: lost create reply is recovered when the author has more than 50 drafts (pages with nextCursor)', async () => {
  const wxApi = memoryWx({ [intent.storageKey(SCOPE, OWNER)]: lostCreateReplyCtx() });
  const server = fakeServer();
  let result, error;
  try { result = await submitProgress(env(wxApi, server, Object.assign({ request_id: KEY }, INPUT))); }
  catch (e) { error = e; }
  assert.equal(error, undefined, 'recovery must not dead-end: got ' + JSON.stringify(error));
  assert.equal(result.post.id, 945);
  assert.equal(result.post.lifecycle, 'CHECKING');
  assert.equal(wxApi.getStorageSync(intent.storageKey(SCOPE, OWNER)), '', 'intent is cleared after confirmation');
});

test('F1: a stuck create intent must not block editing a different existing post', async () => {
  const wxApi = memoryWx({ [intent.storageKey(SCOPE, OWNER)]: lostCreateReplyCtx() });
  // Any network call means the edit got past the local intent gate.
  const server = { calls: [], call: async (path) => { throw { code: 418, msg: 'reached ' + path }; } };
  let error;
  try { await submitProgress(env(wxApi, server, { id: '500', contents: 'edited', data_id: '', data_type: '' })); }
  catch (e) { error = e; }
  assert.ok(error && error.code === 418,
    'edit of post 500 is blocked locally by the unrelated create intent: ' + JSON.stringify(error));
});
