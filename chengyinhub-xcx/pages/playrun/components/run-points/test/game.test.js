// 用合同里的假服务器把整局走完：开局、分点、归零都用真的 index.js；路上和结尾那两掷是 run-duel 的，这里直接问服务器。
// 接线照总控的做法：act 交给 core/run-api.js，没成就叫 fail(why)，refresh 就重读一局。
const test = require('node:test'), A = require('node:assert'), path = require('path');
const { world, NONE } = require('../../run-open/test/kit/mount.js'), { createRunApi } = require('../../../core/run-api.js');
const { call } = require('../../../../../../contract/dice-run/mock-server.js');
const dir = n => path.join(__dirname, '../..', n);
let who = 0;

async function game(topicId, dice, play, size) {
  const user = '玩家' + (++who), w = world(size), at = {}, posts = []; let live = null, dead = 0;
  const at0 = f => { const real = Date.now; Date.now = () => w.T.now() + 1e12; try { return f(); } finally { Date.now = real; } };   // 假服务器看的钟和画面是同一只
  const dev = (op, p) => at0(() => call(user, 'GET', '/dev/' + op, { topicId, ...p })).data;
  const api = createRunApi({ topicId, onRun: r => { if (live) live.set({ run: r }); }, send: (url, method, data) => new Promise((ok, no) => {
    if (method === 'POST') posts.push(url.split('/').pop()); if (dead > 0) { dead--; return; }          // 一直没回来
    const a = at0(() => call(user, method, url, Object.fromEntries(Object.entries(data || {}).map(([k, v]) => [k, String(v)])))); setTimeout(() => (a.drop ? no(new Error('断网')) : ok(a)), 120); }) });
  const wire = m => { live = m; m.c.on = (n, d) => { if (n !== 'act' || d.type === 'keep') return; if (d.type === 'refresh') { api.state().catch(() => {}); return; } const P = d.payload; (d.type === 'heal' ? api.heal(P.what, P.seq, P.ball) : api[d.type](P)).then(r => { if (!r.ok && live === m && m.c.fail) m.call('fail', r.why); }); }; };
  const hand = require('../../run-ball/test/hand.js').createHand('平常摇', 5);
  const until = async (f, name, ms = 90000) => { for (let t = 0; t < ms; t += 64) { if (f()) return; if (live && live.c._game) for (let i = 0; i < 3; i++) { w.acc.forEach(q => q(hand((t + i * 20) / 1000 + 1))); w.T.run(20); } await w.T.go(live && live.c._game ? 4 : 64); } A.fail('等不到：' + name); };
  // 时间是假的：等服务器的时候替它往前走
  const ask = async p => { let ok = false, v, e; p.then(x => { ok = true; v = x; }, x => { ok = true; e = x; }); await until(() => ok, '服务器'); if (e) throw e; return v; };
  const slow = { run: api.run }; ['state', 'start', 'roll', 'reroll', 'accept'].forEach(k => { slow[k] = (...a) => ask(api[k](...a)); });
  const put = async (n, props) => { const m = w.mount(dir(n), { show: true, run: api.run(), pet: 'mian', look: 'survival', ...props }); wire(m); await w.T.go(16); return m; };
  const drop = m => { m.detach(); live = null; A.deepEqual(w.left().sensors + w.left().canvases + w.left().frames, 0); };
  const G = {
    w, api: slow, dev, posts, dies: n => { dead = n; }, until, put, drop,
    /** 开局掷完 → 纸条／补点 → 分点；回分好的三样 */
    async open(tap) {
      await slow.state('mian'); A.equal(api.run().phase, 'START'); let m = await put('run-open', { data: { step: 'lead' } }); A.equal(m.data.lead[0].all, '跟我摇骰子，决定你的点数');
      await slow.start('mian'); live.set({ data: { step: 'roll' } }); await w.T.go(400); live.set({ data: { step: 'after' } });
      const t0 = w.T.now(); if (api.run().clue) { await until(() => m.data.btn, '收进背包'); at.clue = w.T.now() - t0; m.call('onKeep'); }
      await until(() => m.of('done').length, '开局演完'); if (!api.run().clue) at.open = w.T.now() - t0; G.said = m.of('cue').filter(c => c.do === 'say').map(c => c.args[0]); m.detach();
      m = await put('run-points'); const t1 = w.T.now(); await until(() => m.data.ready, '分好'); at.pour = w.T.now() - t1; A.deepEqual(m.data.cols.map(c => c.n), ['hp', 'sta', 'luck'].map(k => api.run().suggest[k]));
      if (tap) await tap(m); else m.call('onGo'); await until(() => m.of('done').length, '分完'); A.deepEqual(m.of('done')[0], api.run().stat); drop(m);
    },
    async ball(hit) {
      const m = await put('run-ball', { data: { from: { x: 200, y: 300 } } }); A.equal(m.data.on, true); if (hit) await hit(m); await until(() => m.of('done').length, '撞满', 120000);
      A.deepEqual(m.of('done')[0].stat, api.run().stat); A.deepEqual(api.run().zero, []); drop(m);
    },
    async stops(n, p) { for (let i = 0; i < n; i++) dev('stop', p); await slow.state(); if (api.run().zero.length) await G.ball(); },
  };
  dev('dice', { n: dice.join() });
  try { await play(G, at); A.equal(api.run().phase, 'DONE'); A.deepEqual({ ...w.left(), timers: 0 }, NONE); } finally { dev('fail', {}); dev('dice', { n: '' }); w.end(); }
  return at;
}

test('全过', async t => t.diagnostic('毫秒 ' + JSON.stringify(await game(1, [15, 18, 20], async G => {
  await G.open(); await G.stops(3); A.equal(G.api.run().canRoll, 'mid'); await G.api.roll('mid'); A.equal(G.api.run().mid.ok, true); await G.stops(5); await G.api.roll('end'); A.equal(G.api.run().ending.version, 'whole');
}))));
test('开局没过、补点；路上没过，重掷后过', async t => t.diagnostic('毫秒 ' + JSON.stringify(await game(1, [3, 4, 19, 2], async G => {
  await G.open(); A.deepEqual(G.said, ['我分你 3 点。']); A.equal(G.api.run().start.base, 6); await G.stops(3); await G.api.roll('mid'); A.equal(G.api.run().mid.canReroll, true); await G.api.reroll('mid'); A.equal(G.api.run().mid.ok, true); await G.stops(5); await G.api.roll('end');
}))));
test('开局没过、点数够：收回纸条', async () => { await game(4, [8, 18, 18], async G => { await G.open(); A.deepEqual(G.said, []); await G.stops(3); if (G.api.run().canRoll === 'mid') await G.api.roll('mid'); await G.stops(1); if (G.api.run().canRoll === 'mid') await G.api.roll('mid'); await G.api.roll('end'); if (G.api.run().phase === 'ASK') await G.api.accept('end'); }); });
test('两样都归零，两颗球一样一样摇回来，一颗补 1 点；摇的时候切后台、网断、做了没回，都只补一次', async () => {
  for (const how of ['顺利', '断网', '没回', '慢']) await game(1, [2, 20, 20], async G => {
    await G.open(); const s = G.api.run().stat; for (let i = 0; i < s.hp; i++) G.dev('wrong', { stop: 1 }); for (let i = 0; i < s.sta; i++) G.dev('stop'); await G.api.state(); A.deepEqual(G.api.run().zero, ['hp', 'sta']);
    const n = G.posts.length;
    await G.ball(async m => {
      m.hide(); G.w.T.run(30000); m.show(); if (how === '顺利') return; if (how === '慢') G.dies(1); else G.dev('fail', { code: how === '断网' ? 'DROP' : 'LOST', times: 1 });
      await G.until(() => m.of('act').length, '撞满'); await G.until(() => m.of('done').length, '自己再交，补上');
    });
    A.deepEqual(G.api.run().heals, { hp: 1, sta: 1 }); A.equal(G.posts.length - n, how === '顺利' || how === '没回' ? 2 : 3); A.deepEqual([G.api.run().stat.hp, G.api.run().stat.sta], [1, 1]);
    await G.stops(1); if (G.api.run().canRoll === 'mid') await G.api.roll('mid'); while (!G.api.run().road.over) { await G.stops(1); if (G.api.run().canRoll === 'mid') await G.api.roll('mid'); } await G.api.roll('end');
  });
});
test('分点：网断、服务器做了没回、8 秒没回来、连点两次，分好的都不丢，只记一次', async () => {
  for (const how of ['断网', '没回', '慢', '连点']) await game(4, [14, 20, 20], async G => {
    await G.open(async m => {
      m.call('onAdd', { currentTarget: { dataset: { k: 'hp' } } }); const mine = m.data.cols.map(c => c.n); if (how === '断网') G.dev('fail', { code: 'DROP', times: 1 }); if (how === '没回') G.dev('fail', { code: 'LOST', times: 1 }); if (how === '慢') G.dies(1);
      m.call('onGo'); m.call('onGo'); A.equal(m.data.sent, true); if (how === '断网' || how === '慢') { await G.until(() => m.data.ready && !m.data.sent, '能再点', 9000); A.deepEqual(m.data.cols.map(c => c.n), mine); m.call('onGo'); }
      await G.until(() => m.of('done').length, how); A.deepEqual([m.of('done')[0].hp, m.of('done')[0].sta, m.of('done')[0].luck], mine);
    });
    A.equal(G.posts.filter(p => p === 'points').length, how === '断网' || how === '慢' ? 2 : 1);
    while (!G.api.run().road.over) { await G.stops(1); if (G.api.run().canRoll === 'mid') await G.api.roll('mid'); } await G.api.roll('end');
  });
});
test('有分支的主题，骰子那站被绕过：不等路上那一掷，直接到结尾', async () => {
  await game(5, [12, 20], async G => { await G.open(); await G.stops(1); await G.stops(1, { to: 4 }); while (!G.api.run().road.over) { await G.stops(1); A.notEqual(G.api.run().canRoll, 'mid'); } A.equal(G.api.run().mid, null); A.equal(G.api.run().canRoll, 'end'); await G.api.roll('end'); });
});
