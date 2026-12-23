/* 三种开法，检查用同一套：logic 只用 actor+sheets+painter；pet 是 <run-pet>；ground 是 <run-ground>。 */
const fs = require('fs'), path = require('path'); const { createEnv } = require('./host.js'), { FakeImage, FakeCanvas, petOf, solidity } = require('./canvas.js');
const DIR = 'pages/playrun/components/', ACTS = ['idle', 'walk', 'walkr', 'walkf', 'walkb', 'walks', 'walkq', 'sniff', 'cheer', 'sad', 'sleep', 'talk', 'poke'];
const url = (p, n, t) => 'https://img.invalid/pet/' + p + '/' + n + '@' + (t || 'small') + '.webp';
const last = l => l.slice().sort((a, b) => b.alpha - a.alpha)[0];
/* 现在屏上的宠物：哪个动作、脚在哪、多实 */
function see(cvs) { let r = null; for (const c of cvs) { const l = petOf(c); if (!l.length) continue; const t = last(l); r = { act: l[l.length - 1].act, frame: l[l.length - 1].frame, mirror: l[l.length - 1].mirror, who: t.who, solid: solidity(l), x: t.foot[0], y: t.foot[1], h: t.y1 - t.y0, x0: t.x0, x1: t.x1, y0: t.y0, y1: t.y1, n: l.length, cv: c, layers: l }; } return r; }
async function open(ctx, kind, o = {}) {
  const env = createEnv({ root: ctx.root, ...o.env });
  if (kind === 'logic') {
    const R = f => env.require(path.join(ctx.root, DIR + 'run-pet/' + f)), { createActor } = R('actor.js'), { createSheets } = R('sheets.js'), { paint } = R('painter.js'), clock = () => env.clock.now, cv = new FakeCanvas(env, 390, 500), c = cv.getContext('2d');
    const sheets = createSheets({ loader: () => new FakeImage(env), resolve: url, pet: o.pet || 'peng', tier: 'stage', clock }), a = createActor({ clock, sheets, reduced: !!o.reduced }); let on = true;
    env.clock.onTick.unshift(() => { if (!on) return; const s = a.step(); c.clearRect(0, 0, 390, 500); paint(c, s, sheets, { x: 195, y: 480, tall: 200 }, {}); });
    await env.clock.wait(200); return { env, kind, act: (n, ms) => a.act(n, ms), pose: (n, f, x) => a.pose(n, f, x), see: () => see([cv]), close() { on = false; sheets.clear(); } };
  }
  const inst = env.make(DIR + (kind === 'pet' ? 'run-pet' : 'run-ground') + '/index', { show: true, pet: 'peng', mode: kind === 'pet' ? 'corner' : 'duel', data: { pos: { x: 0, near: .6 } }, look: 'stardust', pal: 'default', ...ctx.inject, ...o.props }, 'pet'), s = inst.self; await env.clock.wait(260);
  return { env, inst, kind, self: s, act: (n, ms) => s.act(n, ms), pose: (n, f, x) => s.pose(n, f, x), see: () => see(env.mainCanvas()), close: () => inst.destroy() };
}
const settle = p => { const r = { done: false, v: undefined }; Promise.resolve(p).then(v => { r.done = true; r.v = v; }, e => { r.done = true; r.err = e; }); return r; };
const has = (ctx, f) => fs.existsSync(path.join(ctx.root, DIR, f)), src = (ctx, f) => has(ctx, f) ? fs.readFileSync(path.join(ctx.root, DIR, f), 'utf8') : '';
const shell = (ctx, d) => !has(ctx, d + '/index.js') || /空壳/.test(src(ctx, d + '/index.js'));
const need = (ctx, l) => { for (const f of l) if (/\.js$/.test(f) ? !has(ctx, f) : shell(ctx, f)) return /\.js$/.test(f) || !has(ctx, f + '/index.js') ? '还没有这个文件：' + f : f + ' 还是空壳'; return ''; };
const FILES = { logic: ['run-pet/actor.js', 'run-pet/sheets.js', 'run-pet/painter.js'], pet: ['run-pet'], ground: ['run-ground'] }, NAME = { logic: '逻辑', pet: 'run-pet', ground: 'run-ground' };
const ok = note => ({ ok: true, note }), no = note => ({ ok: false, note }), nil = note => ({ ok: null, note });
const each = (id, name, kinds, run) => kinds.map((k, i) => ({ id: id + 'abc'[['logic', 'pet', 'ground'].indexOf(k)], name: name + '（' + NAME[k] + '）', needs: FILES[k], run: ctx => run(ctx, k) }));
/* 气泡的框，从 wxml 的 style 里读（left/right/top/bottom/width/height 都是 px）；读不出来给 null。
   脸：身子中线两边各四分之一宽，从头顶往下 8%～45% */
const css = t => { const o = {}; String(t || '').replace(/(left|right|top|bottom|width|height)\s*:\s*(-?[\d.]+)px/g, (_, k, v) => { o[k] = +v; }); return o; };
function bubble(inst, env) { const n = inst.find(q => /say|bub/i.test(String(q.at.class || '')) && String(q.at.style || '').includes('px'))[0]; if (!n) return null; const c = css(n.at.style), W = env.size.w, H = env.size.h, t = require('./wxml.js').text(n), lines = inst.find(q => /line/i.test(String(q.at.class || ''))).length || 1, w = c.width || Math.min(200, t.length * 15 / lines + 30), h = c.height || lines * 22 + 22, l = c.left != null ? c.left : c.right != null ? W - c.right - w : null, top = c.top != null ? c.top : c.bottom != null ? H - c.bottom - h : null; return l == null || top == null ? null : { l, t: top, r: l + w, b: top + h, text: t, lines }; }
function covers(u, b) { if (!u || !(b.h > 10)) return 0; const f = { l: b.x - b.w * .25, r: b.x + b.w * .25, t: b.top + b.h * .08, b: b.top + b.h * .45 }, x = Math.min(u.r, f.r) - Math.max(u.l, f.l), y = Math.min(u.b, f.b) - Math.max(u.t, f.t); return x > 0 && y > 0 ? x * y / ((f.r - f.l) * (f.b - f.t)) : 0; }
module.exports = { bubble, covers, DIR, ACTS, open, see, settle, has, src, shell, need, each, ok, no, nil, url };
