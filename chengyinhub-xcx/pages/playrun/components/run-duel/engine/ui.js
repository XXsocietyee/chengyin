/* 盖在画布上的普通视图：字、气泡、加成图标、箭头、再掷和认了。这里只算样子和位置，set(补丁) 由外面交给 setData。
   一帧最多交一次。飞的东西走自己的路线，每帧改一条 transform。 */
'use strict';
const { path } = require('../../run-open/engine/path.js'), { back, home, fall } = require('./ease.js'), { layout, len, read } = require('./bubble.js'), { word } = require('../../run-win/engine/word.js');
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), px = v => Math.round(v * 10) / 10 + 'px';
/* 加成那一排：一样一颗图形配「+几」。图形多宽、数字多宽、两样隔多远；H：离底多高（引导那句的上面），矮屏另一个 */
const ICON = 34, SLIP = 46, NUM = 38, GAP = 12, UP = 144, UPLOW = 122;

function createUi(o) {
  const { W, H, safe, look, clock, set, icons } = o, still = !!o.reduced, go = path(look);
  let patch = {}, dirty = false, row = [], jobs = new Set(), fast = false, bubT = 0, bub = { on: false, text: '', rest: '', fit: null, room: -1 }, trails = [], trailId = 0, stars = [], spots = [], last = {};
  const put = (k, v) => { if (last[k] === v) return; last[k] = v; patch[k] = v; dirty = true; };
  const cell = (k, i, v) => { const a = last[k] || []; if (a[i] === v) return; const b = a.slice(); b[i] = v; put(k, b); };   // 一排里的一个
  const tween = (ms, f, done) => { if (!(ms > 0)) { f(1); done && done(); return; } jobs.add({ t: 0, ms, f, done }); };

  /* 尾巴上那一点：300 毫秒里淡掉、缩小；纸本那块方的顺便转正 */
  const wisp = ms => { const e = fall(ms / 300), r = v => Math.round(v * 1000) / 1000; return `opacity:${r(0.6 * (1 - e))};transform:${look === 'paper' ? `rotate(${r(30 * (1 - e))}deg) ` : ''}scale(${r(1 - 0.8 * e)})`; }, tail = () => put('trails', trails.map(t => ({ id: t.id, x: t.x, y: t.y, s: wisp(t.t) })));

  /* 一排图形各在哪儿：和 index.wxss 里的宽度、间距对应。row 是一点一份的加成，kin 是摆出来的几样，of 是每一份归哪一样 */
  let kin = [], of = []; const mid = H - safe - (H < 620 ? UPLOW : UP);
  function place() {
    kin = []; of = row.map(b => { let g = kin.findIndex(k => k.k === b.k); if (g < 0) { g = kin.length; kin.push({ k: b.k, n: 0, src: b.k === 'deed' ? icons({ k: 'deed' }) : icons(b) }); } kin[g].n += b.n; return g; });
    const w = kin.map(k => (k.k === 'clue' ? SLIP : ICON)), all = w.reduce((a, b) => a + b + NUM, 0) + GAP * Math.max(0, kin.length - 1); let x = (W - all) / 2; kin.forEach((k, i) => { k.x = x + w[i] / 2; x += w[i] + NUM + GAP; }); spots = of.map(g => ({ x: kin[g].x, y: mid }));
  }
  /* 从 a 飞到 b()，后面拖一点尾巴 */
  function lob(a, b, ms, s1, key, i, done) {
    let j = 0;
    tween(ms, u => {
      const c = b(), q = go(u, c.x - a.x, c.y - a.y), s = 1 + Math.sin(u * Math.PI) * 0.22 - (1 - s1) * u * u * u;
      cell(key, i, `transform:translate(${px(q[0])},${px(q[1])}) rotate(${Math.round(q[2])}deg) scale(${Math.round(s * 1000) / 1000});z-index:6`);
      if (u * 7 > j && u < 0.9 && ms > 0) { j++; trails.push({ id: ++trailId, x: Math.round(a.x + q[0]), y: Math.round(a.y + q[1]), t: -1 }); }
    }, done);
  }
  /* 用掉一份：那一样的数字减下去 */
  let gone = []; const spend = i => { if (gone[i]) return; gone[i] = true; cell('left', of[i], Math.max(0, last.left[of[i]] - row[i].n)); };
  /* 排这一句：放不下的留在 rest 里，停够读完的时间再换，点一下提前换。留 10 给它跳起来；跳得再高，也只缩这一句，不来回变 */
  const HOP = 10, span = () => { bubT = bub.rest ? clock.now() + read(bub.text) : bub.ms === 0 ? 0 : clock.now() + (bub.ms || 1600 + bub.text.length * 110); };
  function set1(bottom) { const f = layout(bub.text, { W, bottom, top: o.top || 0, cap: o.cap }), more = bub.rest; bub.fit = f; bub.text = f.text; bub.rest = f.rest + more; put('bubLines', f.lines.join('\n')); put('bubMore', !!bub.rest); if (f.rest && !more) span(); }
  const turn = () => { Object.assign(bub, { text: bub.rest, rest: '', fit: null, room: -1 }); span(); };
  const ui = {
    put, rowTop: mid - 22,
    next() { if (bub.on && bub.rest) turn(); },
    say(t, ms) { bubT = 0; if (!t) { bub.on = false; put('bubOn', false); return; } bub = { on: true, text: String(t), rest: '', fit: null, room: -1, ms }; put('bubOn', true); span(); },
    /* 输赢大字。q 不给就退下去 */
    big(q) { put('big', q ? word(Object.assign({ W, H, safe }, q)) : last.big ? Object.assign({}, last.big, { cls: last.big.cls + ' off' }) : null); },
    row(list) { row = list; gone = []; place(); put('row', kin.map((k, i) => ({ id: i, k: k.k, n: k.n, src: k.src }))); put('left', kin.map(k => k.n)); put('bits', row.map((b, i) => ({ id: i, k: b.k, src: kin[of[i]].src, x: spots[i].x, y: mid }))); put('fly', list.map(() => '')); put('used', list.map(() => false)); put('rowCls', ''); },
    hit(i) { spend(i); cell('used', i, true); },
    fly(i, ms, s1, to) { if (!spots[i]) return; spend(i); lob(spots[i], to, ms, s1, 'fly', i); },
    /* 收回来：每样从它飞到的地方，一样接一样退回原位，数字跟着加回去 */
    refill() {
      put('rowCls', '');
      row.forEach((b, i) => {
        const m = /translate\(([-\d.]+)px,([-\d.]+)px\) rotate\(([-\d.]+)deg\) scale\(([\d.]+)\)/.exec(last.fly[i] || ''), end = () => { cell('fly', i, ''); if (gone[i]) { gone[i] = false; cell('left', of[i], last.left[of[i]] + b.n); } }; cell('used', i, false); if (still || !m) { end(); return; }
        const [x, y, r, s] = m.slice(1).map(Number), at = u => { if (u === 1) return end(); const e = back(u); cell('fly', i, `transform:translate(${px(x * (1 - e))},${px(y * (1 - e))}) rotate(${Math.round(r * (1 - e))}deg) scale(${Math.round((s + (1 - s) * e) * 1000) / 1000});opacity:${Math.round(e * 100) / 100}`); };
        at(0); tween(i * 26, () => {}, () => tween(300, at));
      });
    },
    hush() { put('rowCls', 'hush'); }, bye() { put('rowCls', 'bye'); },
    /* keep：手正按在骰子上。sr 那块盖在骰子上，按着的时候拆掉它，后面的移动和松手就收不到了 */
    hand(on, keep) { put('hand', on); if (!keep) put('sr', on); if (on) put('arrow', true); else if (last.arrow) tween(220, () => {}, () => { if (!last.hand) put('arrow', false); }); },
    cast() { ui.hand(false); },
    ask(n) { put('ask', n || 0); put('askStars', Array.from({ length: n || 0 }, (_, i) => ({ id: `s${i}` }))); if (!n) put('askHint', ''); },
    askHint(on) { put('askHint', !on ? '' : still ? 'still' : 'go'); },
    burn(n, gap, ms, to) {
      /* 从按钮上那几颗原来的位置出发：和 index.wxss 里 dz__stars 的大小、换行对应 */
      const d = n > 2 ? 19 : n > 1 ? 27 : 32, per = n === 4 ? 2 : 3, rows = Math.ceil(n / per), top = H - safe - 34 - 44 - (rows * (d + 1) + 4 + 15) / 2;
      stars = Array.from({ length: n }, (_, i) => { const r = Math.floor(i / per), k = Math.min(per, n - r * per); return { x: W / 2 + (i % per - (k - 1) / 2) * (d + 1), y: top + (r + 0.5) * (d + 1), d, id: i }; });
      put('stars', stars.map(s => ({ id: s.id, x: s.x, y: s.y, d: s.d }))); put('starFly', stars.map(() => '')); stars.forEach((s, i) => tween(i * gap * (ms ? 1 : 0), () => {}, () => lob(s, to, ms, 0.5, 'starFly', i, () => cell('starFly', i, 'display:none'))));
    },
    /* 从故事里飞来的那颗、飞回去的那颗 */
    dot(d) { put('dotOn', !!d); ui.now = d || null; if (!d) return; ui.dotX = d.x; put('dotCls', d.cls || ''); put('dotNum', d.num || ''); put('dotStyle', `transform:translate(${px(d.x - 70)},${px(d.y - 70)}) scale(${Math.round(d.z * 1000) / 1000}) rotate(${Math.round(d.r)}deg)${d.o < 1 ? ';opacity:' + Math.round(d.o * 100) / 100 : ''}`); },
    arrive(from, home, ms) { const s = Math.max(0.1, from.w / 140), x0 = from.x + from.w / 2, y0 = from.y + from.w / 2; tween(ms, u => { const e = u * u * (3 - 2 * u); ui.dot({ x: x0 + (home.x - x0) * e, y: y0 + (home.y - y0) * e - Math.sin(u * Math.PI) * 74, z: s + ((home.z || 1) - s) * u * u, r: u * u * 380 }); }, () => ui.dot(null)); },
    leave(from, at, r, done) { const s0 = at.r / 66, s1 = from.w / 140, x1 = from.x + from.w / 2, y1 = from.y + from.w / 2, cls = r.lucky ? 'luck' : r.ok ? 'ok' : 'no'; tween(420, u => { const e = u * u * (3 - 2 * u); ui.dot({ x: at.x + (x1 - at.x) * e, y: at.y + (y1 - at.y) * e - Math.sin(u * Math.PI) * 40, z: s0 + (s1 - s0) * e, r: e * -360, cls, num: String(r.total) }); }, done); },
    /* 按了返回：飞着的都停下。骰子还在从故事里飞来的路上，就从这儿掉头；to 没有就原地缩没 */
    home(to, ms) {
      jobs.clear(); fast = false; bubT = 0; trails = []; put('trails', trails); put('stars', []); const d = ui.now; if (!d) return;
      const x1 = to ? to.x : d.x, y1 = to ? to.y : d.y, z1 = to ? to.w / 140 : 0; tween(ms, u => { const e = home(u); ui.dot({ x: d.x + (x1 - d.x) * e, y: d.y + (y1 - d.y) * e, z: d.z + (z1 - d.z) * e, r: d.r * (1 - e) }); });
    },
    /* 镜头凑近：地面、宠物、骰子两块画布一起放大。字和按钮不动 */
    lens(l) { put('lens', l.z === 1 && !l.up ? '' : `transform-origin:${px(l.x)} ${px(l.y)};transform:translateY(${px(-l.up)}) scale(${l.z})`); },
    /* 进场时整个场面往下低多少 */
    sink(v) { put('lens', v ? `transform:translateY(${px(v)})` : ''); },
    /* 图没取到：换成爪印 */
    lost(i, src) { cell('row', i, Object.assign({}, last.row[i], { src })); last.bits.forEach((b, j) => { if (of[j] === i) cell('bits', j, Object.assign({}, b, { src })); }); },
    flats(a) { a.forEach((q, i) => put(i ? 'flatB' : 'flatA', q)); },
    tween, hurry() { fast = true; }, calm() { fast = false; },
    /* 每帧：气泡跟着头走，底边在头顶上面，只往上长；tip：箭头从哪儿升起、升多高 */
    step(ms, head, tip) {
      [...jobs].forEach(j => { j.t += ms * (fast ? 5 : 1); const u = Math.min(1, j.t / j.ms); if (u === 1) jobs.delete(j); j.f(u); if (u === 1 && j.done) j.done(); });
      if (trails.length) { trails.forEach(t => { t.t = t.t < 0 ? 0 : t.t + ms; }); trails = trails.filter(t => t.t < 300); tail(); }
      if (bubT && clock.now() > bubT) { if (bub.rest) turn(); else { bubT = 0; bub.on = false; put('bubOn', false); } }
      if (bub.on && head) {
        const room = Math.round((head.top - 12) / 4) * 4; if (room !== bub.room) { bub.room = room; if (!bub.fit) set1(room - HOP); if (room - (o.top || 0) < bub.fit.h || (bub.fit.right > W - 20 && o.cap && room - bub.fit.h < o.cap.bottom + 4)) set1(room); }
        const f = bub.fit, w = f.w, x = clamp(head.x + 18, w / 2 + 14, Math.max(w / 2 + 14, f.right - w / 2)), y = head.top - 12 - f.h, beak = clamp(head.x - x, -w / 2 + 22, w / 2 - 22), st = `min-width:${px(w)};min-height:${f.h}px;padding:${f.py}px ${f.px}px;font-size:${f.size}px;line-height:${f.lh}px;`;
        if (Math.abs((ui.bx || 0) - x) + Math.abs((ui.by || 0) - y) > 0.8 || ui.bs !== st) { ui.bx = x; ui.by = y; ui.bs = st; put('bubStyle', `${st}transform:translate(${px(x - w / 2)},${px(y + f.h - H)})`); put('tip', px(w / 2 + beak - 7)); }
      }
      if (last.hand && tip) put('arrowStyle', `height:${Math.round(tip.go / tip.k)}px;transform-origin:31px 31px;transform:translate(${Math.round(tip.x) - 31}px,${Math.round(tip.y) - 31}px)${tip.k < 1 ? ` scale(${Math.round(tip.k * 100) / 100})` : ''}${tip.off ? ';opacity:0' : ''}`);
    },
    flush() { if (!dirty) return; const p = patch; patch = {}; dirty = false; set(p); },
    get spots() { return spots; }, get bub() { return Object.assign({}, bub.fit, { x: ui.bx, y: ui.by, on: bub.on, text: bub.text, rest: bub.rest }); }, get busy() { return jobs.size; },
    free() { jobs.clear(); trails = []; patch = {}; dirty = false; }
  };
  put('big', null);   // 上一场的大字别留到这一场
  return ui;
}
module.exports = { createUi, len };
