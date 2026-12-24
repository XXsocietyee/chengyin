'use strict';
// 宠物模式的「说点别的」：组件自己的用例整份跑一遍，再从真的总控走：开关 → 发出去的那几样 → 回话 → 气泡。
// 回话是假的，没有接后端。
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '../..');
const RUN = require(path.resolve(ROOT, '../contract/dice-run/samples.json'))['走故事'];
const { createEnv } = require(path.join(ROOT, 'tests/playrun/pet/lib/host.js'));
const { list } = require(path.join(ROOT, 'pages/playrun/components/run-pet-mode/test/ai.test.js'));

list.forEach(([name, fn]) => test(name, fn));

const URL = '/api/ai/npc/pet-chat';
const LINE = '你走慢点，我好等你。';

async function enter(flag, answer) {
  const e = createEnv({ root: ROOT });
  const talk = e.require(path.join(ROOT, 'pages/playrun/components/run-stage/engine/chat.js'));
  talk.on = () => flag;
  const stage = e.make('pages/playrun/components/run-stage/index', { look: 'paper' });
  const sent = [];
  const send = (url, method, data) => {
    if (url !== URL) return Promise.resolve({ code: 200, msg: 'ok', data: { ...RUN, sessionId: 9, deeds: [] } });
    sent.push({ method, data });
    return answer();
  };
  stage.self.start({ send, topicId: 7, sessionId: 9 });
  await e.clock.wait(1500);
  stage.self.tell('pet-open');
  await e.clock.wait(6000);
  const pet = () => [...stage.kids.values()].find((k) => k.tag === 'run-pet-mode');
  const other = () => pet().find((n) => n.at.bindtap === 'chatOpen')[0];
  const say = (t) => { pet().tap(other()); pet().self.chatInput({ detail: { value: t } }); pet().self.chatSend(); };
  const bub = () => { const { line, tag } = pet().self.selectComponent('#pet').data; return { line, tag }; };
  return { e, stage, pet, other, say, bub, sent, scene: () => stage.self._s.scene };
}
const ok = (data) => () => Promise.resolve({ code: 200, msg: 'ok', data });
const clean = (x) => assert.deepEqual(x.e.errors.map(String), []);

test('开关没下发就没有那一格', async () => {
  const x = await enter(false, ok({}));
  assert.ok(x.pet() && !x.other());
  clean(x);
});

test('从总控走：只发那几样，回话进气泡，不动这一局', async () => {
  const x = await enter(true, ok({ ok: true, line: LINE, ai: true, left: 29 }));
  const before = JSON.stringify(x.stage.self._s);
  x.say('今天天气真好');
  await x.e.clock.wait(700);
  assert.equal(x.sent.length, 1);
  const { stop } = x.sent[0].data;
  assert.deepEqual(x.sent[0], { method: 'POST', data: { topicId: 7, text: '今天天气真好', pet: RUN.pet, stop, v: 1 } });
  assert.equal(typeof stop, 'number');
  assert.deepEqual(x.bub(), { line: LINE, tag: 'AI 生成' });
  assert.equal(JSON.stringify(x.stage.self._s), before);
  clean(x);
});

test('断网、报错、没登录、超次数：都有现成的话接上，不弹提示', async () => {
  const bad = [() => Promise.reject(new Error('fail')), () => { throw new Error('boom'); }, () => Promise.resolve({ code: 401, msg: 'x' }), () => Promise.resolve({ code: 200 }), () => Promise.resolve(null), ok({ ok: false, why: 'limit' })];
  for (const answer of bad) {
    const x = await enter(true, answer);
    x.say('今天天气真好');
    await x.e.clock.wait(700);
    const b = x.bub();
    assert.ok(b.line && b.line !== '…' && !b.tag, JSON.stringify(b));
    assert.equal(x.stage.self.data.notice, null);
    clean(x);
  }
});

test('打字时按返回：先收输入框，再按才离开；离开以后才回来的不理', async () => {
  let go;
  const x = await enter(true, () => new Promise((resolve) => { go = resolve; }));
  x.pet().tap(x.other());
  x.stage.self.tell('back');
  assert.equal(x.pet().self.data.typing, false);
  assert.equal(x.scene(), 'pet');
  assert.ok(!x.stage.self._s.back);
  x.say('你好');
  x.stage.self.tell('back');
  assert.ok(x.stage.self._s.back);
  await x.e.clock.wait(1500);
  assert.equal(x.scene(), 'story');
  go({ code: 200, data: { ok: true, line: LINE, ai: true } });
  await x.e.clock.wait(500);
  clean(x);
});

test('开关只认下发的那一个，明写是开才算开', () => {
  const { on } = require(path.join(ROOT, 'pages/playrun/components/run-stage/engine/chat.js'));
  const was = global.getApp;
  try {
    for (const [features, want] of [[undefined, false], [{}, false], [{ petNpcChat: false }, false], [{ petNpcChat: 'true' }, false], [{ petNpcChat: true }, true]]) {
      global.getApp = () => ({ globalData: { features } });
      assert.equal(on(), want);
    }
    delete global.getApp;
    assert.equal(on(), false);
  } finally { if (was) global.getApp = was; else delete global.getApp; }
});
