/* 按返回：每个时刻收一次，只收一次，不多报，收干净，再进来从头接得上 */
const test = require('node:test'), A = require('node:assert'), path = require('path');
const { world, NONE } = require('./kit/mount.js'), { STATES } = require('../demo.js'), handoff = require('../engine/handoff.js'), DIR = path.join(__dirname, '..');
const seen = d => d.mode && (d.lead.length || d.paper || d.btn || d.sparks.length);
/* 名字 → [哪一份, 走多久] */
const WHEN = { 大字正长出来: ['请你掷', 300], 请你掷: ['请你掷', 2500], 纸条刚推: ['赢了给线索', 420], 纸条推到一半: ['赢了给线索', 1000], 纸条等你收: ['赢了给线索', 2600], 折纸晃着: ['输了收回去', 300], 分光分到一半: ['掷出 1', 650] };
for (const [name, [state, ms]] of Object.entries(WHEN)) for (const reduced of [false, true]) test(name + (reduced ? '（减弱动态）' : '') + '：收一次，收干净，再进来接得上', async () => {
  const w = world(); try {
    const s = STATES[state], m = w.mount(DIR, { show: true, reduced, ...s }); await w.T.go(ms); const on = seen(m.data), n = m.of('done').length, data = Object.assign({}, s.data, { back: true }), size = m.data.paper && m.data.paper.css;
    m.set({ data }); A.equal(m.data.back, true); const k = m.c.events.length;
    m.set({ data: { ...data } }); m.set({ geo: null }); m.call('onKeep'); m.call('onHurry'); m.set({ run: { ...s.run, stateVersion: 9 } });   // 再按、再点、又来一份
    await w.T.go(reduced ? 120 : 480); if (on && /大字|请你|推到|等你/.test(name)) A.ok(seen(m.data), '淡完以前还在'); if (/推到|等你/.test(name) && !reduced && size) A.notEqual(m.data.paper.css, size, '纸条在往回缩');
    await w.T.go(200); A.equal(m.data.mode, ''); A.equal(m.c.events.length, k, '收的时候不再报'); A.equal(m.of('done').length, n); A.deepEqual(w.left(), NONE);
    m.set({ data: s.data }); await w.T.go(ms); A.equal(m.data.back, false); A.equal(!!seen(m.data), !!on, '没拆就再打开，从头来'); m.detach(); await w.T.go(50); A.deepEqual(w.left(), NONE);
    const q = w.mount(DIR, { show: true, reduced, ...s }); await w.T.go(ms); A.equal(!!seen(q.data), !!on); q.detach(); A.deepEqual(w.left(), NONE);
  } finally { w.end(); }
});
test('纸条刚交出去就按：分点那边不许接到旧的那张，镜头也从头算', async () => {
  const w = world(); try { const s = STATES['赢了给线索'], m = w.mount(DIR, { show: true, ...s }); await w.T.go(2600); m.call('onKeep'); A.equal(m.of('done').length, 0, '纸掉完才算交'); await w.T.go(340); A.equal(m.of('done').length, 1); m.set({ data: { ...s.data, back: true } }); const key = s.run.sessionId + ':14'; A.equal(handoff.take(key), null); A.deepEqual([handoff.camera(key).dz, handoff.camera(key).dx], [0, 0]); await w.T.go(700); A.deepEqual(w.left(), NONE); m.detach(); } finally { w.end(); }
});
test('进出 30 次：定时器不涨', async () => {
  const w = world(); try { const list = Object.values(WHEN); for (let i = 0; i < 30; i++) { const [k, ms] = list[i % list.length], s = STATES[k], m = w.mount(DIR, { show: true, ...s }); await w.T.go(ms); m.set({ data: { ...s.data, back: true } }); await w.T.go(i % 3 ? 640 : 96); m.detach(); A.deepEqual(w.left(), NONE, '第 ' + (i + 1) + ' 次'); A.ok(!m.c.late); } } finally { w.end(); }
});
