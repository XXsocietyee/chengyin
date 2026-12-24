const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path');
const { playWin, prepareWin, road } = require('../engine/win.js'), T = require('../engine/timeline.js'), { createScene, makeView } = require('./fake/scene.js'), { makeStub } = require('./fake/die.js'), { petAt } = require('./fake/pet.js'), { skin } = require('./fake/skin.js'), { fakeGL } = require('./gl-count.js');
const NEED = { first: 11, mid: 16, end: 22 }, KINDS = Object.keys(NEED), LOOKS = ['stardust', 'paper', 'survival', 'cyber'];
/* 六种结果。before 是较量那边从落定到叫我用掉的时间：原型量到的最长的那种 */
const CASES = { 大胜: k => ({ ok: true, by: 7, before: 380 }), 险胜: () => ({ ok: true, by: 0, before: 1900, plus: 3 }), 险输: k => ({ ok: false, by: -1, before: k === 'first' ? 380 : 1040, plus: 2 }), 惨败: k => ({ ok: false, by: -8, before: k === 'first' ? 380 : 720 }), 二十: () => ({ ok: true, n: 20, total: 20, crit: true, before: 350 }), 幸运: () => ({ ok: true, n: 3, total: 3, lucky: true, luck: 5, before: 1150 }) };
const make = (kind, name, more) => { const c = CASES[name](kind), need = NEED[kind], total = c.total != null ? c.total : need + c.by, n = c.n || Math.max(1, Math.min(19, total - (kind === 'first' ? 0 : c.plus || 0))); return Object.assign({ kind, need, n, total, before: 0 }, c, more); };
function stage(o) {
  let now = 1000, rafs = 0; const clock = { now: () => now, raf() { rafs++; return rafs; }, caf() {} }, F = fakeGL(), W = o.W || 390, H = o.H || 844, scene = createScene({ gl: F.gl, W, H, look: o.look || 'cyber', pal: o.pal || 'default', reduced: o.reduced, clock }), sk = skin(o.look || 'cyber', 'default');
  const die = makeStub(scene, { x: W * .42, y: H * .62, skin: sk, n: o.n }), rival = makeStub(scene, { x: W * .75, y: H * .45, scale: 1.34, skin: sk, n: o.need }), pet = petAt(scene.view, { x: W * .39, top: H * .25, bottom: H * .48 }), feel = [], lens = [], had = Object.assign({}, F.n), layers = scene.layers.length;
  const play = q => playWin(Object.assign({ scene, die, rival, pet, clock, look: o.look || 'cyber', pal: 'default', feel: n => feel.push([now, n]), lens: l => lens.push(l), onError: e => { throw e; } }, o, { landed: now - (o.before || 0) }, q));
  const go = ms => { for (const e = now + ms; now < e;) { const d = Math.min(16, e - now); now += d; scene.tick(d); } }; return { scene, die, rival, pet, clock, F, had, layers, feel, lens, play, go, now: () => now, rafs: () => rafs };
}
const settle = async (s, w, max) => { let done = false; w.promise.then(() => { done = true; }); for (let t = 0; t < (max || 6000) && !done; t += 16) { s.go(16); await null; await null; } assert.ok(done, '没有演完'); return w.marks.end; };
const picture = (s, w) => ({ state: Object.fromEntries(Object.entries(w.state).map(([k, v]) => [k, +v.toFixed(6)])), act: s.pet.s.act, frame: s.pet.s.frame, flip: s.pet.s.flip, shade: [s.pet.s.dark, s.pet.s.rim, s.pet.s.color], at: [s.pet.s.x, s.pet.s.d].map(v => +v.toFixed(4)), die: s.die.lights, rival: Object.assign({}, s.rival.lights, { at: s.rival.pos.map(v => +v.toFixed(4)) }), lens: Object.assign({}, s.lens[s.lens.length - 1], { x: 0, y: 0 }) });

test('6 种结果 × 3 场：从落定算起不超过 4000；时间够的时候和网页演得一样久', async t => {
  const rows = []; for (const k of KINDS) for (const c of Object.keys(CASES)) for (const again of !CASES[c](k).ok && k !== 'first' ? [false, true] : [false]) { const o = make(k, c, { again }), s = stage(o), w = s.play(), ms = await settle(s, w); rows.push(`${k} ${c}${again ? '（还能再掷）' : ''} ${w.marks.tier} ${ms}，落定起 ${ms + o.before}`); assert.ok(ms + o.before <= 4000, rows.at(-1)); { const p = T.plan(Object.assign({ dPet: 10 }, o)), full = p.tFree + p.turn + (again ? 950 : T.TAIL[k][p.tier]); if (full + o.before <= T.LIMIT) assert.ok(Math.abs(p.tEnd - full) < 1, rows.at(-1) + ' 网页 ' + full); } w.free(); }
  t.diagnostic(rows.join('\n'));
});
test('分级：按差几点，20 和幸运另算；不自己判输赢', () => {
  const tier = o => T.tierOf(Object.assign({ need: 16, n: 10 }, o)); assert.equal(tier({ ok: true, total: 17 }), 'edge'); assert.equal(tier({ ok: true, total: 18 }), 'win'); assert.equal(tier({ ok: true, total: 21 }), 'win'); assert.equal(tier({ ok: true, total: 22 }), 'big'); assert.equal(tier({ ok: false, total: 14 }), 'near'); assert.equal(tier({ ok: false, total: 13 }), 'far'); assert.equal(tier({ ok: true, total: 20, n: 20 }), 'crit'); assert.equal(tier({ ok: true, lucky: true, total: 2, n: 2 }), 'lucky');
});
test('掷出几点走多远，没够到的那截留在地上', () => {
  for (const total of [1, 5, 12, 14, 15]) { const p = T.plan({ kind: 'mid', ok: false, n: total, total, need: 16 }); let top = 0; for (let t = 0; t <= p.tHead; t += 4) top = Math.max(top, T.at(p, t).head); top = Math.max(top, T.at(p, p.tHead).head); assert.ok(Math.abs(top - total) < 1e-6, total + ' → ' + top); const e = T.at(p, p.tEnd); assert.equal(e.tot, total); assert.equal(e.ember, 1); assert.equal(e.head, total); }
  for (const total of [16, 19, 24]) { const p = T.plan({ kind: 'mid', ok: true, n: 16, total, need: 16 }); assert.ok(Math.abs(T.at(p, p.tHead + 1).head - 16) < 1e-6); assert.equal(T.at(p, p.tEnd).ember, 0); }
});
test('任何时刻 skip 都到同一个终点画面', async () => {
  for (const k of KINDS) for (const c of Object.keys(CASES)) { const o = make(k, c, { again: k !== 'first' && !CASES[c](k).ok }), a = stage(o), w = a.play(); await settle(a, w); w.skip(); const late = w.marks.end; w.free();
    /* 自然演完那一刻的画面 */
    const n = stage(o), nw = n.play(); await settle(n, nw); const want = picture(n, nw); nw.free();
    for (const at of [0, 40, 200, 480, 700, 1000, 1300, late - 20]) { const s = stage(o), z = s.play(); s.go(at); z.skip(); await z.promise; const got = picture(s, z); assert.equal(got.act + got.frame + got.flip, want.act + want.frame + want.flip, `${k} ${c} @${at}`); near(got.state, want.state, `${k} ${c} @${at}`); assert.deepEqual(got.rival.at.map(v => +v.toFixed(2)), want.rival.at.map(v => +v.toFixed(2))); near(got.at, want.at, 'pet'); assert.deepEqual(got.lens, want.lens, 'lens'); assert.equal(got.die.tone, want.die.tone); assert.equal(got.rival.dark, want.rival.dark); assert.equal(s.feel.filter(f => /^(win|lose|big|close|luck)$/.test(f[1])).length, 1, '输赢那一下只响一次'); z.free(); } }
  function near(a, b, m) { for (const k in b) assert.ok(Math.abs(a[k] - b[k]) < .02, `${m} ${k}: ${a[k]} ≠ ${b[k]}`); }
});
test('free 以后不剩东西；连演 30 次不涨；半路又来一次先收掉上一次', async () => {
  for (const look of LOOKS) { const s = stage(make('mid', '险胜', { look })), warm = prepareWin({ scene: s.scene, look }), base = Object.assign({}, s.F.n); let peak = 0; for (let i = 0; i < 30; i++) { const w = s.play(i % 3 ? {} : make('mid', '二十')); if (i % 2) { s.go(300 + i * 37); if (i % 5) w.free(); } else { await settle(s, w); w.leave(); s.go(400); } peak = Math.max(peak, s.F.n.program + s.F.n.buffer); if (!s.scene.layers.some(l => l.z !== 0)) ['program', 'shader', 'buffer', 'texture'].forEach(k => assert.equal(s.F.n[k], base[k], look + ' ' + k)); } const w = s.play(); w.free(); w.free(); assert.equal(s.scene.layers.length, s.layers); warm.free(); ['program', 'shader', 'buffer', 'texture'].forEach(k => assert.equal(s.F.n[k], s.had[k], look + ' ' + k)); assert.ok(peak <= base.program + base.buffer + 12); assert.equal(s.rafs(), 0, '自己不开定时器，全靠场景的钟'); assert.deepEqual([s.pet.s.dark, s.pet.s.rim], [0, 0]); assert.equal(s.rival.lights.dark, 0); assert.equal(s.lens.length ? s.lens.at(-1).z : 1, 1); }
});
test('free 打断时 promise 也会完成', async () => { const s = stage(make('mid', '险输')), w = s.play(); s.go(200); w.free(); await w.promise; });
test('减弱动态：第一帧就是终点画面，镜头不动，feel 照发，时间够看清', async () => {
  for (const c of Object.keys(CASES)) { const o = make('mid', c, { reduced: true }), s = stage(o), w = s.play(), a = JSON.stringify(picture(s, w)); s.go(16); assert.equal(s.lens.filter(l => l.z !== 1).length, 0); const want = { 二十: 'big', 大胜: 'big', 险胜: 'close', 幸运: 'luck' }[c] || (o.ok ? 'win' : 'lose'); assert.deepEqual(s.feel.map(f => f[1]), [want]); const ms = await settle(s, w); assert.equal(JSON.stringify(picture(s, w)), a, c); assert.ok(ms >= T.STILL - 50 && ms <= T.STILL + 50, ms); assert.equal(s.pet.s.log.filter(l => l[0] === 'hop').length, 0); w.free(); }
});
test('还能再掷：停住以后你那颗还亮着一口气，leave 300 毫秒里收干净，马上能再演一次', async () => {
  const s = stage(make('mid', '险输', { again: true })), w = s.play(); await settle(s, w); const h = []; for (let i = 0; i < 200; i++) { s.go(16); h.push(s.die.lights.heat); } assert.ok(Math.min(...h) > .35 && Math.max(...h) - Math.min(...h) > .05); let gone = false; w.leave().then(() => { gone = true; }); s.go(320); await null; await null; assert.ok(gone); assert.equal(s.scene.layers.length, s.layers); const z = s.play({ again: false, ok: true, total: 18, n: 15 }); await settle(s, z); z.free();
});
test('点一下：放开那一口气之前不理，之后往下走', async () => { const s = stage(make('mid', '险胜')), w = s.play(); s.go(100); assert.equal(w.tap(), false); s.go(w.marks.free + 330 - 100); assert.equal(w.tap(), true); await w.promise; w.free(); });
test('先慢后快：最后两格各响一下，输赢各有一声；格子越多不越吵', async () => { const s = stage(make('end', '险输')), w = s.play(); await settle(s, w); const n = s.feel.map(f => f[1]); assert.equal(n.filter(x => x === 'last').length, 2); assert.equal(n.filter(x => x === 'lose').length, 1); assert.ok(n.includes('gain')); w.free(); });
test('镜头：放大时任何时刻都盖满整屏，最后回到 1', async () => { for (const k of KINDS) for (const c of Object.keys(CASES)) { const s = stage(make(k, c)), w = s.play(); await settle(s, w); for (const l of s.lens) { const top = l.y - l.z * l.y - l.up, bot = l.y + l.z * (844 - l.y) - l.up; assert.ok(top <= .02 && bot >= 843.98 && l.z >= 1, JSON.stringify(l)); } assert.equal(s.lens.at(-1).z, 1); w.free(); } });
test('那条路：屏幕宽 320、390、430，两颗挨着或离得远，点匀着排、都在画面里', () => {
  for (const [W, H] of [[320, 568], [390, 844], [430, 932]]) for (const need of [11, 16, 22, 30]) for (const ax of [.25, .5, .78]) { const v = makeView(W, H), g = (x, y) => { const D = v.dist(y); return v.ground(D, (x - W / 2) * D / v.f); }, a = g(W * ax, H * .66), b = g(W * .75, H * .5), r = road(v, a, b, g(W * .4, H * .47), need, { x: W * ax, y: H * .62, r: 60 * W / 390 }, { x: W * .75, y: H * .45, r: 45 * W / 390 }); assert.equal(r.dots.length, r.N + 2); assert.ok(r.N * 2 + 2 <= need * 8, '顶点不超过原来一点四个的两倍'); r.dots.forEach(c => { const p = v.proj(c[0], c[1], c[2]); assert.ok(Number.isFinite(p.x) && p.x > -W * .12 && p.x < W * 1.12, `${W} ${need} ${ax}: ${p.x}`); }); }
});
test('没有 WebGL、没有宠物或对手，也照样演完', async () => { const s = stage(make('mid', '险胜')); s.scene.gl = null; const w = s.play({ rival: null, pet: null }); s.scene.paint = () => {}; await settle(s, w); w.free(); });
test('结尾输了：它走过来，但不会站到自己那颗前面，两颗也不压着', async () => { const s = stage(make('end', '惨败')), w = s.play(), d0 = s.pet.s.d, r0 = s.rival.pos[2]; await settle(s, w); assert.ok(s.pet.s.d < d0 - .5, '走近了'); assert.ok(s.pet.s.d >= -s.rival.pos[2] + .39); assert.ok(s.rival.pos[2] > r0, '它那颗也往你这边推'); const a = s.die.at(), b = s.rival.at(); assert.ok(Math.hypot(a.x - b.x, a.y - b.y) > a.r + b.r * .9); w.free(); });
test('后面还要递线索：落定到交接再加那一段不超过 4000，只叫一次，之后不再碰宠物，灯照样演到最后；没有后面那段就不叫', async () => {
  const rows = []; for (const c of ['大胜', '险胜', '二十']) for (const before of [180, 380, 700]) for (const reduced of [false, true]) {
    const o = make('first', c, { before, reduced, next: 1264 }); let at = -1, n = 0; const s = stage(o), t0 = s.now(), w = s.play({ onHand: () => { n++; at = s.now() - t0; } }); let done = false; w.promise.then(() => { done = true; });
    while (!n && s.now() - t0 < 5000) s.go(16); const m = s.pet.s.log.length, act = s.pet.s.act; assert.equal(n, 1); assert.ok(before + at + 1264 <= 4000, `${c} ${before}: ${before + at + 1264}`); if (!reduced) assert.ok(at >= w.marks.free, '光还没放开就交接了');
    while (!done && s.now() - t0 < 6000) { s.go(16); await null; await null; } assert.equal(n, 1); assert.equal(s.pet.s.log.length, m, '交接以后还在叫宠物'); assert.ok(reduced || act === 'sad' || act === 'sniff', act); rows.push(`${c}${reduced ? '（减弱动态）' : ''} 落定后 ${before} 开演，${before + at} 交接，${before + at + 1264} 能点，灯 ${before + w.marks.end} 演完`); w.free();
  } console.log(rows.join('\n'));
  let n = 0; const s = stage(make('first', '险胜', { next: 1264 })), w = s.play({ onHand: () => { n++; } }); s.go(100); w.skip(); assert.equal(n, 1, '快进马上交接'); w.free(); const z = s.play({ next: 0, onHand: () => { n++; } }); await settle(s, z); assert.equal(n, 1); z.free();
});
test('交接以后收灯：不跳到终点，300 毫秒收完；骰子的热落到演完以后那么低', async () => {
  let w = null, at = 0; const s = stage(make('first', '险胜', { next: 1264 })), t0 = s.now(); w = s.play({ onHand: () => { at = s.now(); } }); let done = false; w.promise.then(() => { done = true; });
  for (let i = 0; i < 400 && !at; i++) s.go(16); assert.ok(at); const hot = w.state.lit; w.leave(300); assert.equal(w.over, false, '没有跳到终点'); s.go(160); assert.ok(w.state.lit <= hot + .01); s.go(200); await null; await null; assert.ok(done, String(s.now() - t0));
});
test('它那颗灭到几成和网页一样：大胜灭不透，二十灭透；险胜不灭，两颗一起亮；没赢不灭', () => {
  const d = o => T.plan(Object.assign({ kind: 'mid', need: 16, n: 16 }, o)); const big = d({ ok: true, n: 19, total: 22 }), edge = d({ ok: true, total: 16 }), crit = d({ ok: true, n: 20, total: 20, crit: true }), miss = d({ ok: false, n: 9, total: 9 });
  assert.ok(big.dark > 0 && big.dark < .5, String(big.dark)); assert.equal(edge.dark, 0); assert.ok(edge.cues.some(c => c.who === 'rival' && c.what === 'glow' && c.a[0] === true) && !edge.cues.some(c => c.what === 'off')); assert.equal(crit.dark, 1); assert.equal(T.at(miss, miss.tEnd).off, 0); assert.equal(T.at(big, big.tEnd).off, big.dark);
});
test('赢了不发灰：一秒内暗场和盖住背景的那层都退完，光只留在脚边；漫开的圈退干净，剩一片柔光', () => {
  for (const kind of KINDS) for (const [n, total, crit] of [[16, 16], [16, 19], [16, 24], [20, 20, true]]) { const p = T.plan({ kind, ok: true, n, total, need: 16, crit }), on = p.tFree + p.Q.stop, a = T.at(p, on + 1000); assert.equal(a.dim, 0); assert.equal(a.wane, 1); assert.ok(a.lit < .35, kind + a.lit); assert.ok(T.at(p, on + 1700).ra1 + T.at(p, on + 1700).ra2 < 1e-6, '圈要退干净'); }
  const p = T.plan({ kind: 'mid', ok: false, n: 4, total: 4, need: 16 }); assert.equal(T.at(p, p.tEnd).wane, 0); assert.ok(T.at(p, p.tEnd).dim > .2);
});
test('多赢几点也只走满这一条：不往上冲', () => {
  const at = o => T.plan(Object.assign({ kind: 'mid', ok: true, need: 16, n: 16 }, o)); for (const o of [{ total: 16 }, { total: 19 }, { total: 24 }, { n: 20, total: 20, crit: true }]) { const p = at(o); assert.ok(Math.abs(T.at(p, p.tEnd).head - 16) < 1e-6, '多几点都只走满这一条，不再往上冲'); }
  const v = makeView(390, 844), w = road(v, [0, 1.6, -17], [5, 2.2, -28], [-4, 0, -34], 16, null, null); assert.equal(w.dots.length, w.N + 2);
});
test('engine 不碰 wx、不随机点数、不用定时器、不引依赖', () => { const d = path.join(__dirname, '../engine'); fs.readdirSync(d).filter(f => /\.js$/.test(f)).forEach(f => { const s = fs.readFileSync(path.join(d, f), 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, ''); assert.ok(!/\bwx\.|Math\.random|setTimeout|setInterval|Date\.now|performance\.|new Function|\beval\(|document\.|window\./.test(s), f); (s.match(/require\('([^']+)'\)/g) || []).forEach(q => assert.ok(/'\.\.?\//.test(q), f + q)); }); });
test('亮几格：赢了亮满要够的那几格，掷出 20 要 22 也亮满 22；没赢掷出几点亮几格', () => {
  for (const kind of ['first', 'mid', 'end']) for (let need = 11; need <= 22; need++) for (let total = 1; total <= 24; total++) for (const n of [Math.min(20, total), 20]) {
    const crit = n === 20, ok = crit || total >= need, sum = crit ? 20 : total, p = T.plan({ kind, ok, n, total: sum, need, crit }), at = [kind, need, sum, crit].join();
    assert.equal(p.reach, ok ? need : sum, at); assert.ok(Math.abs(T.headAt(p, p.tHead + 1) - p.reach) < .01, at + ' 光头 ' + T.headAt(p, p.tHead + 1));
  }
});
test('补亮照它真画出来的那一格：换了格才重做一次，收场小画布还回去；量不到像素就退回缩好的几格', () => {
  for (const blind of [false, true]) {
    const s = stage(make('mid', '大胜')), cvs = []; let read = 0; const im = { width: 2880, height: 1524 }; s.pet.drawn = () => ({ name: 'idle', frame: Math.floor(s.now() / 160) % 8, flip: false, im, squash: 0, lean: 0, tall: 194 });
    const canvas2d = (w, h) => { const c = { width: w, height: h, getContext: () => ({ clearRect() {}, drawImage() {}, getImageData(x, y, a, b) { read++; if (blind) throw new Error('脏'); return { data: new Uint8ClampedArray(a * b * 4) }; } }) }; cvs.push(c); return c; };
    const w = s.play({ canvas2d }); s.go(800); assert.equal(cvs.length, 1); assert.ok(blind ? read === 1 : read >= 4 && read <= 7, '量了 ' + read); w.free(); if (!blind) assert.equal(cvs[0].width, 1);
  }
});
test('赢了：一圈光约 0.9 秒走到画面边，越走越淡，掷出 20 走两圈，输了没有', () => {
  for (const kind of KINDS) for (const [n, total, crit] of [[16, 19], [20, 20, true]]) { const p = T.plan({ kind, ok: true, n, total, need: 16, crit, dPet: 14 }), on = p.tFree + p.Q.stop, a = e => T.at(p, on + e); let was = 0; for (let e = 16; e <= 900; e += 16) { const u = a(e); assert.ok(u.r1 > was); was = u.r1; } assert.ok(Math.abs(was - T.RING.far) < 3); assert.ok(a(300).ra1 > a(1000).ra1); assert.equal(a(700).ra2 > 0, !!crit); assert.ok(a(1500).after > 0 && a(3000).after < a(1500).after); }
  const l = T.plan({ kind: 'mid', ok: false, n: 3, total: 5, need: 16, dPet: 14 }); for (let t = 0; t < 4000; t += 50) { const u = T.at(l, t); assert.equal(u.ra1 + u.ra2 + u.after, 0); }
});
test('大图没到、先画包里那张站着的（只有一格）：照整张取轮廓，不照八列切；切出来是空的就换缩好的几格', () => {
  for (const empty of [false, true]) { const s = stage(make('mid', '大胜')), put = []; let read = 0; s.pet.drawn = () => ({ name: 'still', frame: 0, flip: false, im: { width: 360, height: 381 }, squash: 0, lean: 0, tall: 194 });
    const canvas2d = (w, h) => ({ width: w, height: h, getContext: () => ({ clearRect() {}, drawImage: (...q) => put.push(q.slice(1, 5)), getImageData: (x, y, a, b) => { read++; return { data: new Uint8ClampedArray(a * b * 4).fill(empty ? 0 : 255) }; } }) }), w = s.play({ canvas2d }); s.go(400); assert.deepEqual(put[0], [0, 0, 360, 381]); assert.equal(read, 1); w.free(); }
});
test('暗场里宠物最多暗两成', () => { const S = require('../engine/shaders.js'); assert.ok(S.DUSK <= .2); assert.match(S.PET_FS, new RegExp('1\\.-min\\(' + String(S.DUSK).slice(1).replace('.', '\\.').replace(/^/, '') + ',dim')); });
test('两种格子的宠物图（480×508、420 方格）：量轮廓时脚底、身高、左右都落在同一处', () => {
  const { boxOf } = require('../../run-pet/clips.js'), put = []; for (const [w, h] of [[360, 381], [420, 420]]) {
    const s = stage(make('end', '险胜')), im = { width: w * 8, height: h * 2 }, canvas2d = (a, b) => ({ width: a, height: b, getContext: () => ({ clearRect() {}, drawImage: (...q) => put.push([w, h, ...q.slice(1)]), getImageData: (x, y, c, d) => ({ data: new Uint8ClampedArray(c * d * 4) }) }) });
    s.pet.drawn = () => ({ name: 'sad', frame: 9, flip: false, im, squash: 0, lean: 0, tall: 180 }); const z = s.play({ canvas2d }); s.go(64); z.free();
  }
  const got = [360, 420].map(w => { const [cw, ch, sx, sy, sw, sh, x, y, dw, dh] = put.find(q => q[0] === w), b = boxOf(cw, ch); assert.deepEqual([sx, sy, sw, sh], [cw, ch, cw, ch], '第 10 格在第二行第二个'); return [y + b.foot / b.h * dh, 330 / b.h * dh, x + dw / 2]; });
  got[0].forEach((v, i) => assert.ok(Math.abs(v - got[1][i]) < .01, got.join(' | ')));
});
test('它低头看自己那颗：身子不左右翻，和网页画面上一样', () => {
  for (const k of KINDS) for (const c of Object.keys(CASES)) for (const right of [true, false]) { const o = make(k, c), p = T.plan(Object.assign({ dPet: 10, right }, o)); assert.ok(p.cues.every(q => q.what !== 'pose' || !(q.a[2] && q.a[2].flip)), k + c); }
});
test('比原图还亮的那一份交给宠物那一层自己叠：赢了从骰子那边亮过来，输了靠它那颗亮，收完灯归零；它不认就不给', async () => {
  for (const [c, ring] of [['险胜', false], ['惨败', true]]) {
    const s = stage(make('end', c)), got = [], old = s.pet.shade; s.pet.gain = true; s.pet.shade = q => { got.push(q.gain); old(q); }; const w = s.play(); await settle(s, w); const g = got.filter(Boolean); assert.ok(g.length > 3, c); assert.ok(g.every(q => q.at.length === 9 && q.at.every(a => a >= 0 && a <= 1) && !!q.r === ring), c); assert.ok(Math.max(...g.flatMap(q => q.at)) > .15, c);
    if (ring) assert.ok(g.at(-1).at[0] > g.at(-1).at[4]); else assert.ok(g.some(q => q.at[8] > q.at[0])); w.leave(); s.go(400); assert.equal(got.at(-1), undefined);
  }
});
test('纸本：开演垫上天色挡住故事页，光一放开就收掉，再也不留；城跟着暗、最后回到 0；别的主题不叫', async () => {
  for (const look of LOOKS) for (const c of Object.keys(CASES)) for (const how of ['演完', '半路', '跳过', '减弱']) {
    const s = stage(make('mid', c, { look, reduced: how === '减弱' })), L = [], far = []; s.pet.cover = (k, ms) => L.push([k, ms, s.now()]); s.pet.far = k => far.push(k);
    const w = s.play(), t0 = s.now(), tag = `${look} ${c} ${how}`; if (how === '半路') { s.go(500); w.free(); } else { if (how === '跳过') { s.go(200); w.skip(); } await settle(s, w); s.go(100); w.leave(); s.go(500); }
    if (look !== 'paper') { assert.deepEqual([L.length, far.length], [0, 0], tag); continue; }
    if (how === '减弱' && CASES[c]('mid').ok) assert.equal(L.length, 0, tag + '：一上来就是放开以后的样子'); else { assert.equal(L.length, 2, tag + JSON.stringify(L)); assert.match(L[0][0], /^#/); assert.deepEqual([L[0][1], L[0][2]], [how === '减弱' ? 0 : 143, t0]); assert.equal(L[1][0], ''); assert.ok(L[1][1] >= 0 && L[1][1] < 700, tag + L[1][1]); }
    if (how === '演完' && c === '大胜') assert.ok(L[1][1] > 200, '赢了是慢慢退的 ' + L[1][1]); assert.equal(far[far.length - 1], 0, tag); if (how === '演完') assert.ok(Math.max(...far) > .3, tag);
  }
});

test('尘和雪只有星尘、末世赢了才飞，900 粒、620 团；二十片只在掷出 20；减弱动态不飞，二十片停着', () => {
  for (const look of LOOKS) for (const c of Object.keys(CASES)) for (const reduced of [false, true]) {
    const s = stage(make('mid', c, { look, reduced })), gl = s.scene.gl, seen = []; const old = gl.drawArrays; gl.drawArrays = (m, a, n) => { seen.push([m, n]); old(m, a, n); };
    const w = s.play(); let pts = 0, tri = 0; for (let t = 0; t < 3400; t += 32) { s.go(32); s.scene.layers.forEach(l => l.draw && l.draw(gl, s.scene.view)); } seen.forEach(([m, n]) => { if (m === 'POINTS') pts = Math.max(pts, n); else if (n === 60) tri++; });
    const tag = `${look} ${c} ${reduced}`, win = make('mid', c).ok; assert.equal(pts, win && !reduced ? { stardust: 900, survival: 620 }[look] || 0 : 0, tag); assert.equal(tri > 0, c === '二十', tag); w.free(); assert.equal(s.F.n.program, s.had.program, tag);
  }
});
test('二十片：推出去，0.62 秒再推一把，演完以前散干净', () => {
  for (const kind of KINDS) { const p = T.plan({ kind, ok: true, n: 20, total: 20, need: 16, crit: true, dPet: 14 }), at = e => T.at(p, p.tFree + p.Q.stop + e), v = e => at(e + 16).beams - at(e).beams; assert.ok(at(100).glo > .9); assert.ok(v(660) > v(590) * 2, '没有第二把'); for (let e = 0; e < 1900; e += 16) assert.ok(v(e) >= 0, '往回缩了'); assert.equal(at(1950).glo, 0); }
  assert.equal(T.at(T.plan({ kind: 'mid', ok: true, n: 16, total: 18, need: 16 }), 1500).glo, 0);
});
test('还能再掷：手一碰就收住，不接着演', async () => { const s = stage(make('mid', '惨败', { again: true })), w = s.play(); s.go(w.marks.free + 340); assert.equal(w.tap(), true); assert.equal(w.over, true); assert.deepEqual([s.pet.s.act, s.pet.s.frame], ['idle', 21]); const n = s.pet.s.log.length; s.go(1500); assert.equal(s.pet.s.log.length, n, '还在动'); w.free(); });
test('整屏的光画在半大的小画布上，收场一格都不再算，只把最后那张淡掉；显卡不给小画布就照旧直接画；掷完两样都还掉', async () => {
  for (const ok of [true, false]) {
    const s = stage(make('mid', '大胜')), gl = s.F.gl, log = []; let now = '', on = null, made = 0, port = [0, 0]; const get = {}, wrap = new Proxy(gl, { get(t, k) { return k in get ? get[k] : t[k]; } });
    Object.assign(get, { createFramebuffer: () => { made++; return {}; }, deleteFramebuffer: () => { made--; }, bindFramebuffer: (a, f) => { on = f; }, checkFramebufferStatus: () => ok ? 'FRAMEBUFFER_COMPLETE' : 0, viewport: (x, y, w, h) => { port = [w, h]; }, createProgram: () => { const p = gl.createProgram(); p.src = []; return p; }, attachShader: (p, h) => p.src.push(h.src), shaderSource: (h, x) => { h.src = x; }, useProgram: p => { now = p && p.src.join('') || ''; }, drawArrays: () => { gl.drawArrays(); log.push([/ringAt/.test(now) ? 'ground' : /uniform sampler2D tex/.test(now) ? 'lay' : 'x', !!on, port[0]]); } });
    s.scene.gl = wrap; const w = s.play(), of = k => log.filter(q => q[0] === k); s.go(900); assert.ok(of('ground').length > 20); assert.ok(of('ground').every(q => q[1] === ok && (!ok || q[2] === 195))); assert.equal(of('lay').length > 20, ok); assert.ok(of('lay').every(q => !q[1] && q[2] === 390)); assert.equal(on, null);
    await settle(s, w); log.length = 0; w.leave(240); s.go(200); if (ok) { assert.equal(of('ground').length, 0); assert.ok(of('lay').length > 8); } else assert.ok(of('ground').length > 8); s.go(200); assert.equal(s.scene.layers.length, s.layers); assert.equal(made, 0);
  }
})
