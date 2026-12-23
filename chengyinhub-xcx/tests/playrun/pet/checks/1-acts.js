/* 1 动作 */
const fs = require('fs'), path = require('path'), { DIR, ACTS, open, each, ok, no, nil } = require('../lib/drive.js'), { createEnv } = require('../lib/host.js');
/* 原型 pet.js 的 CLIP：帧数、帧率、往返。talk 例外：总负责定了改成往返（首尾接不上） */
const CLIP = { idle: [32, 12, 1], walk: [16, 20, 0], sniff: [24, 15, 0], cheer: [14, 15, 0], sad: [16, 10, 1], sleep: [16, 8, 1], talk: [24, 15, 1], poke: [20, 18, 0], walkf: [16, 20, 0], walkr: [16, 20, 0], walks: [16, 20, 0], walkb: [16, 20, 0], walkq: [16, 20, 0] };
const want = (n, ms) => { const [k, fps, pp] = CLIP[n]; let f = Math.floor(ms / 1000 * fps); if (!pp) return f % k; const L = 2 * k - 2; f %= L; return f < k ? f : L - f; };
module.exports = [
  { id: '1.1', name: '动作表和原型 CLIP 一致', needs: ['run-pet/clips.js'], run(ctx) {
    const c = createEnv({ root: ctx.root }).require(path.join(ctx.root, DIR + 'run-pet/clips.js')), bad = []; const names = Object.keys(c.CLIP); if (names.slice().sort().join() !== ACTS.slice().sort().join()) bad.push('名字不同：' + names);
    for (const n of ACTS) { const q = c.CLIP[n] || {}; if ([q.n, q.fps, q.pp].join() !== CLIP[n].join()) bad.push(n + ' 是 ' + [q.n, q.fps, q.pp]); else for (let t = 0; t < 6000; t += 37) if (c.frameAt(n, t) !== want(n, t)) { bad.push(n + ' 第 ' + t + ' 毫秒是第 ' + c.frameAt(n, t) + ' 帧，应为 ' + want(n, t)); break; } }
    const p = '/tmp/proto/proto/run/site/pet.js'; if (fs.existsSync(p)) { const m = fs.readFileSync(p, 'utf8').match(/const CLIP = (\{.*?\}),/); if (JSON.stringify(Object.entries({ ...new Function('return ' + m[1])(), talk: CLIP.talk }).sort()) !== JSON.stringify(Object.entries(CLIP).sort())) bad.push('原型的 CLIP 变了，检查里抄的旧了'); }
    return bad.length ? no(bad.slice(0, 3).join('；')) : ok('13 个动作，6 秒内逐点帧号一致'); } },
  ...each('1.2', '13×13 切换没有空帧、位置不跳', ['logic', 'pet', 'ground'], async (ctx, k) => {
    const d = await open(ctx, k), bad = {}, clk = d.env.clock, hit = (n, t) => { (bad[n] = bad[n] || []).push(t); }; let n = 0, ticks = 0;
    if (!d.see()) return no('打开以后画布上没有宠物' + (d.env.requests.length ? '' : '，也没有去取图') + (d.env.errors[0] ? '；报错 ' + d.env.errors[0].message : ''));
    for (const a of ACTS) for (const b of ACTS) { n++; d.act(a); await clk.until(() => { const s = d.see(); return s && s.act === a && s.n === 1; }, 900); let p = d.see(), dt = 0; if (!p || p.act !== a) { hit('没换过去', a); continue; } d.act(b);
      for (let t = 0; t < 420; t += 16) { await clk.tick(); ticks++; const s = d.see(); if (!s) { hit('空帧', a + '→' + b); break; } if (s.solid < .6) hit('太透', a + '→' + b + ' ' + s.solid.toFixed(2)); if (Math.hypot(s.x - p.x, s.y - p.y) > 1.5 * Math.max(1, s.h / 300) || Math.abs(s.h - p.h) > 2) { hit('跳了', a + '→' + b + ' ' + Math.hypot(s.x - p.x, s.y - p.y).toFixed(1) + 'px'); break; } const feet = s.layers.map(l => l.foot[0]); if (Math.max(...feet) - Math.min(...feet) > 2) hit('两层没对齐', a + '→' + b); p = s; }
      p = d.see(); if (!p || p.act !== b) hit('没换过去', a + '→' + b); }
    d.env.outside.length && hit('画到格子外', d.env.outside[0]); d.env.errors.length && hit('报错', d.env.errors[0].message); const m = d.env.maxLive; d.close(); if (m > 2) hit('图超过两张', m);
    const e = Object.entries(bad); return e.length ? no(e.map(([k, v]) => k + ' ' + v.length + ' 次，如 ' + v[0]).join('；')) : ok(n + ' 种，' + ticks + ' 帧；在用的图最多 ' + m); }),
  ...each('1.3', '做 ms 后回待机，pose 定住，重复调不从头闪', ['logic', 'pet', 'ground'], async (ctx, k) => {
    const d = await open(ctx, k), c = d.env.clock, bad = []; d.act('cheer', 900); await c.wait(500); if ((d.see() || {}).act !== 'cheer') bad.push('cheer 没做'); await c.wait(1000); if ((d.see() || {}).act !== 'idle') bad.push('900 毫秒后没回待机');
    d.pose('cheer', 5); await c.wait(400); const a = d.see() || {}; await c.wait(500); const b = d.see() || {}; if (a.act !== 'cheer' || a.frame !== 5 || b.frame !== 5) bad.push('pose 没定在第 5 帧（' + a.act + a.frame + '→' + b.frame + '）'); d.pose('poke', 3, { flip: true }); await c.wait(400); const f = d.see() || {}; if (!f.mirror) bad.push('pose 的 flip 没翻');
    d.act('walks'); await c.wait(400); let back = 0, p = d.see(); for (let i = 0; i < 40; i++) { d.act('walks'); await c.tick(); const s = d.see(); if (!s) { bad.push('空帧'); break; } const g = (s.frame - (p || s).frame + 16) % 16; if (g > 2) back++; p = s; } if (back) bad.push('重复调同一个动作，帧号跳了 ' + back + ' 次');
    d.close(); return bad.length ? no(bad.join('；')) : ok('900 毫秒回待机；第 5 帧定住；连调 40 次不闪'); }),
  ...each('1.4', '减弱动态：每个动作一张不动的图', ['logic', 'pet', 'ground'], async (ctx, k) => {
    const d = await open(ctx, k, { reduced: true, props: { reduced: true } }), c = d.env.clock, bad = []; for (const a of ACTS) { d.act(a); await c.wait(300); const s = d.see(); await c.wait(600); const e = d.see(); if (!s || !e) bad.push(a + ' 空的'); else if (e.act !== a) bad.push(a + ' 没换'); else if (s.frame !== e.frame || Math.abs(s.y - e.y) > .5) bad.push(a + ' 还在动'); } d.close(); return bad.length ? no(bad.slice(0, 4).join('；')) : ok('13 个都停住'); })
];
