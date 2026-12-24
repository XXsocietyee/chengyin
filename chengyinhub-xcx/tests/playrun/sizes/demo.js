'use strict';
// 真外壳里走一道题：开题 → 打开提示 → 答错 → 答对 → 站定，每一步隔一会儿量一次。run.js 在浏览器里调 window.WALK(题, 外观, 宽, 高, 第几趟)。
const { open } = require('../m5-0/stage.js');
const { make } = require('./kits.js');
const { probe, canvasLines } = require('./probe.js');

let now = null;
const scenes = { one: { at: [0], mount(env) { const q = now, P = open(env, { name: q.name, no: q.no, answer: q.answer, kit: q.kit }); if (q.name === 'story') P.kit = q.kit; return P; } } };
const say = (kid, m, d) => kid[m]({ currentTarget: { dataset: d } });

window.WALK = async (raw, look, W, H, trip, o = {}) => {
  const q = now = make(raw, look, trip || 0), out = [], phone = document.getElementById('phone');
  if (o.edit) o.edit(q);
  await SHOT.open({ scene: 'one', look, pal: 'default', pet: 'peng', w: W, h: H });
  const P = SHOT.live, go = (ms) => SHOT.to(SHOT.t + ms), kid = () => P.kid(), D = () => P.s.data; let keep = null, acts = 0;
  const until = async (f, why, max = 9000) => { for (let i = 0; i < max; i += 100) { if (f()) return; await go(100); } throw new Error(`等不到${why}：${JSON.stringify([D().kind, D().phase, D().st && D().st.msg])}`); };
  const look1 = (at) => { const r = probe(P, phone, W, H, keep); r.at = at; r.t = Math.round(SHOT.t); out.push(r); return r; };
  const shot = async (at, ...ms) => { let t = 0; for (const x of ms) { await go(x - t); t = x; look1(at); if (o.shoot && o.shoot.at === at && o.shoot.n === out.filter((r) => r.at === at).length - 1) { window.FAST = false; await redraw(kid()); await window.STOP(); } } };
  // 整份交的，照服务器那样回；逐项判的走假判题器
  // 截图前真的画一帧
  const redraw = async (k) => { if (k) { const q = k.game || k.r || k._e || (k.kick ? k : null); if (q) q.kick(); if (k.play) { const { m } = k.play.state(), t = SHOT.t / 1000; m.dirty = true; m.step(0.001, t); m.draw(t); } } await go(17); };
  const judge = () => {
    if (P.acts.length <= acts) return; acts = P.acts.length; const a = P.acts[acts - 1];
    if (a.type === 'check') { P.judge(); return; }
    const k = P.kit, d = a.payload.detail; if (q.name === 'story') { const n = q.next.shift(); P.set(Object.assign({}, k, n, { version: k.version + 1 })); return; }
    const ok = !(q.right >= 0) || d.index === q.right; if (!ok) P.st.run = Object.assign({}, P.st.run, { stat: Object.assign({}, P.st.run.stat, { hp: P.st.run.stat.hp - 1 }) });
    P.set(Object.assign({}, k, { version: k.version + 1, attempts: k.attempts + 1, feedback: ok ? q.ok : q.no, passed: ok, lastOptionId: d.optionId }, k.type === 'hangman' ? { solved: ok } : null));
  };
  const until2 = async (f, why, max) => until(() => { judge(); return f(); }, why, max);
  const live = () => D().kind && D().area && kid() && ['play', 'wrong'].includes(D().phase);
  await until(live, '开题'); await until(() => { const k = kid(); return { hangman: () => k.play, order: () => k.game && k.game.model.g.ph === 'play', match: () => k.r && k.r.m.g.split, sorting: () => k._e && k._e.model.G && k._e.model.G.ph === 'draw', choice: () => k.m && !k.m.g.intro, 'choice-dot': () => k.scene && k.scene.g.ph === 'play', story: () => k.data.plain || (k.m && k.m.z.st === 'go') }[q.name](); }, '能动');
  await shot('开题', 600);
  for (let i = 0; i < q.hints.length; i += 1) { P.hints = P.hints.concat([q.hints[i]]); P.put(); await shot('打开提示', 300, 900); }

  /* ---------- 手 ---------- */
  const spell = async (text) => { const pl = kid().play, m = pl.model, a = Array.from(text); m.vs.forEach((v) => { if (v.tile) pl.tiles.tap(m.tiles.indexOf(v.tile)); }); for (const v of m.vs) { pl.tapGap(m.vs.indexOf(v)); pl.tiles.tap(m.tiles.findIndex((b) => b.t === a[v.slot] && !b.v)); } await go(200); pl.tapGap(0); };
  const order = async (want) => { const g = () => kid().game.model.g.s.slice().sort((a, b) => a.slot - b.slot).map((s) => String(s.id)); for (let i = 0; i < want.length; i += 1) { const j = g().indexOf(want[i]); if (j !== i) { say(kid(), 'onKey', { slot: j }); await go(120); say(kid(), 'onKey', { slot: i }); await go(500); } } say(kid(), 'onRun', {}); };
  const pair = async (l, r) => { const d = P.kit; say(kid(), 'onKey', { left: false, i: d.right.findIndex((x) => x.id === r) }); await go(60); say(kid(), 'onKey', { left: true, i: d.left.findIndex((x) => x.id === l) }); };
  const cut = async (bad) => { const G = () => kid()._e.model.G, { round } = G(); G().L.rows.forEach((r, i) => { if (i < G().lock) return; const mine = (q.answer.placement[r.id] === `b${round + 1}`) !== (i === bad); if (!G().L.rows[i].side) say(kid(), 'onTap', { i: i }); if ((G().L.rows[i].side > 0) !== mine) say(kid(), 'onTap', { i: i }); }); await go(500); say(kid(), 'onTap', { i: -1 }); };
  const pick = async (i) => { const m = q.name === 'choice' ? 'onPick' : 'onTap'; say(kid(), m, { i }); await go(250); if (P.acts.length === acts && live()) say(kid(), m, { i }); };

  /* ---------- 答错 ---------- */
  const wrong = { hangman: () => { const p = q.kit.pool.filter((c) => !q.answer.includes(c)); const a = Array.from(q.answer), e = q.kit.slots.map((s, i) => (s.kind === 'BLANK' ? i : -1)).filter((i) => i >= 0); e.slice(-p.length).forEach((i, n) => { a[i] = p[n]; }); return spell(a.join('')); }, order: () => order(q.kit.items.map((x) => x.id)), match: () => pair('l1', 'r2'), sorting: () => cut(kid()._e.model.G.L.rows.length - 2), choice: () => pick(q.wrong), 'choice-dot': () => pick(q.wrong) }[q.name];
  if (wrong && q.wrong !== -1) {
    const s0 = D().receipt.seq, hp = P.st.run.stat.hp; await wrong(); await until2(() => P.st.run.stat.hp < hp || D().receipt.seq > s0, '判错');
    await until2(() => D().phase !== 'judging' && (D().st.msg || D().bare || q.name === 'choice'), '那句话');
    await shot('答错', 500, 900, 1300, 1700, 2100, 2500, 2900, 3300, 3700);
    await go(900);
  }

  /* ---------- 答对 ---------- */
  if (o.shoot) window.FAST = !['答对', '站定'].includes(o.shoot.at);   // 成品图要真的画出来
  const grab = () => { const k = kid(); if (k && !D().st.read) { const l = canvasLines(k, D().kind, W, true); if (l.length) keep = { lines: l, at: null }; } const at = P.s._m.view().at; if (at && keep) keep.at = at; };
  const done = () => { judge(); grab(); return D().st.read && D().view.show; };
  if (q.name === 'story') {
    for (let n = 0; !D().st.read; n += 1) {
      if (n) { await until2(() => { const k = kid(); return k.data.plain || (k.m && k.m.z.st === 'go' && k.m.z.data.stepId === P.kit.stepId); }, '下一段'); await shot('下一段', 600); P.hints = P.hints.concat([q.hints[q.hints.length - 1]]); P.put(); await shot('打开提示', 600); }
      const L = P.kit.options, i = L.reduce((a, x, j) => (x.t.length > L[a].t.length ? j : a), 0), k = kid(), more = q.next.length > 1;
      if (k.data.plain) { say(k, 'onPick', { i }); await go(100); say(k, 'onPick', { i }); } else { say(k, 'onTap', { i }); await until(() => P.acts.length > acts, '写完', 20000); }
      judge(); if (!more) break; await go(400);
    }
  } else if (q.name === 'hangman') await spell(q.answer);
  else if (q.name === 'order') await order(q.answer);
  else if (q.name === 'match') { for (const [l, r] of q.answer) { await pair(l, r); await go(900); judge(); await go(900); } } else if (q.name === 'sorting') { for (;;) { const r = kid()._e.model.G.round; await cut(-1); await until(() => { if (done()) return true; const G = kid() && kid()._e && kid()._e.model.G; return G && G.ph === 'draw' && G.round !== r; }, '下一轮', 20000); if (D().st.read) break; await go(400); await shot('下一轮', 400); } } else await pick(q.right);
  await until(done, '读回复', 20000); if (keep) grab();
  await shot('答对', 500, 900, 1300, 1700, 2100, 2500, 2900); await go(1500); await shot('站定', 600);
  return out;
};
module.exports = { scenes };
