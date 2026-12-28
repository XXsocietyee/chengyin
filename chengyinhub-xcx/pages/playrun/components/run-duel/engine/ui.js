/* 盖在画布上的普通视图：字、气泡、加成那几条、箭头、再掷和认了。这里只算样子和位置，set(补丁) 由外面交给 setData。
   一帧最多交一次。飞的东西走自己的路线，每帧改一条 transform；带字的一直正着。 */
'use strict';
const { BEAT: { trail } } = require('./beat.js'), { ORDER } = require('./fields.js');
const { path } = require('./path.js'), { home } = require('./ease.js'), { layout, len, even, read } = require('./bubble.js'), { big } = require('../../../core/measure.js'), { word } = require('../../run-win/engine/word.js');
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), px = v => Math.round(v * 10) / 10 + 'px';
/* UP、UPLOW：你那颗骰子最低到离底多高，矮屏另一个。
   加成那几条是你的，写在你那颗右边，一条是图形、原因、「+2」：离右边多远、离骰子多远、图形和数字一共几个字宽、两条隔多远；放不下就只留 FEW 条往上滚，掷之前 TURN 毫秒滚一条，滚一遍。停稳 CALM 毫秒才定地方：两颗的要先各就各位 */
const UP = 144, UPLOW = 122, RIGHT = 8, GAP = 7, SIDE = 4, LEAD = 6, FEW = 3, TURN = 1100, CALM = 230;

/* o.edge()：手里那几颗最右到哪 */
function createUi(o) {
  const { W, H, safe, look, clock, set, icons } = o, still = !!o.reduced, go = path(look);
  let patch = {}, dirty = false, jobs = new Set(), fast = false, bubT = 0, bub = { on: false, text: '', rest: '', fit: null, room: -1 }, last = { stars: [], starFly: [] };
  const put = (k, v) => { if (last[k] === v) return; last[k] = v; patch[k] = v; dirty = true; };
  const cell = (k, i, v) => { const a = last[k] || []; if (a[i] === v) return; const b = a.slice(); b[i] = v; put(k, b); };   // 一排里的一个
  const tween = (ms, f, done) => { if (!(ms > 0)) { f(1); done && done(); return; } jobs.add({ t: 0, ms, f, done }); };

  const mid = H - safe - (H < 620 ? UPLOW : UP);
  /* rows 是几条：为什么掷两颗在最上面（lead 是 1），后面是加成。at 是加到第几条，adding：正在加；to 是最下面露着的那条 */
  let raw = [], near = null, wait = 0, rows = [], lead = 0, at = -1, adding = false, to = 0, fs = 14, lh = 20, room = 0, all = true, base = 0, roll = 0, wide = 0;
  const span1 = (a, b) => rows.slice(a, b + 1).reduce((n, q) => n + q.h, 0), many = () => Math.min(FEW, rows.length);
  function lay() {
    const n = rows.length; all = span1(0, n - 1) <= room; if (all) to = n - 1; else if (adding) to = Math.max(at, many() - 1);
    let from = all ? 0 : to - many() + 1; while (from < to && span1(from, to) > room) from++;
    const low = span1(to + 1, n - 1); let y = low - span1(0, n - 1); put('whyAt', rows.map((q, i) => { y += q.h; q.y = -y; const come = !adding || i <= at, on = come && i >= from && i <= to; return `transform:translate(${come ? 0 : 10}px,${y}px);opacity:${on ? 1 : 0}`; }));
  }
  /* 字多大：按你那颗右边空多宽算，长的原因折两行 */
  function size() {
    const free = W - RIGHT - GAP - o.edge(), l = raw; fs = Math.max(12, Math.min(13 * big(), free / (SIDE + Math.min(6, Math.max(3, ...l.map(b => len(b.t))))))); lh = Math.round(fs * 1.3); fs = Math.floor(fs * 10) / 10; wide = 0;
    rows = l.map((b, i) => { const t = even(b.t, Math.max(3, free / fs - SIDE + .05)), n = t.split('\n'), w = (Math.max(...n.map(len)) + SIDE) * fs; wide = Math.max(wide, w); return Object.assign({}, b, { id: i, t, w, h: n.length * lh + LEAD }); });
    put('why', rows.map(({ id, t, n, up, src }) => ({ id, t, n, up, src }))); put('whySize', `font-size:${fs}px;line-height:${lh}px`); put('icon', Math.round(fs * 1.25));
  }
  /* 定地方，定了就不动。near：你那颗停在哪、它那颗、字最低到哪、离骰子多远。和你那颗一样高；碰到骰子就往下让，再不行往上，上面不过它那颗的底；全摆不下就三条三条滚。掷之前骰子会自己跳，右边那一条都空着，不用让 */
  function place() {
    if (base || !near || !rows.length) return; const { die: c, foe, pad } = near, top = foe.y + foe.r + 8, end = adding ? near.floor + 56 : near.floor; let t;
    for (const cut of [false, true]) {
      room = cut ? 0 : Math.floor(end - top); lay(); if (!cut && !all) continue;
      const l = cut ? rows.slice().sort((a, b) => b.h - a.h).slice(0, many()).map(q => ({ h: q.h, w: wide })) : rows, h = l.reduce((n, q) => n + q.h, 0), hi = end - h, t0 = clamp(c.y - h / 2, top, hi); t = t0; if (cut) { room = h; lay(); }
      const ok = v => { let y = v; return v >= top && v <= hi && l.every(q => { const a = y, z = y += q.h; return Math.hypot(Math.max(0, W - RIGHT - q.w - c.x), Math.max(0, a - c.y, c.y - z)) >= c.r + pad; }); };
      let d = 0; if (adding) while (d < H && !ok(t = t0 + d) && !ok(t = t0 - d)) d += 4; if (d >= H) { t = hi; if (!cut) continue; } base = Math.round(t + h); break;
    }
    put('whyStyle', `bottom:${H - safe - base}px`); put('whyOn', true);
  }
  // 心和做成的事逐个摆，合计仍用同一条回执。额外规则继续显示原来的文字原因。
  let tiles = [], flight = 0;
  function strip(list, deeds) {
    tiles = [];
    if (deeds) {
      list.forEach((b, i) => {
        const n = b.k === 'hp' || b.k === 'deed' ? b.n : 1;
        for (let j = 0; j < n; j++) {
          const stop = b.k === 'deed' && deeds[deeds.length - n + j];
          tiles.push({ group: i, k: b.k, src: stop ? icons({ ...b, stop }) : raw[i].src, text: n === 1 && b.n > 1 ? '+' + b.n : '' });
        }
      });
      tiles.sort((a, b) => ORDER[a.k] - ORDER[b.k]);
      const step = Math.min(tiles.length > 8 ? 30 : 36, (W - 48) / Math.max(1, tiles.length));
      tiles.forEach((a, i) => {
        a.id = i; a.x = W / 2 + (i - (tiles.length - 1) / 2) * step; a.y = mid;
        a.delay = i * trail.step; a.ms = trail.refill;
      });
    }
    put('tiles', tiles); put('packed', !!tiles.length); resetTiles();
  }
  function resetTiles() {
    flight++; put('drift', tiles.map(() => '')); put('wake', tiles.map(() => '')); put('dimmed', false); put('returning', false);
  }
  /* 从 a 飞到 b()。edge：横着最右到哪 */
  function lob(a, b, ms, s1, key, i, done, z, flat, edge) {
    tween(ms, u => {
      const c = b(), v = z < 0 ? 1 - u : u, q = go(v, c.x - a.x, c.y - a.y), x = edge === undefined ? q[0] : Math.min(q[0], (edge - a.x) * Math.min(1, v * 8)), s = Math.abs(z || 1) * (z < 0 ? 0.5 + 0.5 * u : 1 + Math.sin(u * Math.PI) * 0.22 - (1 - s1) * u * u * u);
      cell(key, i, `transform:translate(${px(x)},${px(q[1])}) rotate(${flat ? 0 : Math.round(q[2])}deg) scale(${Math.round(s * 1000) / 1000})`);
    }, done);
  }
  /* 排这一句：放不下的留在 rest 里，停够读完的时间再换，点一下提前换。留 10 给它跳起来；跳得再高，也只缩这一句，不来回变 */
  const HOP = 10, span = () => { bubT = bub.rest ? clock.now() + read(bub.text) : bub.ms === 0 ? 0 : clock.now() + (bub.ms || 1600 + bub.text.length * 110); };
  function set1(bottom) { const f = layout(bub.text, { W, bottom, top: o.top || 0, cap: o.cap }), more = bub.rest; bub.fit = f; bub.text = f.text; bub.rest = f.rest + more; put('bubLines', f.lines.join('\n')); put('bubMore', !!bub.rest); if (f.rest && !more) span(); }
  const turn = () => { Object.assign(bub, { text: bub.rest, rest: '', fit: null, room: -1 }); span(); };
  // 补点、体力和幸运共用一条飞行轨迹，先到的收走后仍按原编号更新。
  function star(s, to, ms) {
    lob(s, to, ms, .5, 'starFly', s.id, () => cell('starFly', s.id, 'display:none'));
  }
  const ui = {
    put, rowTop: mid - 22,
    next() { if (bub.on && bub.rest) turn(); },
    say(t, ms) { bubT = 0; if (!t) { bub.on = false; put('bubOn', false); return; } bub = { on: true, text: String(t), rest: '', fit: null, room: -1, ms }; put('bubOn', true); span(); },
    /* 输赢大字。q 不给就退下去 */
    big(q) { if (q) { put('dimmed', false); put('whyOn', false); wait = 0; } put('big', q ? { ...word({ W, H, safe, ...q }), still: !!q.still } : last.big ? Object.assign({}, last.big, { cls: last.big.cls + ' off' }) : null); },
    row(list, q, deeds) {
      lead = q ? 1 : 0; const l = raw = (q ? [q] : []).concat(list.map(b => ({ t: b.label, n: (b.n < 0 ? '−' : '+') + Math.abs(b.n), up: b.n > 0, src: icons(b), k: b.k })));
      size(); adding = false; to = many() - 1; roll = 0; put('bits', list.map((b, i) => ({ id: i, src: l[i + lead].src, x: 0, y: 0 }))); put('fly', list.map(() => '')); put('used', list.map(() => false)); lay(); strip(list, deeds);
    },
    /* 开始加：先只留「为什么掷两颗」，后面的飞一条出来一条 */
    dim() { if (tiles.length) put('dimmed', true); },
    sum() { put('returning', false); adding = true; at = lead - 1; base = 0; wait = still ? 1 : CALM; lay(); },
    hit(i) { if (rows[i + lead].up || still) cell('used', i, true); },
    /* 这一条出来，它的图形从原地飞进骰子（几点写在那一条上，不跟着飞），走在它那颗的左边，不压着「18」「+4」；扣的反着走，从骰子上掉回那一条 */
    fly(i, ms, die, foe) {
      place(); const q = rows[i + lead]; at = Math.max(at, i + lead); lay(); if (!ms) return;
      if (tiles.length) {
        const turn = flight;
        tiles.filter(a => a.group === i).forEach((a, j, group) => {
          // 同项错开发射，同一刻入账。仍按服务器给的一条加成跳一次数字。
          const delay = group.length > 1 && ms !== trail.leap ? (ms - trail.wing) * j / (group.length - 1) : 0;
          const move = (elapsed, scale, alpha) => {
            const p = die(), xy = go(Math.min(1, elapsed), p.x - a.x, p.y - a.y);
            return `opacity:${alpha};transform:translate(${px(xy[0])},${px(xy[1])}) scale(${scale})`;
          };
          tween(ms, u => {
            if (turn !== flight || u * ms <= delay) return;
            const v = (u * ms - delay) / (ms - delay);
            cell('drift', a.id, move(v, (1 + Math.sin(v * Math.PI) * .22 - .7 * v * v * v).toFixed(3), 1));
          });
          tween(delay + trail.fade, u => {
            const t = u * (delay + trail.fade) - delay;
            if (turn !== flight || t <= 0) return;
            cell('wake', a.id, u === 1 ? '' : move(t / (ms - delay + 60), .76, (.48 * (1 - t / trail.fade)).toFixed(2)));
          });
        });
        return;
      }
      const s = { x: W - RIGHT - q.w + fs * .625, y: base - q.y - q.h + LEAD / 2 + (q.h - LEAD) / 2 }; cell('bits', i, Object.assign({}, last.bits[i], s)); lob(s, die, ms, 0.3, 'fly', i, q.up ? null : () => cell('used', i, true), q.up ? 1 : -1, true, foe && foe.x - foe.r - 17);
    },
    /* 剩下的一次加完 */
    all() { resetTiles(); place(); at = rows.length - 1; put('used', rows.slice(lead).map(() => true)); lay(); },
    refill() { resetTiles(); put('returning', !still && !!tiles.length); put('fly', last.fly.map(() => '')); put('used', last.used.map(() => false)); adding = false; to = many() - 1; roll = 0; lay(); },
    /* keep：手正按在骰子上。sr 那块盖在骰子上，按着的时候拆掉它，后面的移动和松手就收不到了 */
    hand(on, keep) { put('hand', on); if (!keep) { put('sr', on); if (!on) put('whyOn', false); else tween(still ? 0 : 600, () => {}, () => { if (!last.hand) return; base = 0; size(); wait = 1; }); }   /* 骰子从上面落下来、它那颗蹦起来，都会穿过那几条：停好了再出 */ if (on) put('arrow', true); else if (last.arrow) tween(220, () => {}, () => { if (!last.hand) put('arrow', false); }); },
    cast() { put('returning', false); ui.hand(false); },
    ask(n, many, nudge) { put('ask', n || 0); if (n) { put('nudge', nudge || 0); put('whyOn', false); } put('many', !!many); if (!n) put('askHint', ''); },
    askHint(on) { put('askHint', !on ? '' : still ? 'still' : 'go'); },
    burn(n, gap, ms, to, many) {
      /* 一颗接一颗从按钮上那颗星出发：和 index.wxss 里 dz__star2、dz__star 的大小对应。体力那颗夹在「再掷」和数字中间；旧的那颗在最前面，字宽按 17 号七个字、两个空格、一个数 */
      put('spark', false); const d = many ? 24 : 28, x = 24 + (W - 48 - (last.nudge ? 152 : 84)) / 2 + (many ? 13 : d / 2 - (d + 6 + 17 * 7.2) / 2), y = H - safe - 34 - 28;
      const stars = Array.from({ length: n }, (_, id) => ({ x, y, d, id }));
      put('stars', stars); put('starFly', stars.map(() => ''));
      stars.forEach(s => tween(ms && s.id * gap, () => {}, () => star(s, to, ms)));
    },
    share({ x, y }, to) {
      const s = { id: last.starFly.length, x, y, d: 12, dot: true };
      cell('starFly', s.id, ''); put('stars', last.stars.concat(s)); star(s, to, 300);
    },
    // 开局点快进时，数字先到了就提前收掉对应的光点。
    take() { if (last.stars.length) put('stars', last.stars.slice(1)); },
    /* 花幸运：从「+1」那个钮上的星飞一颗过去 */
    spark(ms, to) { put('spark', true); const q = { id: 0, x: W - 130, y: H - safe - 62, d: 24 }; put('stars', [q]); put('starFly', ['']); star(q, to, ms); },
    /* 从故事里飞来的那颗、飞回去的那颗 */
    dot(d) { put('dotOn', !!d); ui.now = d || null; if (!d) { ui.trip = 0; return; } ui.dotX = d.x; put('dotCls', d.cls || ''); put('dotNum', d.num || ''); put('dotStyle', `transform:translate(${px(d.x - 70)},${px(d.y - 70)}) scale(${Math.round(d.z * 1000) / 1000}) rotate(${Math.round(d.r)}deg)${d.o < 1 ? ';opacity:' + Math.round(d.o * 100) / 100 : ''}`); },
    /* home()：落在哪，每一帧现问。整个场面这时还在往上抬，记出发那一刻的就会落低半颗 */
    arrive(from, home, ms) { const s = Math.max(0.1, from.w / 140), x0 = from.x + from.w / 2, y0 = from.y + from.w / 2; const me = ui.trip = {}; tween(ms, u => { if (ui.trip !== me) return;   /* 已经收了：最后一格不许把它又亮回来 */ const e = u * u * (3 - 2 * u), h = home(); ui.dot({ x: x0 + (h.x - x0) * e, y: y0 + (h.y - y0) * e - Math.sin(u * Math.PI) * 74, z: s + ((h.z || 1) - s) * u * u, r: u * u * 380 }); }); },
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
    lost(i, src) {
      if (tiles.length) put('tiles', tiles = tiles.map(a => a.group === i ? { ...a, src } : a));
      cell('why', i, Object.assign({}, last.why[i], { src })); raw[i].src = rows[i].src = src; if (i >= lead) cell('bits', i - lead, Object.assign({}, last.bits[i - lead], { src })); },
    /* 它那颗旁边挂的「+4」：贴着右上角，跟着它走，挪了 2 像素以上才动。镜头推近右边放不下时往左收，收多少就顺着骰子的边往上让多少 */
    more(t, q, dim, edge) { put('more', t); if (!t) return; const z = Math.max(15, Math.round(q.r * 0.52)), x = Math.round(Math.min(q.x + q.r * 0.82, edge - String(t).length * z * 0.62) / 2) * 2, dx = clamp((x - q.x) / q.r, 0, 0.82), y = Math.round((q.y - q.r * (0.38 + Math.sqrt(1 - dx * dx))) / 2) * 2; put('moreAt', `transform:translate(${x}px,${y}px);font-size:${z}px;line-height:${z + 4}px${dim < 1 ? ';opacity:' + dim : ''}`); },
    flats(a) { a.forEach((q, i) => put(['flatA', 'flatB', 'flatC'][i], q)); },
    tween, hurry() { fast = true; }, calm() { fast = false; },
    /* 每帧：气泡跟着头走，底边在头顶上面，只往上长；tip：箭头从哪儿升起、升多高 */
    step(ms, head, tip, side) {
      [...jobs].forEach(j => { j.t += ms * (fast ? 5 : 1); const u = Math.min(1, j.t / j.ms); if (u === 1) jobs.delete(j); j.f(u); if (u === 1 && j.done) j.done(); });
      if (bubT && clock.now() > bubT) { if (bub.rest) turn(); else { bubT = 0; bub.on = false; put('bubOn', false); } }
      if (bub.on && head) {
        const room = Math.round((head.top - 12) / 4) * 4; if (room !== bub.room) { bub.room = room; if (!bub.fit) set1(room - HOP); if (room - (o.top || 0) < bub.fit.h || (bub.fit.right > W - 20 && o.cap && room - bub.fit.h < o.cap.bottom + 4)) set1(room); }
        const f = bub.fit, w = f.w, x = clamp(head.x + 18, w / 2 + 14, Math.max(w / 2 + 14, f.right - w / 2)), y = head.top - 12 - f.h, beak = clamp(head.x - x, -w / 2 + 22, w / 2 - 22), st = `min-width:${px(w)};min-height:${f.h}px;padding:${f.py}px ${f.px}px;font-size:${f.size}px;line-height:${f.lh}px;`;
        if (Math.abs((ui.bx || 0) - x) + Math.abs((ui.by || 0) - y) > 0.8 || ui.bs !== st) { ui.bx = x; ui.by = y; ui.bs = st; put('bubStyle', `${st}transform:translate(${px(x - w / 2)},${px(y + f.h - H)})`); put('tip', px(w / 2 + beak - 7)); }
      }
      near = side; if (wait) { wait = Math.max(0, wait - ms * (fast ? 5 : 1)); if (!wait) place(); }
      if (last.hand && !all) { roll += ms; const n = Math.floor(roll / TURN) + many() - 1, k = n < rows.length ? n : many() - 1; if (k !== to) { to = k; lay(); } }
      if (last.hand && tip) put('arrowStyle', `height:${Math.round(tip.go / tip.k)}px;transform-origin:31px 31px;transform:translate(${Math.round(tip.x) - 31}px,${Math.round(tip.y) - 31}px)${tip.k < 1 ? ` scale(${Math.round(tip.k * 100) / 100})` : ''}${tip.off ? ';opacity:0' : ''}`);
    },
    flush(then) { if (!dirty) { if (then) then(); return; } const p = patch; patch = {}; dirty = false; set(p, then); },   // then：这一批真上了屏
    get list() { return { base, right: W - RIGHT, wide, fs, all, rows: rows.map((q, i) => ({ t: q.t, n: q.n, top: base - q.y - q.h + LEAD, bottom: base - q.y, left: W - RIGHT - q.w, on: /opacity:1/.test(last.whyAt[i]) })) }; }, get bub() { return Object.assign({}, bub.fit, { x: ui.bx, y: ui.by, on: bub.on, text: bub.text, rest: bub.rest }); }, get busy() { return jobs.size; },
    free() { jobs.clear(); patch = {}; dirty = false; }
  };
  put('big', null);   // 上一场的大字别留到这一场
  return ui;
}
module.exports = { createUi, len };
