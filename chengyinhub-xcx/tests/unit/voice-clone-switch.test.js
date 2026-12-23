'use strict';
// 「声音克隆」开关(门店角色页 + 站点角色表单):只显示服务端已保存的状态;关 = 一次确认后 REVOKE 并重读声音状态;
// 开 = 既有单独同意弹窗;请求中禁用;离开页面或换账号后的迟到结果丢弃。两份副本必须一致。
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.join(__dirname, '../..');
const COPIES = ['pages/merchant/utils/voice-clone-switch.js', 'pages/topic/utils/voice-clone-switch.js'];
const PAGES = [
  { name: 'ai-npc', js: 'pages/merchant/decor/ai-npc/index.js', wxml: 'pages/merchant/decor/ai-npc/index.wxml',
    json: 'pages/merchant/decor/ai-npc/index.json', kind: 'page' },
  { name: 'node-npc-form', js: 'pages/topic/components/cy/node-npc-form/index.js',
    wxml: 'pages/topic/components/cy/node-npc-form/index.wxml', json: 'pages/topic/components/cy/node-npc-form/index.json', kind: 'component' },
];
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

function loadSwitch(rel, modals) {
  const module = { exports: {} };
  vm.runInNewContext(read(rel), {
    module, exports: module.exports, Promise, Error, JSON, String, Number,
    require: (id) => {
      if (id.endsWith('modal.js')) return { show: (options) => modals.push(options) };
      throw new Error('unexpected require ' + id);
    },
  }, { filename: rel });
  return module.exports;
}

function deferred() {
  let resolve, reject;
  const promise = new Promise((a, b) => { resolve = a; reject = b; });
  return { promise, resolve, reject };
}

function fixture(rel, options = {}) {
  const modals = [];
  const calls = { latest: [], consents: [], separate: [], withdrawn: 0, errors: [] };
  let member = '7';
  const latestQueue = (options.latest || []).slice();
  const app = {
    getUserID: () => member,
    sendRequest(opts) {
      assert.equal(opts.url, '/api/compliance/consents/latest');
      assert.deepEqual(JSON.parse(opts.data), { docType: 'voice_clone_processing', scene: 'merchant_voice' });
      calls.latest.push(opts);
      const next = latestQueue.length ? latestQueue.shift() : { code: 200 };
      if (next === 'hold') return;
      if (next.fail) return opts.fail({});
      return opts.success(next);
    },
    recordConsent(input) { calls.consents.push(input); return options.record ? options.record(input) : Promise.resolve({}); },
    requestSeparateConsent(feature, current) {
      calls.separate.push({ feature, current });
      return options.separate ? options.separate(current) : Promise.resolve();
    },
  };
  const host = { data: { voiceCloneOn: false, voiceCloneBusy: true },
    setData(patch) { Object.assign(this.data, patch); } };
  let alive = true;
  const api = loadSwitch(rel, modals).createVoiceCloneSwitch(host, app, () => alive, {
    onWithdrawn: () => { calls.withdrawn += 1; }, onError: (m) => calls.errors.push(m) });
  return { api, host, app, modals, calls, setMember: (m) => { member = m; }, leave: () => { alive = false; } };
}

const agree = (docVersion, currentVersion) => ({ code: 200, data: { docType: 'voice_clone_processing', scene: 'merchant_voice',
  eventType: 'AGREE', docVersion, currentVersion, requestId: 'r1' } });
const revoke = { code: 200, data: { docType: 'voice_clone_processing', scene: 'merchant_voice', eventType: 'REVOKE',
  docVersion: 'v1.1', currentVersion: 'v1.1', requestId: 'r2' } };
const tick = () => new Promise((r) => setImmediate(r));

test('两份副本逐字节一致', () => {
  assert.equal(read(COPIES[0]), read(COPIES[1]));
});

for (const rel of COPIES) {
  test(rel + ':只有最新记录是 AGREE 且版本等于服务端现行版本才是开', async () => {
    for (const [reply, on] of [[agree('v1.1', 'v1.1'), true], [agree('v1.0', 'v1.1'), false], [revoke, false],
      [{ code: 200 }, false], [agree('v1.1', undefined), false]]) {
      const f = fixture(rel, { latest: [reply] });
      await f.api.load();
      assert.equal(f.host.data.voiceCloneOn, on);
      assert.equal(f.host.data.voiceCloneBusy, false);
    }
  });

  test(rel + ':关闭只问一次,取消不写任何记录、开关回到已保存状态', async () => {
    const f = fixture(rel, { latest: [agree('v1.1', 'v1.1')] });
    await f.api.load();
    const pending = f.api.change(false);
    assert.equal(f.host.data.voiceCloneBusy, true, '请求进行中禁用');
    assert.equal(f.modals.length, 1);
    assert.equal(f.modals[0].content, '关闭后，用你录音生成的角色声音会停用，且不能恢复。');
    assert.equal(f.modals[0].confirmText, '关闭');
    assert.equal(f.modals[0].cancelText, '取消');
    f.modals[0].success({ confirm: false, cancel: true });
    await pending;
    assert.deepEqual(f.calls.consents, []);
    assert.equal(f.host.data.voiceCloneOn, true);
    assert.equal(f.host.data.voiceCloneBusy, false);
  });

  test(rel + ':确认关闭后记 REVOKE,再读服务端状态,并重读本页声音状态', async () => {
    const f = fixture(rel, { latest: [agree('v1.1', 'v1.1'), revoke] });
    await f.api.load();
    const pending = f.api.change(false);
    f.modals[0].success({ confirm: true });
    await pending;
    assert.deepEqual(JSON.parse(JSON.stringify(f.calls.consents)), [{ docType: 'voice_clone_processing', scene: 'merchant_voice', eventType: 'REVOKE' }]);
    assert.equal(f.calls.latest.length, 2);
    assert.equal(f.host.data.voiceCloneOn, false);
    assert.equal(f.calls.withdrawn, 1);
  });

  test(rel + ':撤回失败时开关仍显示服务端已保存的开,并给出失败提示', async () => {
    const f = fixture(rel, { latest: [agree('v1.1', 'v1.1')], record: () => Promise.reject(new Error('同意记录失败')) });
    await f.api.load();
    const pending = f.api.change(false);
    f.modals[0].success({ confirm: true });
    await pending;
    assert.equal(f.host.data.voiceCloneOn, true);
    assert.equal(f.calls.withdrawn, 0);
    assert.equal(f.calls.errors.length, 1);
  });

  test(rel + ':打开走既有单独同意弹窗,成功后以服务端回读为准', async () => {
    const f = fixture(rel, { latest: [revoke, agree('v1.1', 'v1.1')] });
    await f.api.load();
    await f.api.change(true);
    assert.equal(f.calls.separate.length, 1);
    assert.equal(f.calls.separate[0].feature, 'voice');
    assert.equal(typeof f.calls.separate[0].current, 'function');
    assert.equal(f.host.data.voiceCloneOn, true);
    assert.equal(f.modals.length, 0, '打开不弹关闭确认');
  });

  test(rel + ':拒绝单独同意不提示错误,开关保持关', async () => {
    const f = fixture(rel, { latest: [revoke], separate: () => Promise.reject(new Error('已拒绝，仅停止此功能')) });
    await f.api.load();
    await f.api.change(true);
    assert.equal(f.host.data.voiceCloneOn, false);
    assert.deepEqual(f.calls.errors, []);
  });

  test(rel + ':请求进行中再拨开关不发第二个请求', async () => {
    const gate = deferred();
    const f = fixture(rel, { latest: [revoke, agree('v1.1', 'v1.1')], separate: () => gate.promise });
    await f.api.load();
    const first = f.api.change(true);
    await f.api.change(false);
    assert.equal(f.calls.separate.length, 1);
    assert.equal(f.modals.length, 0);
    gate.resolve();
    await first;
    assert.equal(f.host.data.voiceCloneOn, true);
  });

  test(rel + ':换账号或离开页面后的迟到结果丢弃', async () => {
    const f = fixture(rel, { latest: ['hold'] });
    f.api.load();
    const [held] = f.calls.latest;
    f.setMember('8');
    held.success(agree('v1.1', 'v1.1'));
    await tick();
    assert.equal(f.host.data.voiceCloneOn, false);
    assert.equal(f.host.data.voiceCloneBusy, true);

    const g = fixture(rel, { latest: [agree('v1.1', 'v1.1'), 'hold'] });
    await g.api.load();
    const pending = g.api.change(false);
    g.modals[0].success({ confirm: true });
    await tick();
    g.leave();
    g.calls.latest[1].success(revoke);
    await pending;
    assert.equal(g.calls.withdrawn, 0, '离开后不再重读页面声音状态');
  });
}

for (const page of PAGES) {
  test(page.name + ':一个「声音克隆」开关,用 cy-switch,禁用跟随请求,无说明文字', () => {
    const wxml = read(page.wxml);
    const block = wxml.match(/<view class="[a-z-]*voice-clone">[\s\S]*?<\/view>/);
    assert.ok(block, '开关行存在');
    assert.match(block[0], /<text[^>]*>声音克隆<\/text>/);
    assert.match(block[0], /<cy-switch checked="\{\{voiceCloneOn\}\}" disabled="\{\{voiceCloneBusy\}\}" bind:change="onVoiceCloneChange"/);
    assert.equal((wxml.match(/onVoiceCloneChange/g) || []).length, 1);
    assert.equal(JSON.parse(read(page.json)).usingComponents['cy-switch'], '/components/cy/switch/index');
    assert.doesNotMatch(read(page.wxml.replace('.wxml', '.wxss')), /voice-clone[\s\S]*(@keyframes|transition|animation)/);
  });

  test(page.name + ':打开声音区即读取开关状态,撤回后重读声音状态,拨动交给共享开关', () => {
    const js = read(page.js);
    assert.match(js, /require\('[./]*utils\/voice-clone-switch\.js'\)/);
    assert.match(js, /onWithdrawn: \(\) => this\.refreshVoice\(\)/);
    assert.match(js, /onVoiceCloneChange\(e\) \{[\s\S]{0,200}\.change\(!!\(e && e\.detail && e\.detail\.value\)\)/);
    assert.match(js, /voiceCloneBusy: true/);
  });
}
