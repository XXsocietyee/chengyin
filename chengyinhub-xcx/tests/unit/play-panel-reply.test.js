'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createRequire } = require('node:module');
const { compileFunction } = require('node:vm');
const { readFileSync } = require('node:fs');
const tick = () => new Promise(resolve => setImmediate(resolve));

// 在独立的 CommonJS 上下文里控制分包的到达顺序，跑真实 clickMixin 和回包处理。
function load(file, overrides, asyncLoad) {
  const path = require.resolve('../../pages/play/utils/' + file + '.js');
  const own = createRequire(path);
  const local = key => overrides[key] || own(key);
  local.async = key => asyncLoad().then(() => own(key));
  const mod = {};
  compileFunction(readFileSync(path, 'utf8'), ['require', 'module'])(local, mod);
  return mod.exports;
}

function host(send) {
  const loads = [], notices = [], writes = [];
  const lazy = load('play-lazy', { '../../../utils/toast.js': text => notices.push(text) });
  const reply = load('panel-reply', { './play-lazy.js': lazy }, () =>
    new Promise((resolve, reject) => loads.push({ resolve, reject })));
  const modules = { './panel-reply.js': reply };
  const top = load('play-topbar', modules), help = load('play-help-panel', modules);
  const page = Object.assign({
    data: structuredClone({ ...top.data, ...help.data }),
    _routeState: { sessionId: 1 },
    setData(patch) {
      writes.push(patch);
      for (const [key, value] of Object.entries(patch)) {
        const [field, part] = key.split('.');
        if (part) this.data[field][part] = value;
        else this.data[field] = value;
      }
    },
  }, top.methods(send), help.methods(send));
  return { page, loads, notices, writes };
}

test('预览不取包，首次点击立即展示、同步发起请求，双击只发一次，两面板共用一次加载', async () => {
  let calls = 0;
  const { page, loads } = host(async () => { calls++; return { code: 200, data: { found: 1 } }; });
  page.data.isPreview = true;
  page.openJourneyRewards();
  await tick();
  assert.equal(calls + loads.length, 0);
  page.closeJourneyRewards();
  page.data.isPreview = false;
  assert.equal(page.openCasebook(), undefined);
  page.openCasebook();
  assert.equal(page.data.casebook.loading, true);
  assert.equal(calls, 1);
  page.openJourneyRewards();
  page.openJourneyRewards();
  assert.equal(calls, 2);
  await tick();
  assert.equal(loads.length, 1);
  assert.equal(page.data.casebook.found, 0);
  loads[0].resolve();
  await tick();
  assert.equal(page.data.casebook.found, 1);
  assert.equal(page.data.journeyRewards.loading, false);
  page.openCasebook();
  await Promise.resolve();
  assert.equal(page.data.casebook.loading, false);
  assert.equal(loads.length, 1);
});

test('两种到达顺序下关面板、卸载、换局都不回写，换局仍能再开', async () => {
  for (const change of ['close', 'dispose', 'run']) {
    for (const first of ['reply', 'module']) {
      let resolve;
      const { page, writes, loads } = host(() => new Promise(done => { resolve = done; }));
      const result = { code: 200, data: { found: 1 } };
      page.openCasebook();
      await tick();
      if (first === 'reply') resolve(result);
      else loads[0].resolve();
      await tick();
      if (change === 'close') page.closeCasebook();
      if (change === 'dispose') page._playDisposed = true;
      if (change === 'run') page._routeState.sessionId++;
      const count = writes.length;
      resolve(result);
      loads[0].resolve();
      await tick();
      assert.equal(writes.length, count);
      if (change === 'run') {
        page.openCasebook();
        resolve(result);
        await tick();
        assert.equal(page.data.casebook.found, 1);
      }
    }
  }
});

test('分包失败允许重试，失效请求不提示', async () => {
  const { page, loads, notices } = host(async () => ({ code: 200, data: {} }));
  page.openJourneyRewards();
  await tick();
  loads[0].reject();
  await tick();
  assert.equal(page.data.journeyRewards.loading, false);
  assert.ok(page.data.journeyRewards.error);
  page.openJourneyRewards();
  await tick();
  page.closeJourneyRewards();
  loads[1].reject();
  await tick();
  assert.equal(notices.length, 1);
  page.openJourneyRewards();
  await tick();
  loads[2].resolve();
  await tick();
  assert.equal(page.data.journeyRewards.error, '');
  assert.deepEqual(page.data.journeyRewards.rows, []);
});

test('提示回包等分包时保留原请求号，失败不自动重发，核对后只重读一次计数', async () => {
  const sent = [], pending = {};
  const { page, loads } = host(async (url, method, data) => {
    sent.push({ method, data });
    return { code: 200, data: { level: 1, content: '', enabled: true, layers: [], remainingFreeUses: 0 } };
  });
  page._helpCapture = () => ({ runId: 1, nodeId: 1 });
  page._helpCurrent = () => !page._playDisposed;
  page._helpPendingAll = () => pending;
  page._helpRemember = (c, action, level, id) => (pending[page._helpPendingKey(c, action, level)] = id);
  page._helpForget = (c, action, level) => delete pending[page._helpPendingKey(c, action, level)];
  const row = { level: 1, state: 'review' };
  page.data.helpPanel.rows = [row];
  const first = page._helpUse(row, false);
  assert.equal(sent.length, 1);
  assert.equal(page.data.helpPanel.busy, true);
  await tick();
  loads[0].reject();
  await first;
  assert.equal(page.data.helpPanel.rows[0].pending, true);
  assert.equal(sent.length, 1);
  const retry = page._helpUse(row, true);
  await tick();
  loads[1].resolve();
  await retry;
  assert.deepEqual(sent.map(x => x.method), ['POST', 'POST', 'GET']);
  assert.deepEqual(sent[0].data, sent[1].data);
  assert.ok(sent[0].data.requestId);
  assert.deepEqual(pending, {});
  assert.equal(page.data.helpPanel.freeLeft, 0);
});
