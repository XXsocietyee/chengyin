/* 盖在画布上的普通视图：字、气泡、加成图标、箭头、再掷和认了。这里只算样子和位置，set(补丁) 由外面交给 setData。
   一帧最多交一次。飞的东西走自己的路线，每帧改一条 transform。 */
'use strict';
const { path } = require('./path.js'), { back, home } = require('./ease.js'), { layout, len, read } = require('./bubble.js'), { word } = require('../../run-win/engine/word.js');
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), px = v => Math.round(v * 10) / 10 + 'px';
/* 加成那一排：一样一颗图形配「+几」。图形多宽、数字多宽、两样隔多远；H：离底多高（引导那句的上面），矮屏另一个 */
const ICON = 34, SLIP = 46, NUM = 38, GAP = 12, UP = 144, UPLOW = 122, TIGHT = 33;   // TIGHT：样数多了，数字收窄、中间不留空，再整排缩到放得下
const { key } = require('./fields.js');

function createUi(o) {
  const { W, H, safe, look, clock, set, icons } = o, still = !!o.reduced, go = path(look);
  let patch = {}, dirty = false, row = [], jobs = new Set(), fast = false, bubT = 0, bub = { on: false, text: '', rest: '', fit: null, room: -1 }, stars = [], spots = [], last = {};
  const put = (k, v) => { if (last[k] === v) return; last[k] = v; patch[k] = v; dirty = true; };
  const cell = (k, i, v) => { const a = last[k] || []; if (a[i] === v) return; const b = a.slice(); b[i] = v; put(k, b); };   // 一排里的一个
  const tween = (ms, f, done) => { if (!(ms > 0)) { f(1); done && done(); return; } jobs.add({ t: 0, ms, f, done }); };

  /* 一排图形各在哪儿：和 index.wxss 里的宽度、间距对应。row 是一点一份的加成，kin 是摆出来的几样，of 是每一份归哪一样 */
  let kin = [], of = [], zoom = 1; const mid = H - safe - (H < 620 ? UPLOW : UP);
  function place() {
    kin = []; of = row.map(b => { const id = key(b); let g = kin.findIndex(k => k.id === id); if (g < 0) { g = kin.length; kin.push({ id, k: b.k, n: 0, t: b.label || '', src: b.k === 'deed' ? icons({ k: 'deed' }) : icons(b) }); } kin[g].n += b.n; return g; });
    const w = kin.map(k => (k.k === 'clue' ? SLIP : ICON)), sum = (n, g) => w.reduce((a, b) => a + b + n, 0) + g * Math.max(0, kin.length - 1), dense = sum(NUM, GAP) > W - 8, num = dense ? TIGHT : NUM, gap = dense ? 0 : GAP, all = sum(num, gap); zoom = Math.min(1, (W - 3) / all); let x = -all / 2; kin.forEach((k, i) => { k.x = W / 2 + (x + w[i] / 2) * zoom; x += w[i] + num + gap; }); put('dense', dense); put('rowStyle', zoom < 1 ? `transform:scale(${Math.floor(zoom * 1000) / 1000})` : ''); spots = of.map(g => ({ x: kin[g].x, y: mid }));
  }
  /* 从 a 飞到 b()。后面不拖小点 */
  function lob(a, b, ms, s1, key, i, done, z) {
    tween(ms, u => {
      const c = b(), v = z < 0 ? 1 - u : u, q = go(v, c.x - a.x, c.y - a.y), s = Math.abs(z || 1) * (z < 0 ? 0.5 + 0.5 * u : 1 + Math.sin(u * Math.PI) * 0.22 - (1 - s1) * u * u * u);
      cell(key, i, `transform:translate(${px(q[0])},${px(q[1])}) rotate(${Math.round(q[2])}deg) scale(${Math.round(s * 1000) / 1000});z-index:6`);
    }, done);
  }
  /* 用掉一份：那一样的数字减下去 */
  let gone = []; const spend = i => { if (gone[i]) return; gone[i] = true; cell('left', of[i], last.left[of[i]] - row[i].n); };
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
    row(list) { row = list; gone = []; place(); put('row', kin.map((k, i) => ({ id: i, k: k.k, key: k.id, t: k.t, n: k.n, src: k.src }))); put('left', kin.map(k => k.n)); put('bits', row.map((b, i) => ({ id: i, k: b.k, src: kin[of[i]].src, x: spots[i].x, y: mid }))); put('fly', list.map(() => '')); put('used', list.map(() => false)); put('rowCls', ''); },
    hit(i) { spend(i); if (row[i].n > 0 || !last.fly[i] || still) cell('used', i, true); },
    fly(i, ms, s1, to) { if (!spots[i]) return; spend(i); const out = row[i].n < 0; lob(spots[i], to, ms, s1, 'fly', i, out ? () => cell('used', i, true) : null, out ? -zoom : zoom); },   // 扣的反着走：从骰子上掉下来，落回那一排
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
    hand(on, keep) { put('hand', on); if (!keep) { put('sr', on); if (!on) put('whyOn', on); } if (on) put('arrow', true); else if (last.arrow) tween(220, () => {}, () => { if (!last.hand) put('arrow', false); }); },
    cast() { ui.hand(false); },
    /* 宠物旁边那几行原因 */
    why(list) { put('why', list); put('whyOn', true); },
    ask(n, many, nudge) { put('ask', n || 0); if (n) put('nudge', nudge || 0); put('many', !!many); if (!n) put('askHint', ''); },
    askHint(on) { put('askHint', !on ? '' : still ? 'still' : 'go'); },
    burn(n, gap, ms, to, many) {
      /* 一颗接一颗从按钮上那颗星出发：和 index.wxss 里 dz__star2、dz__star 的大小对应。体力那颗夹在「再掷」和数字中间；旧的那颗在最前面，字宽按 17 号七个字、两个空格、一个数 */
      put('spark', false); const d = many ? 24 : 28, x = 24 + (W - 48 - (last.nudge ? 152 : 84)) / 2 + (many ? 13 : d / 2 - (d + 6 + 17 * 7.2) / 2), y = H - safe - 34 - 28;
      stars = Array.from({ length: n }, (_, i) => ({ x, y, d, id: i }));
      put('stars', stars.map(s => ({ id: s.id, x: s.x, y: s.y, d: s.d }))); put('starFly', stars.map(() => '')); stars.forEach((s, i) => tween(i * gap * (ms ? 1 : 0), () => {}, () => lob(s, to, ms, 0.5, 'starFly', i, () => cell('starFly', i, 'display:none'))));
    },
    /* 花幸运：从「+1」那个钮上的星飞一颗过去 */
    spark(ms, to) { put('spark', true); const q = { id: 0, x: W - 130, y: H - safe - 62, d: 24 }; put('stars', [q]); put('starFly', ['']); lob(q, to, ms, 0.5, 'starFly', 0, () => cell('starFly', 0, 'display:none')); },
    /* 从故事里飞来的那颗、飞回去的那颗 */
    dot(d) { put('dotOn', !!d); ui.now = d || null; if (!d) return; ui.dotX = d.x; put('dotCls', d.cls || ''); put('dotNum', d.num || ''); put('dotStyle', `transform:translate(${px(d.x - 70)},${px(d.y - 70)}) scale(${Math.round(d.z * 1000) / 1000}) rotate(${Math.round(d.r)}deg)${d.o < 1 ? ';opacity:' + Math.round(d.o * 100) / 100 : ''}`); },
    arrive(from, home, ms) { const s = Math.max(0.1, from.w / 140), x0 = from.x + from.w / 2, y0 = from.y + from.w / 2; tween(ms, u => { const e = u * u * (3 - 2 * u); ui.dot({ x: x0 + (home.x - x0) * e, y: y0 + (home.y - y0) * e - Math.sin(u * Math.PI) * 74, z: s + ((home.z || 1) - s) * u * u, r: u * u * 380 }); }, () => ui.dot(null)); },
    leave(from, at, r, done) { const s0 = at.r / 66, s1 = from.w / 140, x1 = from.x + from.w / 2, y1 = from.y + from.w / 2, cls = r.lucky ? 'luck' : r.ok ? 'ok' : 'no'; tween(420, u => { const e = u * u * (3 - 2 * u); ui.dot({ x: at.x + (x1 - at.x) * e, y: at.y + (y1 - at.y) * e - Math.sin(u * Math.PI) * 40, z: s0 + (s1 - s0) * e, r: e * -360, cls, num: String(r.total) }); }, done); },
    /* 按了返回：飞着的都停下。骰子还在从故事里飞来的路上，就从这儿掉头；to 没有就原地缩没 */
    home(to, ms) {
      jobs.clear(); fast = false; bubT = 0; put('stars', []); const d = ui.now; if (!d) return;
      const x1 = to ? to.x : d.x, y1 = to ? to.y : d.y, z1 = to ? to.w / 140 : 0; tween(ms, u => { const e = home(u); ui.dot({ x: d.x + (x1 - d.x) * e, y: d.y + (y1 - d.y) * e, z: d.z + (z1 - d.z) * e, r: d.r * (1 - e) }); });
    },
    /* 镜头凑近：地面、宠物、骰子两块画布一起放大。字和按钮不动 */
    lens(l) { put('lens', l.z === 1 && !l.up ? '' : `transform-origin:${px(l.x)} ${px(l.y)};transform:translateY(${px(-l.up)}) scale(${l.z})`); },
    /* 进场时整个场面往下低多少 */
    sink(v) { put('lens', v ? `transform:translateY(${px(v)})` : ''); },
    /* 图没取到：换成爪印 */
    lost(i, src) { cell('row', i, Object.assign({}, last.row[i], { src })); last.bits.forEach((b, j) => { if (of[j] === i) cell('bits', j, Object.assign({}, b, { src })); }); },
    flats(a) { a.forEach((q, i) => put(['flatA', 'flatB', 'flatC'][i], q)); },
    tween, hurry() { fast = true; }, calm() { fast = false; },
    /* 每帧：气泡跟着头走，底边在头顶上面，只往上长；tip：箭头从哪儿升起、升多高 */
    step(ms, head, tip, side) {
      if (last.whyOn && side) put('whyStyle', `bottom:${H - safe - side + Math.round(Math.max(0, 66 - 22 * last.why.length) * H / 844)}px`);   // 行少就往上让：它说话时手会伸到这儿
      [...jobs].forEach(j => { j.t += ms * (fast ? 5 : 1); const u = Math.min(1, j.t / j.ms); if (u === 1) jobs.delete(j); j.f(u); if (u === 1 && j.done) j.done(); });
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
    free() { jobs.clear(); patch = {}; dirty = false; }
  };
  put('big', null);   // 上一场的大字别留到这一场
  return ui;
}
module.exports = { createUi, len };
