/* 会玩小游戏的机器人。不看实现：小游戏是纯函数，就在副本上往前试几步，挑进度最好（或最坏）的那一手。
   只认框架写明的东西：view 里的进度、东西的位置、示范，state.over 里的输赢。 */
const IDS = ['turn', 'code', 'strike', 'catch', 'hide', 'toss', 'hop', 'pose', 'fit', 'light', 'watch', 'dice', 'd20', 'ask'], W = 390, H = 844;
const ASK = { open: '想问什么就问。', more: '讲完了。', items: [{ q: '你在这儿多久了？', say: '久到我也数不清。' }, { q: '你喜欢什么天？', say: '有风的天。你呢？', back: [{ t: '我也是', say: '那咱们一样。' }] }] };
const LEG = id => ({ thing: { turn: 'gramo', code: 'telegraph', strike: 'clock', catch: 'rail', hide: 'portico', toss: 'mailbox', pose: 'camera', fit: 'frame' }[id] || 'gate', part: 'key', play: id, count: 6, stop: 1, cover: 'column', ask: ASK });
const start = (g, id, seed, o) => g.start({ seed, w: W, h: H, lv: 0, leg: LEG(id), ask: ASK, reduced: false, ...o });
/* 走一段手势 [[等多少毫秒, 事件]…]；o.space 时事件按地面坐标给 */
const conv = (ev, o) => { if (ev.x == null) return ev; if (!o.ground) return ev; const g = o.space.toGround(o.v, ev.x, ev.y); return { ...ev, x: g.x, near: g.near }; };
function run(g, s, mac, o, step = 16, each) { let t = o.t || 0; for (const [ms, ev] of mac) { for (let l = ms; l > 0; l -= step) { s = g.step(s, Math.min(l, step)) || s; each && each(s); if (s.over) return s; } t += ms; if (ev) s = g.input(s, conv({ t, ...ev }, o)) || s; if (s.over) return s; } return s; }
const things = v => v.things || v.items || [], prog = v => v.prog || v.pips || null;
function at(o, p) { const q = o.space.toScreen(o.v, p); return { x: q.x, y: q.y - (p.lift || 0) * (o.ground ? q.y - o.v.hor : q.tall) }; }
function moves(v, o, id) {
  const M = [[[160, null]]], down = (p, ms) => [[0, { type: 'down', ...p }], [ms, { type: 'up', ...p }]], mid = { x: W / 2, y: H * .6 }, th = things(v).filter(t => t.x != null && t.near != null).slice(0, 14), h = v.hint, hs = h ? (Array.isArray(h.at) ? h.at : h.x != null ? [h] : []) : [];
  if (v.btn) v.btn.hold ? M.push([[0, { type: 'hold', on: true }], [160, null]], [[0, { type: 'hold', on: false }], [160, null]]) : M.push([[0, { type: 'btn' }], [60, null]]);
  if (v.options && v.options.length || id === 'ask') M.push([[0, { type: 'pick', i: 0 }], [60, null]]); const pts = [];
  hs.concat(h && h.to ? [h.to] : []).forEach(p => p.near != null && pts.push(at(o, p))); th.forEach(t => { const p = at(o, t); pts.push(p); });
  if (id === 'fit') pts.slice().forEach(p => { for (const d of [-20, -46, -70, 20, 46]) pts.push({ x: p.x, y: p.y + d }); }); if (id === 'hide') for (const k of [.17, .5, .83]) pts.push({ x: W * k, y: H * .5 }); if (id === 'hop') for (const x of [.2, .35, .65, .8]) for (const y of [.55, .62, .85, .92]) pts.push({ x: W * x, y: H * y }); if (id === 'catch') for (let k = .08; k < 1; k += .14) pts.push({ x: W * k, y: H * .8 }); pts.push(mid);
  if (id === 'code') M.push(down(mid, 100), down(mid, 380)); else if (id === 'toss') for (const vx of [-.25, -.1, 0, .1, .25]) for (const up of [160, 60]) M.push([[0, { type: 'down', x: W / 2, y: H * .8 }], [50, { type: 'move', x: W / 2 + vx * up / 2, y: H * .8 - up / 2 }], [50, { type: 'up', x: W / 2 + vx * up, y: H * .8 - up }]]);
  else if (id === 'turn') { const c = hs[0] && hs[0].near != null ? at(o, hs[0]) : pts[0] || mid; for (const sp of [6, -6, 14]) { const m = [[0, { type: o.held ? 'move' : 'down', x: c.x + 70 * Math.cos(o.a || 0), y: c.y + 70 * Math.sin(o.a || 0) }]]; for (let k = 1; k <= 20; k++) { const a = (o.a || 0) + sp * k * .032; m.push([32, { type: 'move', x: c.x + 70 * Math.cos(a), y: c.y + 70 * Math.sin(a) }]); } m.turn = sp * .64; M.push(m); } }
  else pts.forEach(p => { M.push(down(p, 60)); }); return M;
}
function score(s, v, sign) { if (s.over) return s.over.win ? 20 : -20; const p = prog(v), n = p ? p.n / (p.of || 1) - (p.him || 0) / (p.of || 1) : 0, a = v.pet && (v.pet.act || (Array.isArray(v.pet.pose) ? v.pet.pose[0] : v.pet.pose)); return n * 5 + (v.bar || 0) * 5 + (sign < 0 && a === 'sad' ? -.2 : sign > 0 && a === 'sad' ? -.2 : 0); }
/* sign 1 想赢，-1 想输 */
function play(g, id, sign, seed, o = {}, max = 200000) {
  let s = start(g, id, seed, o.start), t = 0, r = seed * 7 + 1; const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647, ctx = { ...o, a: 0, held: 0 }, hz = id === 'fit' ? 3200 : id === 'catch' ? 1500 : id === 'watch' ? 2400 : 2000;
  while (!s.over && t < max) { ctx.t = t; const v = g.view(s), M = moves(v, ctx, id); let best = null, bs = -1e9; const base = [];
    for (const m of M) { let q = run(g, s, m, ctx, 50); const used = m.reduce((a, b) => a + b[0], 0); if (!q.over) q = run(g, q, [[hz - used, null]], ctx, 80); const c = sign * score(q, g.view(q), sign) + (m === M[0] ? 0 : .01) + rnd() * .005; base.push(c); if (c > bs) { bs = c; best = m; } }
    if (id === 'turn') { if (best.turn) { ctx.a += best.turn; ctx.held = 1; } else ctx.held = 0; } const len = Math.max(48, best.reduce((a, b) => a + b[0], 0)); s = run(g, s, best, ctx, 16, o.each); if (!s.over) s = run(g, s, [[48, null]], ctx, 16, o.each); t += len + 48; }
  return s;
}
module.exports = { IDS, ASK, LEG, start, run, play, things, prog, conv };
