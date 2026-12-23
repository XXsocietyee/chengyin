/* 盖在画布上的普通视图：字、气泡、加成图标、箭头、再掷和认了。这里只算样子和位置，set(补丁) 由外面交给 setData。
   一帧最多交一次。飞的东西走自己的路线，每帧改一条 transform。 */
'use strict';
const path = require('./path.js'), { layout, len } = require('./bubble.js');
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), px = v => Math.round(v * 10) / 10 + 'px';
const WIDE = { hp: 28, deed: 42, clue: 46, side: 42 };

function createUi(o) {
  const { W, H, safe, look, clock, set, icons } = o, still = !!o.reduced, go = path(look);
  let patch = {}, dirty = false, row = [], jobs = new Set(), fast = false, bubT = 0, bub = { on: false, text: '', fit: null, room: -1 }, trails = [], trailId = 0, stars = [], spots = [], last = {};
  const put = (k, v) => { if (last[k] === v) return; last[k] = v; patch[k] = v; dirty = true; };
  const tween = (ms, f, done) => { if (!(ms > 0)) { f(1); done && done(); return; } jobs.add({ t: 0, ms, f, done }); };

  /* 一排图标各在哪儿：和 index.wxss 里的宽度、间距对应 */
  function place() {
    const many = row.length > 8, gap = many ? 2 : 7, w = row.map(b => (many && b.k !== 'hp' && b.k !== 'clue' ? 36 : WIDE[b.k] || 42)), all = w.reduce((a, b) => a + b, 0) + gap * Math.max(0, row.length - 1);
    let x = (W - all) / 2; const y = H - safe - 34 - 64 - 22; spots = w.map(q => { const c = { x: x + q / 2, y }; x += q + gap; return c; });
  }
  /* 从 a 飞到 b()，后面拖一点尾巴 */
  function lob(a, b, ms, s1, key, done) {
    let j = 0;
    tween(ms, u => {
      const c = b(), q = go(u, c.x - a.x, c.y - a.y), s = 1 + Math.sin(u * Math.PI) * 0.22 - (1 - s1) * u * u * u;
      put(key, `transform:translate(${px(q[0])},${px(q[1])}) rotate(${Math.round(q[2])}deg) scale(${Math.round(s * 1000) / 1000});z-index:6`);
      if (u * 7 > j && u < 0.9 && ms > 0) { j++; trails.push({ id: ++trailId, x: Math.round(a.x + q[0]), y: Math.round(a.y + q[1]), t: 0 }); put('trails', trails.map(t => ({ id: t.id, x: t.x, y: t.y }))); }
    }, done);
  }
  const ui = {
    lead(t) { put('lead', (t || '').split('\n').filter(Boolean).slice(0, 2).map((l, j) => ({ id: j, c: [...l].map((s, i) => ({ id: i, s, d: 450 + (i + j * 5) * 42 })) }))); put('leadText', (t || '').replace(/\n/g, '，')); put('leadBye', false); },
    say(t, ms) { bubT = 0; if (!t) { bub.on = false; put('bubOn', false); return; } bub = { on: true, text: t, fit: null, room: -1 }; put('bubText', t); put('bubOn', true); if (ms !== 0) bubT = clock.now() + (ms || 1600 + t.length * 110); },
    row(list) { row = list; place(); put('row', list.map((b, i) => ({ id: i, k: b.k, n: b.n, src: icons(b), used: false, s: '' }))); row.forEach((b, i) => { last[`row[${i}].s`] = ''; last[`row[${i}].used`] = false; }); put('rowCls', list.length > 8 ? 'many' : ''); },
    hit(i) { put(`row[${i}].used`, true); },
    fly(i, ms, s1, leap, to) { if (leap) put('leapAt', i); if (spots[i]) lob(spots[i], to, ms, s1, `row[${i}].s`); },
    refill() { row.forEach((b, i) => { put(`row[${i}].s`, ''); put(`row[${i}].used`, false); }); put('leapAt', -1); put('rowCls', (row.length > 8 ? 'many ' : '') + 'refill'); },
    hush() { put('rowCls', (row.length > 8 ? 'many ' : '') + 'hush'); }, bye() { put('rowCls', (row.length > 8 ? 'many ' : '') + 'bye'); },
    hand(on) { put('hand', on); put('sr', on); if (on) put('leadBye', false); },
    cast() { put('hand', false); put('sr', false); put('leadBye', true); },
    ask(n) { put('ask', n || 0); put('askStars', Array.from({ length: n || 0 }, (_, i) => i)); if (!n) put('askHint', ''); },
    askHint(on) { if (still) put('askHint', on ? 'still' : ''); else put('askHint', last.askHint === 'a' ? 'b' : 'a'); },
    burn(n, gap, ms, to) {
      const y = H - safe - 34 - 54, step = n > 3 ? 19 : 28; stars = Array.from({ length: n }, (_, i) => ({ x: W / 2 + (i - (n - 1) / 2) * step, y, id: i }));
      put('stars', stars.map(s => ({ id: s.id, x: s.x, y: s.y, on: true, s: '' }))); stars.forEach((s, i) => { last[`stars[${i}].on`] = true; tween(i * gap * (ms ? 1 : 0), () => {}, () => lob(s, to, ms, 0.5, `stars[${i}].s`, () => put(`stars[${i}].on`, false))); });
    },
    /* 从故事里飞来的那颗、飞回去的那颗 */
    dot(d) { put('dotOn', !!d); if (!d) return; put('dotCls', d.cls || ''); put('dotNum', d.num || ''); put('dotStyle', `transform:translate(${px(d.x - 70)},${px(d.y - 70)}) scale(${Math.round(d.z * 1000) / 1000}) rotate(${Math.round(d.r)}deg)`); },
    arrive(from, home, ms) { const s = Math.max(0.1, from.w / 140), x0 = from.x + from.w / 2, y0 = from.y + from.w / 2; tween(ms, u => { const e = u * u * (3 - 2 * u); ui.dot({ x: x0 + (home.x - x0) * e, y: y0 + (home.y - y0) * e - Math.sin(u * Math.PI) * 74, z: s + (1 - s) * u * u, r: u * u * 380 }); }, () => ui.dot(null)); },
    leave(from, at, r, done) { const s0 = at.r / 66, s1 = from.w / 140, x1 = from.x + from.w / 2, y1 = from.y + from.w / 2, cls = r.lucky ? 'luck' : r.ok ? 'ok' : 'no'; tween(420, u => { const e = u * u * (3 - 2 * u); ui.dot({ x: at.x + (x1 - at.x) * e, y: at.y + (y1 - at.y) * e - Math.sin(u * Math.PI) * 40, z: s0 + (s1 - s0) * e, r: e * -360, cls, num: String(r.total) }); }, done); },
    /* 镜头凑近：地面、宠物、骰子两块画布一起放大。字和按钮不动 */
    lens(l) { put('lens', l.z === 1 && !l.up ? '' : `transform-origin:${px(l.x)} ${px(l.y)};transform:translateY(${px(-l.up)}) scale(${l.z})`); },
    /* 图没取到：换成爪印 */
    lost(i, src) { put(`row[${i}].src`, src); },
    flats(a) { a.forEach((q, i) => put(i ? 'flatB' : 'flatA', q)); },
    tween, hurry() { fast = true; }, calm() { fast = false; },
    /* 每帧：气泡跟着头走，底边在头顶上面，只往上长；箭头在骰子上面 */
    step(ms, head, die) {
      [...jobs].forEach(j => { j.t += ms * (fast ? 5 : 1); const u = Math.min(1, j.t / j.ms); if (u === 1) jobs.delete(j); j.f(u); if (u === 1 && j.done) j.done(); });
      if (trails.length) { const n = trails.length; trails.forEach(t => { t.t += ms; }); trails = trails.filter(t => t.t < 320); if (trails.length !== n && (!trails.length || n - trails.length > 2)) put('trails', trails.map(t => ({ id: t.id, x: t.x, y: t.y }))); }
      if (bubT && clock.now() > bubT) { bubT = 0; bub.on = false; put('bubOn', false); }
      if (bub.on && head) {
        const room = Math.round((head.top - 12) / 4) * 4; if (room !== bub.room) { bub.room = room; bub.fit = layout(bub.text, { W, bottom: room, top: o.top || 0, cap: o.cap }); put('bubLines', bub.fit.lines.join('\n')); }
        const f = bub.fit, w = f.w, x = clamp(head.x + 18, w / 2 + 14, Math.max(w / 2 + 14, f.right - w / 2)), y = head.top - 12 - f.h, tip = clamp(head.x - x, -w / 2 + 22, w / 2 - 22), st = `width:${w}px;height:${f.h}px;padding:${f.py}px ${f.px}px;font-size:${f.size}px;line-height:${f.lh}px;`;
        if (Math.abs((ui.bx || 0) - x) + Math.abs((ui.by || 0) - y) > 0.8 || ui.bs !== st) { ui.bx = x; ui.by = y; ui.bs = st; put('bubStyle', `${st}transform:translate(${px(x - w / 2)},${px(y)})`); put('tip', px(w / 2 + tip - 7)); }
      }
      if (last.hand && die) { const x = Math.round(die.x), y = Math.round(die.y - die.r - 74); put('arrowStyle', `transform:translate(${x - 31}px,${y}px)`); }
    },
    flush() { if (!dirty) return; const p = patch; patch = {}; dirty = false; set(p); },
    get spots() { return spots; }, get bub() { return Object.assign({}, bub.fit, { x: ui.bx, y: ui.by, on: bub.on, text: bub.text }); }, get busy() { return jobs.size; },
    free() { jobs.clear(); trails = []; patch = {}; dirty = false; }
  };
  return ui;
}
module.exports = { createUi, len };
