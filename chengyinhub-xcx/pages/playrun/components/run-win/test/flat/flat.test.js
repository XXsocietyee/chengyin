/* 放图时输赢的光：收得干净、换画布、切后台、快进、半路离开、减弱动态 */
'use strict';
const test = require('node:test'), { assert, F, KIT, LOOKS, NEED, CASES, stage, make, flush, run } = require('./help.js');
test('备好以后开演，一张小图都不再建；连开关 30 次不涨，收掉全还', async () => {
  for (const look of LOOKS) {
    const s = await stage(make('mid', '满幸运', { look })), warm = F.prepareWin(s.args()), kit = [...KIT.values()][0], sizes = []; let base = 0;
    for (let i = 0; i < 30; i++) { const w = s.play(i % 3 ? {} : make('mid', ['二十', '惨败'][i % 2])); if (i % 2) { s.go(200 + i * 40); w.free(); } else { s.go(2700); await flush(); w.leave(); s.go(400); } sizes.push(kit.size); if (i === 5) base = s.P.live(); }
    assert.equal(KIT.size, 1); assert.equal(sizes[29], sizes[5], look + ' 小图涨了'); assert.ok(s.P.live() <= base + 6 * 256 * 256 * 4, look + ' 涨了'); const all = s.P.live(); warm.free(); const mine = all - s.P.live(); assert.ok(mine > 0 && mine < 1.5 * 1048576, `${look} 小图共 ${mine >> 10} KB`); assert.equal(KIT.size, 0); assert.equal(kit.size, 0); s.die.free(); s.rival.free(); s.S.free(); s.canvas.width = s.canvas.height = 1; assert.equal(s.P.live(), 0, look + ' 没还干净'); assert.equal(s.rafs(), 0, '自己不开定时器');
  }
});
test('半路又来一次：上一次先收掉，层数不涨', async () => { const s = await stage(make('mid', '险胜')), n = s.S.size.layers; let one; for (let i = 0; i < 5; i++) { const w = s.play(); one = one || s.S.size.layers; assert.equal(s.S.size.layers, one); s.go(300); if (i === 4) w.free(); } assert.equal(s.S.size.layers, n); assert.equal(KIT.size, 0); });
test('中途换画布：旧的收干净、promise 有交代，新的一块上接着能演', async () => {
  const a = await stage(make('mid', '险胜')), w = a.play(); a.go(500); let done = false; w.promise.then(() => { done = true; }); w.free(); a.die.free(); a.rival.free(); a.S.free(); await flush(); assert.ok(done); assert.equal(KIT.size, 0); a.go(200, n => assert.equal(n, 0, '旧画布上不许再画'));
  const b = await stage(make('mid', '险胜')), z = b.play(); let ink = 0; b.go(500, n => { ink += n; }); assert.ok(ink > 100); await run(b, z); z.free(); assert.equal(KIT.size, 0);
});
test('切后台：停住不走，回来一大步，不跳过震动，也停在同一个终点', async () => {
  const a = await stage(make('mid', '二十')), w = a.play(); a.go(300); const n = a.feel.length; for (let i = 0; i < 20; i++) await flush(); assert.equal(a.feel.length, n); a.go(6000); await flush(); assert.ok(w.over); assert.equal(a.feel.filter(f => f[1] === 'big').length, 1); const b = await stage(make('mid', '二十')), z = b.play(); b.go(300); b.go(6000); assert.deepEqual(w.state, z.state); w.free(); z.free();
});
test('快进：哪一刻点都到同一个终点，画的也是同样几笔；放开以前点了不理', async () => {
  for (const c of Object.keys(CASES)) { const e = await stage(make('mid', c)), w = e.play(); assert.equal(w.tap(), false); await run(e, w); e.go(640); const want = w.pen.n; for (const at of [0, 200, 700, 1300]) { const s = await stage(make('mid', c)), z = s.play(); s.go(at); z.skip(); await z.promise; s.go(640); const ink = z.pen.n; assert.equal(z.over, true); assert.equal(z.state.head, w.state.head); assert.equal(z.state.ember, w.state.ember); assert.ok(ink === want, `${c} ${at}：${ink} ≠ ${want}`); z.free(); } w.free(); }
});
test('半路离开：leave 三百毫秒里淡完收走，重复叫没事，之后一笔都不画', async () => {
  for (const at of [100, 600, 1500]) { const s = await stage(make('mid', '险胜')), n = s.S.size.layers; const w = s.play(); s.go(at); let gone = 0; w.leave().then(() => gone++); w.leave().then(() => gone++); s.go(330); await flush(); assert.equal(gone, 2); assert.equal(s.S.size.layers, n); assert.equal(KIT.size, 0); const k = w.pen.n; s.go(64); assert.equal(w.pen.n, k); w.free(); await w.leave(); }
});
test('减弱动态：第一帧就是结果，再过多久都是同样几笔，不闪不抖不扬尘', async () => {
  for (const look of LOOKS) for (const c of Object.keys(CASES)) { const s = await stage(make('mid', c, { look, reduced: true })), w = s.play(), seen = new Set(), st = JSON.stringify(w.state); s.go(32); s.go(800, n => seen.add(n)); assert.ok(seen.size <= 2, look + c + [...seen]); assert.equal(JSON.stringify(w.state), st); assert.equal(w.state.dust, -1); assert.equal(s.lens.filter(l => l.z !== 1).length, 0); w.free(); }
});
test('光图：赢了远处全透出来，不盖一层灰；输了、幸运远处是暗的', async () => {
  const { field } = require('../../engine/flat/field.js'), { lightOf, groundOf } = require('../../engine/skin.js'), T = require('../../engine/timeline.js'), hex = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16) / 255), lum = async o => { const s = await stage(make('mid', '险胜')), L = lightOf('cyber', 'default'), g = groundOf('cyber', 'default'), f = field({ k: 3, low: g.low.map(v => v / 255), sky: hex(L.sky), lamp: g.lit.map(v => v / 255), pool: g.pool, flr: L.floor, gain: .62, org: [0, -130] }), p = T.plan(o), u = Object.assign(T.at(p, p.tEnd), { solid: p.ok && !p.lucky ? 0 : 1 }); f.place(s.S.view, [0, 1.6, -19], [5, 2, -30], [-4, 0, -34], [12, 12], { x: 195, y: 600 }); const pad = { im: { data: new Uint8ClampedArray(f.w * f.h * 4) }, g: { putImageData() {} } }; f.paint(pad, u, hex(L.a), hex(L.f), hex(L.hers)); const i = ((f.h - 6) * f.w + 3) * 4, d = pad.im.data; return d[i + 3]; };
  const win = await lum({ kind: 'mid', ok: true, n: 16, total: 19, need: 16 }), lose = await lum({ kind: 'mid', ok: false, n: 4, total: 7, need: 16 }), luck = await lum({ kind: 'mid', ok: true, lucky: true, luck: 5, n: 3, total: 3, need: 16 }); assert.ok(win < 12 && lose > 40 && luck > 40, [win, lose, luck].join());
});
test('engine/flat 不碰 wx、不随机、不用定时器、不引依赖', () => { const fs = require('fs'), path = require('path'), d = path.join(__dirname, '../../engine/flat'); fs.readdirSync(d).forEach(f => { const s = fs.readFileSync(path.join(d, f), 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, ''); assert.ok(!/\bwx\.|Math\.random|setTimeout|setInterval|Date\.now|performance\.|new Function|\beval\(|document\.|window\.|createRadialGradient|createLinearGradient|shadowBlur|\.filter = /.test(s), f); (s.match(/require\('([^']+)'\)/g) || []).forEach(q => assert.ok(/'\.\.?\//.test(q), f + q)); }); });
