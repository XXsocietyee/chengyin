'use strict';
// 照合同的假服务器，真的请求层 run-api，真的背包方法：答对送道具，用掉、丢掉、装进背包，数跟着回应变。
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { spawn } = require('node:child_process');
const rig = require('./rig.js');
const { nodes } = require('./story.js');
const panel = require(rig.at('pages/playrun/components/panel-items/index.js'));
const { createRunApi } = require(rig.at('pages/playrun/core/run-api.js'));
const PORT = 20000 + (process.pid % 20000);
const url = (p) => `http://127.0.0.1:${PORT}${p}`;

async function up(proc) {
  for (let i = 0; i < 100; i += 1) {
    if (proc.exitCode !== null) throw new Error('假服务器没起来');
    try { await fetch(url('/dev/dice')); return; } catch (e) { await new Promise((r) => { setTimeout(r, 50); }); }
  }
  throw new Error('假服务器等不到');
}

test('从开局走到第七站：送、用、丢、装，全由服务器说了算', async (t) => {
  const proc = spawn(process.execPath, [path.join(rig.XCX, '../contract/dice-run/mock-server.js'), String(PORT)], { stdio: 'ignore' });
  t.after(() => proc.kill());
  await up(proc);
  const send = async (u, method, data) => {
    const q = new URLSearchParams(data).toString();
    const r = await fetch(method === 'GET' ? `${url(u)}?${q}` : url(u), method === 'GET' ? {} : { method, headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: q });
    return r.json();
  };
  const dev = (op, q) => fetch(url(`/dev/${op}?topicId=1&${q}`));
  const p = rig.page({ nodes: nodes(0) });
  const api = createRunApi({ send, topicId: '1', onRun: (run) => { p.data.nodes = nodes(run.enabled ? run.answers.length : 0); p._applyBagRun(run, panel); } });
  let job;
  p.onDiceAct = ({ detail: { payload } }) => { job = api.item(payload.do, payload.stop, payload.from); };
  const tap = async (operation, id) => { job = null; p.onThemeBagAction({ detail: { operation, id } }); return job; };
  const bag = () => p.data.themeBag;
  const stat = () => bag().valueRows.map((r) => r.value);

  await dev('dice', 'n=15');
  await api.state('peng');
  assert.deepEqual(stat(), []);
  await api.start('peng');
  await api.points({ hp: 4, sta: 9, luck: 2 });
  assert.deepEqual(stat(), [4, 9, 2]);
  assert.equal(bag().clues.length, 1, '开局赢来的线索');

  for (let i = 1; i <= 7; i += 1) { await dev('stop', `stop=${i}&kind=choice&clean=1`); await api.state(); }
  assert.deepEqual(bag().items.map((i) => i.name), ['桂花糕', '护身符', '旧车票', '创可贴', '凉茶', '桂花糕']);
  assert.deepEqual(bag().pendingRows.map((i) => [i.name, i.fx]), [['护身符', '幸运 +1']]);
  assert.deepEqual([bag().used, bag().capacity], [6, 6]);
  assert.deepEqual(stat(), [4, 2, 5]);

  rig.toasts.length = 0;
  assert.equal(await tap('USE', 'run:2'), null);
  assert.equal(await tap('RECEIVE', 'run:7'), null);
  assert.deepEqual(rig.toasts, ['幸运已经是满的', '背包满了，先用掉或丢掉一件']);
  assert.equal((await tap('USE', 'run:1')).ok, true);
  assert.deepEqual([stat(), bag().used, p.data.themeBagBusy], [[4, 4, 5], 5, false]);
  assert.equal((await tap('USE', 'run:4')).ok, true);
  assert.deepEqual(stat(), [5, 4, 5]);
  assert.equal((await tap('RECEIVE', 'run:7')).ok, true);
  assert.equal((await tap('DISCARD', 'run:3')).ok, true);
  assert.equal(rig.toasts[2], '丢掉了 旧车票');
  assert.deepEqual([bag().items.length, bag().pendingRows.length], [4, 0]);
  assert.deepEqual(panel.clueRows(p._bagRun.run, p.data.nodes, []).map((x) => x.t), [p._bagRun.run.clue], '七站的答案不进线索');
});
