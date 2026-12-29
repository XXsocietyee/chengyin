// 手和状态。照原型 kinds/sorting/kind.js，判对错换成等服务器：
//   draw 划线 → pull 往外拉（手一开始拉就把这一轮交出去，没回来以前绷着）→ 对：裂到底 done → 下一类
//                                                          错：裂到那一条拽住 held → 弹回 back → draw
// 不碰画布和 wx。时间是秒，由外面走 step(dt, now)。
const { clamp, mix, smooth } = require('../q-kit/u.js');
const { SMALL } = require('../q-kit/break.js');
const { breath, demos } = require('../q-kit/still.js');
const { lead } = require('../q-kit/lead.js');
const { sheet, strips, pathOf, lenAt, sigOf, curve } = require('./layout.js');

const PULL = 32; // 手拉多远裂开一条
const AUTO = 300; // 手松开以后自己接着裂，px/秒（原型读屏按钮那条路的速度）
const TUG = { first: 1.5, again: 4, sec: 1.3, most: 2, open: { paper: 1.9, survival: 1.9, stardust: 2.9, cyber: 2 }, out: 12 }; // 划完没撕：手停多久示范、隔多久再来、一次多长、最多几次、裂开几条、往外退几像素
const GO = 0.7; // 开了掷骰的：划完松手停这么久还没动，自己裂开交上去；这当中手再按下来就接着改
const BANK = 440; // 等结果时手多拉的那一截，结果到了再补上的速度
const AIR = { paper: [9, 0], survival: [5, 5], stardust: [0, 0], cyber: [0, 0] }; // 两半裂开后各退多少
const EASE = curve(0.25, 0.1, 0.25, 1); // CSS 的 ease
const SLIDE = curve(0.5, 0, 0.8, 0.4); // 换下一类时这张往左退
const noop = () => {};

// o = { data, area, look, face, measure, reduced, receipt, now(), emit(name, detail) }
function createModel(o) {
  const { data, measure } = o;
  const modern = data.modern;
  const emit = o.emit || noop;
  const total = data.items.length;
  const W = o.area.w;
  let { area, look, face } = o;
  let rm = !!o.reduced;
  let placed = Object.assign({}, data.done && data.done.placement);
  let memo = {}; // 不逐项判时，每一轮划成什么样都记着，错了能回来改
  let sigs = [];
  let rec = o.receipt || { seq: 0, fail: 0, all: false };
  let last = null; // 上一次交出去的那条线
  let timers = [];
  let told = '0'; // 一条没分时不报：外壳把 step 当成玩家动了手，示范会晚四秒
  let tail = -1; // 剩下几类都没有条目：不再出空纸，自己一类一类问完。正在问第几类
  let G = null;
  const steps = o.dice === true; // 开了掷骰：划线、划到底、撕开，每一步停手都示范
  const shows = demos(steps);
  let tore = false; // 这一题动手撕过了，不再示范
  let tugs = 0;
  let tugAt = null;

  // 停着的时候 G.now 是旧的，手一来先对一下表
  const wake = () => { if (o.now) G.now = o.now(); };
  const after = (sec, fn) => {
    wake();
    timers.push({ at: G.now + sec, fn });
  };
  const kick = () => emit('kick');
  const rows = () => G.L.rows;
  const band = (r) => [r.y0 - 7, r.y1 + 5];
  const inner = W / 2 - 24;
  // side：-1 线走左边（句子归右），1 线走右边（句子归左）
  const push = (r, sd) => sd * -Math.max(0, Math.min(62, inner - (G && G.L.edge || 17) - r.w / 2));
  const lim = (r, sd) => r.cx + sd * (r.w / 2 + 13) + push(r, sd);
  const lane = (r, sd) => (sd < 0 ? (24 + lim(r, sd)) / 2 + 8 : (W - 24 + lim(r, sd)) / 2 - 8);
  // 划到一半松手：线头亮着等人接着划。停在离屏边太近的地方，就顺着空当往里收一点，再往另一边划不会变成返回
  const side = lead(W, o.dice);
  function park() {
    if (!side || G.full) return;
    const w = G.raw, R = rows(), i = R.findIndex((r) => w[1] >= band(r)[0] && w[1] <= r.y1 + 6);
    const at = i < 0 ? w[0] : R[i].ux, x = Math.max(side, Math.min(W - side, at));
    if (x === at || i === R.length - 1) return;   // 最后一条旁边只剩往下，不用收
    if (i >= 0) w[1] = Math.min(R[i].y1 + 6, R[i + 1].y0 - 8);
    w[0] = x;
    G.parked = true;
    G.dirty = true;
  }
  const lineTop = () => (G.lock ? rows()[G.lock - 1].y1 + 8 : G.L.top + G.L.hh);
  const lastRound = () => G.round >= data.bins.length - 2;
  const asks = () => data.step || lastRound();
  const bottom = () => area.bottom - (modern ? 6 : 20); // 确认键上方外壳已留 14
  const head = () => area.top + (W < SMALL ? 10 : 10.5); // 网页：题面底边 + 18 + 两行话 43.5

  function tell() {
    const n = Object.keys(placed).length + (G.ph === 'final' ? 0 : rows().filter((r) => r.side).length);
    const k = `${Math.min(n, total)}`;
    if (k !== told) emit('step', { n: Number(k), total });
    told = k;
  }

  /* ---------- 一轮：把第 k 类划走 ---------- */
  function build(k, now) {
    const left = data.items.filter((q) => !placed[q.id]);
    const names = [data.bins[k].label, data.bins.slice(k + 1).map((b) => b.label).join('\n')];
    const L = sheet({ measure, W, H: area.h, dice: !modern && o.dice, face, look, names, items: left, top: head(), bot: bottom(), fold: Math.min(area.h, area.bottom + 14) });
    const tip = [L.mid, L.top + L.hh];
    G = {
      L, W, now, born: now, t0: now - 1, round: k, ph: 'draw', lock: 0, full: false, used: false, dn: null,
      tip: tip.slice(), raw: tip.slice(), dot: tip.slice(), dotR: 0,
      dl: [0, 0], dr: [0, 0], I: rm ? 1 : 0, out: 0, leave: null, swap: null, under: 0, k: 0, k0: 0, dk: 0, tug: 0, go: 0, glow: 0, fy: L.top - 40, fs: 0,
      W1: 0, gold: 0, reach: 0, strain: 0, jam: -1, gap: 0, scroll: 0, zoom: 1, grab: 1, far: 0,
      asked: false, askT: 0, breath: 0, verdict: null, bank: 0, demo: null, len: 1, maxLen: 0, path: null, paths: null, dirty: true, fresh: true,
    };
    pathOf(G);
    const m = memo[k];
    if (modern && m) setLine(rows().map((r) => m[r.id] || 0), true);
    else if (m) {
      const n = left.findIndex((q) => !m[q.id]);
      setLine(rows().map((r, i) => (n < 0 || i < n ? m[r.id] : 0)), true);
    }
    tell();
    emit('rows');
  }

  // 直接把线摆成这样；读屏按钮、改一条、重来都走这里
  function setLine(sides, now) {
    const R = rows();
    G.parked = false;
    let end = -1;
    R.forEach((r, i) => {
      if (r.side !== sides[i]) r.tb = G.now;
      r.side = sides[i];
      if (r.side) {
        r.ux = lane(r, r.side);
        if (!modern || i === end + 1) end = i;   // 乱序点按时，线只走到第一条空位前
        if (now) {
          r.gx = r.ux;
          r.on = 1;
          r.off = push(r, r.side);
        }
      }
    });
    G.full = R.every((r) => r.side);
    if (end >= 0) G.raw = [R[end].ux, G.full ? R[end].y1 + 12 : Math.min(R[end].y1 + 6, R[end + 1].y0 - 8)];
    else if (modern) G.raw = [G.L.mid, G.L.top + G.L.hh];
    G.ph = G.full ? 'pull' : 'draw';
    park();
    if (now) G.tip = G.full ? [mix(G.raw[0], G.L.mid, 0.3), G.L.bot + 12] : G.raw.slice();
    G.dirty = true;
  }

  function flip(i, sd) {
    shows.touch();
    wake();
    undemo();
    calm();
    if ((G.ph !== 'draw' && G.ph !== 'pull') || G.asked || i < G.lock || i >= rows().length) return;
    const s = rows().map((r) => r.side);
    if (!modern) {
      for (let j = G.lock; j <= i; j += 1) if (!s[j]) s[j] = j === i ? 0 : 1;
    }
    const next = sd || (s[i] > 0 ? -1 : 1);
    if (s[i] === next) return;
    s[i] = next;
    G.used = true;
    anew();
    if (G.off) {
      G.off = false;
      G.closing = true;
    }
    setLine(s);
    emit('feel', 'touch');
    tell();
    emit('rows', i);
    kick();
  }

  /* ---------- 划 ---------- */
  function feed(dx, dy) {
    const R = rows();
    const n = Math.max(1, Math.ceil(Math.hypot(dx, dy) / 5));
    const lo = G.lock ? R[G.lock - 1].y1 + 8 : G.L.top + G.L.hh - 6;
    const hi = R[R.length - 1].y1 + 12;
    const w = G.raw;
    for (let i = 0; i < n; i += 1) {
      w[0] = Math.max(38, Math.min(W - 38, w[0] + dx / n));
      const prevY = w[1];
      w[1] = Math.max(lo, Math.min(hi, w[1] + dy / n));
      for (let j = G.lock; j < R.length; j += 1) {
        const r = R[j];
        const b = band(r);
        if (w[1] < b[0]) {
          if (!modern || prevY >= b[0]) r.side = 0;   // 回划只撤经过的行，保留下方已点的选择
        } else if (w[1] <= b[1]) {
          if (!r.side) {
            r.side = w[0] < r.cx ? -1 : 1;
            r.tb = G.now;
            emit('feel', 'touch');
          } else if ((w[0] - r.cx) * r.side < -30) {
            r.side = -r.side;
            r.tb = G.now;
          }
          const li = lim(r, r.side);
          const id = r.side < 0 ? Math.max(40, Math.min(li, lane(r, -1))) : Math.min(W - 40, Math.max(li, lane(r, 1)));
          r.ux = mix(id, r.side < 0 ? Math.min(li, w[0]) : Math.max(li, w[0]), 0.35);
        }
      }
      G.full = w[1] >= hi - 0.5;
    }
    G.dirty = true;
    tell();
  }

  const sideX = (y) => {
    const r = rows().find((q) => y >= q.y0 - 10 && y <= q.y1 + 10);
    return r ? r.gx : G.L.mid;
  };

  // p 是组件里的位置；纸比屏幕长时纸会自己走，所以量距离时加上 scroll
  function down(p) {
    if (!G || G.dn || (modern && G.asked) || (G.ph !== 'draw' && G.ph !== 'pull')) return false;
    G.go = 0;
    if (modern) G.used = true;
    shows.touch();
    anew();
    wake();
    undemo();
    calm();
    const y = p[1] + G.scroll;
    const near = (d) => Math.hypot(p[0] - G.tip[0], y - Math.min(G.tip[1], d ? G.L.bot : 1e6)) < (d ? 56 : 110);
    G.parked = false;
    G.dn = { p, s: p, far: 0, mode: G.ph, near: near(false), edit: G.ph === 'pull' && !G.asked && G.k - G.k0 < 0.9 && near(true) };
    // 示范收回后 raw 已复位，手指抓的是屏上还看得见的圆头；示范里圆头走开了，按在线头原来的地方也算抓住。
    if (modern && G.ph === 'draw') G.dn.trace = [G.dot, G.raw].some((d) => Math.hypot(p[0] - d[0], y - d[1]) <= 32);
    G.far = 0;
    G.grab = p[0] < sideX(y) ? -1 : 1;
    kick();
    return true;
  }

  function move(p) {
    const q = G && G.dn;
    if (!q) return;
    let dx = p[0] - q.p[0];
    let dy = p[1] - q.p[1];
    if (Math.hypot(dx, dy) < 0.5) return;
    wake();
    q.p = p;
    const far = Math.hypot(p[0] - q.s[0], p[1] - q.s[1]);
    if (modern) {
      q.far = Math.max(q.far, far);
      if (q.trace) {
        if (q.far >= 7) feed(p[0] - G.raw[0], p[1] + G.scroll - G.raw[1]);
      } else G.scroll = Math.max(0, Math.min(G.L.bot - bottom() + 8, G.scroll - dy));
      kick();
      return;
    }
    // 从线尾往上拖：接着改最后几条
    if (q.edit && far > 7) {
      q.edit = false;
      if (p[1] - q.s[1] < -Math.abs(p[0] - q.s[0])) {
        G.ph = 'draw';
        G.closing = true;
        q.mode = 'draw';
        q.near = true;
      }
    }
    if (q.mode === 'draw') {
      if (far > 4) {
        if (q.near) {
          dx += (p[0] - G.raw[0] - dx) * 0.3;
          dy += (p[1] + G.scroll - G.raw[1] - dy) * 0.3;
        }
        G.used = true;
        feed(dx, dy);
      }
    } else if (far > 6 && far > q.far) {
      const g = far - Math.max(6, q.far);
      q.far = far;
      G.far = far;
      pull(g);
    } else if (far < q.far - 12) {
      q.s = p;
      q.far = 0;
    }
    kick();
  }

  // 线留在原地，能接着划；拉到一半的自己裂完。cut 是被打断：线停在哪算哪，不替手补到底
  function up(cut) {
    const q = G && G.dn;
    if (!q) return;
    G.dn = null;
    if (modern) {
      if (q.trace && q.far >= 7) {
        const end = rows()[rows().length - 1];
        if (!cut && end.side && G.raw[1] > (end.y0 + end.y1) / 2) feed(0, 99);
        if (!cut && G.raw[1] < band(end)[0] && rows().every(r => r.side)) setLine(rows().map(r => r.side));
        if (G.full) G.ph = 'pull';   // 只开放确认，松手不撕、不提交
        else park();
        emit('rows');
        kick();
        return true;
      }
      if (!cut && q.far < 7) {
        const y = q.p[1] + G.scroll;
        const i = rows().findIndex(r => y >= r.y0 - 9 && y <= r.y1 + 9);
        if (i >= 0) flip(i, q.p[0] < G.L.mid ? 1 : -1);
        return i >= 0;
      }
      return false;
    }
    // 划满以后手指点一句：换边（透明按钮只给读屏，手指点不到它）
    let flipped = false;
    if (!cut && !q.far && G.full && Math.hypot(q.p[0] - q.s[0], q.p[1] - q.s[1]) < 7) {
      const y = q.p[1] + G.scroll;
      const i = rows().findIndex((r) => y > r.y0 - 8 && y < r.y1 + 8);
      if (i >= G.lock && G.k < i + 1.01) { flip(i); flipped = true; }
    }
    const end = rows()[rows().length - 1];
    if (!cut && G.ph === 'draw' && end.side && G.raw[1] > (end.y0 + end.y1) / 2) feed(0, 99);
    if (G.ph === 'draw' && G.full) {
      G.ph = 'pull';
      if (!cut && o.dice !== false && q.mode === 'draw') G.go = G.now + GO;
    }
    if (G.ph === 'draw') park();
    if (G.ph === 'pull' && G.strain > 0.3) stuck();
    emit('rows');
    kick();
    return flipped;
  }

  /* ---------- 拉：先问，再裂 ---------- */
  function ask() {
    shows.done();
    tore = true;
    calm();
    G.asked = true;
    G.askT = G.now;
    G.verdict = null;
    G.closing = false;
    G.off = false;
    const R = rows();
    const bin = data.bins[G.round].id;
    memo[G.round] = {};
    R.forEach((r) => { memo[G.round][r.id] = r.side; });
    last = { round: G.round, lock: G.lock, k0: G.k0, sides: R.map((r) => r.side) };
    if (!asks()) {
      G.verdict = { ok: true };
      return;
    }
    const mine = R.filter((r) => r.side > 0).map((r) => r.id);
    if (data.step) emit('answer', { bin, rows: R.map((r) => r.id), in: mine });
    else {
      const placement = Object.assign({}, placed);
      R.forEach((r) => { placement[r.id] = r.side > 0 ? bin : data.bins[G.round + 1].id; });
      emit('answer', { placement });
    }
  }
  function pull(d) {
    if (!G.asked) ask();
    if (G.verdict && !G.bank) tear(d);
    else G.bank = Math.min(PULL * (rows().length + 2), G.bank + d);
  }
  const wrongAt = (row) => !G.verdict.ok && (G.verdict.row === row || (G.verdict.row < 0 && row === 0));
  function tear(d) {
    const n = rows().length;
    let left = d / PULL;
    while (left > 0 && G.ph === 'pull') {
      const K = Math.floor(G.k + 1e-6);
      const row = K - 1;
      if (row >= 0 && row < n && wrongAt(row)) {
        G.jam = row;
        G.k = Math.min(K + 0.3, G.k + left * 0.25);
        G.strain = Math.min(1, G.strain + left / 1.5);
        if (G.strain >= 1) stuck();
        return;
      }
      const q = Math.min(left, K + 1 - G.k);
      G.k += q;
      left -= q;
      if (G.k >= K + 1 - 1e-6) {
        G.k = K + 1;
        if (row >= 0) emit('feel', 'touch');
        if (G.k >= n + 1) won();
      }
    }
  }

  // 演完了：题下面那句话跟着它出来。减弱动态时东西 0.1 秒就回去了，话照网页还是等半秒
  const settleLater = () => { const { seq } = rec; after(0.5, () => emit('settle', { seq })); };

  // 拽住了：绷半秒，弹回去。它上面的留着不用重划；没说是哪条就整张弹回，线还在，能改
  function stuck() {
    if (G.ph !== 'pull') return;
    const all = G.verdict.row < 0;
    const i = all ? 0 : G.jam;
    G.ph = 'held';
    G.dn = null;
    G.bank = 0;
    if (!all) rows()[i].scar = 1;
    emit('feel', 'wrong');
    after(rm ? 0.1 : 0.5, () => {
      G.strain = 0;
      G.jam = -1;
      G.asked = false;
      G.verdict = null;
      if (all) {
        G.k = 0;
        G.k0 = 0;
        G.lock = 0;
        G.ph = 'pull';
        if (!data.step && G.round) again();
      } else {
        G.k = i + 1;
        G.k0 = G.k;
        G.lock = i;
        G.ph = 'back';
      }
      emit('rows');
      kick();
    });
    settleLater();
  }
  // 不逐项判、三类以上：错的可能在前几类，回到第一类，每一类的线都还在
  function again() {
    if (modern) G.ph = 'held';   // 换回第一轮前，旧的确认不能再交
    placed = {};
    sigs = [];
    after(rm ? 0 : 0.35, () => build(0, G.now));
  }

  function won() {
    sigs[G.round] = sigOf(G);
    G.ph = 'done';
    G.dn = null;
    G.bank = 0;
    const bin = data.bins[G.round].id;
    const end = lastRound();
    rows().forEach((r) => {
      if (r.side > 0) placed[r.id] = bin;
      else if (end) placed[r.id] = data.bins[G.round + 1].id;
    });
    emit('feel', 'right');
    emit('rows');
    tell();
    kick();
  }

  const none = () => data.items.every((q) => placed[q.id]);
  function askTail(k) {
    tail = k;
    emit('answer', data.step ? { bin: data.bins[k].id, rows: [], in: [] } : { placement: Object.assign({}, placed) });
  }
  function tailBack(r) {
    if (r.all) {
      tail = -1;
      if (G.ph === 'final') after(0.02, () => emit('final', { seq: rec.seq }));
      else {
        emit('feel', 'right');
        compose(false);
      }
    } else if (r.ok) {
      const k = tail + 1;
      after(0.02, () => askTail(k));
    } else { // 不逐项判才会错在前面：回到第一类，线都还在
      tail = -1;
      emit('feel', 'wrong');
      settleLater();
      again();
    }
    kick();
  }

  function finished() {
    if (!lastRound() && none()) {
      if (data.step) emit('settle', { seq: rec.seq });
      askTail(data.step ? G.round + 1 : data.bins.length - 2);
      return;
    }
    if (!lastRound()) {
      const { seq } = rec;
      G.leave = 0;
      after(rm ? 0.02 : 0.42, () => {
        shows.touch();
        anew();
        build(G.round + 1, G.now);
        if (data.step) emit('settle', { seq });
        kick();
      });
      return;
    }
    if (data.bins.length === 2) {
      G.ph = 'final';
      emit('final', { seq: rec.seq });
      return;
    }
    compose(false); // 三类以上：这一张淡下去，合成的那张同时浮上来
  }

  function compose(now, hold) {
    const swap = now || rm ? null : 0;
    if (swap === 0) emit('layer');
    const { L, paths } = strips({ measure, W, face, bins: data.bins, items: data.items, placement: placed, top: head(), look, sigs, now: G.now });
    Object.assign(G, {
      L, paths, path: null, swap, under: 1, leave: null, out: 0, ph: 'final', I: now || rm ? 1 : 0, W1: 1, gold: 1, reach: 700, fy: L.bot + 400, fs: 3,
      dot: [-300, -300], dotR: 0, gap: { paper: 9, survival: 10 }[look] || 0, len: 1, maxLen: 1, dl: [0, 0], dr: [0, 0], scroll: 0, jam: -1, strain: 0, dirty: true, fresh: true,
    });
    fit();
    emit('rows');
    if (!hold) after(now || rm ? 0.02 : 0.75, () => emit('final', { seq: rec.seq }));
    kick();
  }
  function fit() {
    G.zoom = Math.min(1, (bottom() - G.L.top) / (G.L.bot - G.L.top));
  }

  // 重进时已经全对：直接摆成做完的样子，不重演
  function finish() {
    if (G.ph === 'final' || G.ph === 'done') return;
    timers = [];
    undemo();
    if (data.items.some((q) => !placed[q.id])) {
      // 服务器没把分法带回来，就按玩家自己划的
      const m = memo[G.round] || {};
      data.items.forEach((q) => { if (!placed[q.id]) placed[q.id] = data.bins[G.round + (m[q.id] > 0 ? 0 : 1)].id; });
    }
    if (data.bins.length > 2) {
      compose(true);
      return;
    }
    const all = placed;
    placed = {};
    memo = {};
    build(0, G.now);
    placed = all;
    setLine(rows().map((r) => (all[r.id] === data.bins[0].id ? 1 : -1)), true);
    pathOf(G);
    const A = AIR[look];
    Object.assign(G, { ph: 'final', I: 1, k: rows().length + 1, fy: G.L.bot + 250, W1: 1, gold: 1, dl: [-A[0], A[1]], dr: [A[0], -A[1] * 0.4], maxLen: G.len, fs: G.len * 1.02, dotR: 0 });
    fit();
    emit('rows');
    tell();
    after(0.02, () => emit('final', { seq: rec.seq }));
    kick();
  }

  /* ---------- 服务器回来了 ---------- */
  function receive(r, done) {
    if (!r) return;
    const was = rec;
    rec = r;
    // 说了没交上以后结果才到：照刚交的那一次接着演，不然画面还停在旧的一轮
    if (G.off && !G.asked && !r.all && r.seq > was.seq) waiting();
    if (tail >= 0) {
      if (r.seq > was.seq || (r.all && !was.all)) tailBack(r);
      return;
    }
    if (G.asked && !G.verdict) {
      if (r.seq > was.seq || (r.all && !was.all)) {
        const row = r.wrong && r.wrong.length ? rows().findIndex((q) => q.id === String(r.wrong[0])) : -1;
        G.verdict = { ok: !!r.ok || !!r.all, row };
        emit('verdict', G.verdict);
        kick();
      } else if (r.fail > was.fail) loosen();
    } else if (r.all && !was.all) finish();
    else if (data.step && r.ok && !r.all && r.seq > was.seq) skipTo(done);
  }
  // 重进以后上一次的「这一步对了」才到：照服务器记着的进下一轮
  function skipTo(done) {
    timers = [];
    undemo();
    const from = G.round + 1;
    if (done) { data.done = done; Object.assign(placed, done.placement); }
    open(Math.max(resumeRound(), Math.min(from, data.bins.length - 2)));
    emit('settle', { seq: rec.seq });
    emit('rows');
    kick();
  }
  // 没交上：两半松下来，口子还张着一点、不再抖；线原样留着，再拉一次就再交一次
  const slack = () => (G.off && G.ph === 'pull' ? (G.k0 ? 0.14 : 0.8) : 0);
  function loosen() {
    G.off = true;
    G.asked = false;
    G.verdict = null;
    G.bank = 0;
    G.dn = null;
    G.closing = true;
    emit('rows');
    kick();
  }
  // 外壳替玩家「再交一次」：把当时那条线摆回来，接着绷住等
  function waiting() {
    if (!G || G.asked || !last || G.ph === 'final' || G.ph === 'done' || last.round !== G.round) return;
    undemo();
    setLine(last.sides);
    G.lock = last.lock;
    G.asked = true;
    G.askT = G.now;
    G.verdict = null;
    G.closing = false;
    G.off = false;
    G.k0 = last.k0;
    G.k = G.k0;
    G.bank = PULL * 2;
    emit('rows');
    kick();
  }

  /* ---------- 划完了、手停着还没撕：两半自己往外拉开一小截再合上。减弱动态只让裂口亮一下，不挪位置 ---------- */
  function calm() { tugAt = null; G.tug = 0; G.glow = 0; }
  // 又碰了、到下一类了：撕开那一步重新数
  function anew() { if (steps) { tore = false; tugs = 0; } }
  // 回 true：还要接着走时间
  function tug(now) {
    if (tore || tugs > TUG.most || G.ph !== 'pull' || G.asked || G.dn || G.off || (tugs === TUG.most && tugAt == null)) {
      if (tugAt != null) calm();
      return false;
    }
    if (tugAt == null) tugAt = { t: now + (tugs ? TUG.again : TUG.first), on: false };
    const u = (now - tugAt.t) / TUG.sec;
    if (u < 0) return true;
    if (!tugAt.on) { tugAt.on = true; tugs += 1; }
    const v = u < 1 ? Math.sin(Math.PI * smooth(0, 1, u)) : 0;
    G.tug = rm ? 0 : v;
    G.glow = rm ? v : 0;
    if (u < 1) return true;
    tugAt = tugs < TUG.most ? { t: now + TUG.again, on: false } : null;
    return true;
  }

  /* ---------- 示范怎么划：线头先从右边绕一下，退回，再从左边绕一下。不透露答案 ---------- */
  function demo() {
    if (!G || (modern && G.used) || !shows.can() || G.dn || G.demo || G.asked || G.ph !== 'draw') return;
    shows.did();
    const row = rows().find((r, i) => i >= G.lock && !r.side);
    G.demo = { t: 0, raw: G.raw.slice(), row, end: steps && !row };
    kick();
  }
  function nudge() {
    if (!G || G.dn || G.asked || G.ph !== 'draw') return false;
    const row = rows().find((r, i) => i >= G.lock && !r.side);
    if (!row && !steps) return false;
    G.demo = { t: 0, raw: G.raw.slice(), row, end: steps && !row };
    kick();
    return true;
  }
  function undemo() {
    const d = G && G.demo;
    if (!d) return;
    G.demo = null;
    if (d.row) d.row.side = 0;
    if (d.end) { G.full = false; G.tug = 0; }
    G.raw = d.raw;
    G.dirty = true;
  }
  function playDemo(dt, now) {
    const d = G.demo;
    if (!d) return;
    d.t += dt;
    if (d.end) { finishDemo(d); return; }
    if (d.t >= 5 || !d.row) {
      undemo();
      return;
    }
    const r = d.row;
    const sd = d.t < 2.5 ? 1 : -1;
    const u = (d.t % 2.5) / 2.5;
    let p = u < 0.5 ? smooth(0, 0.5, u) : 1 - smooth(0.64, 0.96, u);
    if (rm) p = u < 0.8 ? 1 : 0;
    const X = lane(r, sd);
    G.raw = [mix(d.raw[0], X, Math.min(1, p * 2.2)), mix(d.raw[1], r.y1 + 2, p)];
    if (G.raw[1] >= band(r)[0]) {
      if (r.side !== sd) {
        r.side = sd;
        r.tb = now;
      }
      r.ux = X;
    } else r.side = 0;
    G.dirty = true;
  }

  // 每一条都有边了，线还没到底：线头自己走到纸底下，两半往外拉开一小截再合上，线头退回来
  function finishDemo(d) {
    if (d.t >= 3) { undemo(); return; }
    const end = rows()[rows().length - 1].y1 + 12, p = rm ? 1 : smooth(0, 0.8, d.t) * (1 - smooth(2.4, 2.9, d.t));
    G.raw = [d.raw[0], mix(d.raw[1], end, p)];
    G.full = p > 0.99;
    G.tug = !rm && d.t > 1 && d.t < 2.3 ? Math.sin(Math.PI * smooth(1, 2.3, d.t)) : 0;
    G.dirty = true;
  }

  /* ---------- 每一帧 ---------- */
  const ease = (dt, v) => (rm ? 1 : 1 - Math.exp(-dt * v));
  function step(dt, now) {
    G.now = now;
    let act = false;
    const due = timers.filter((t) => now >= t.at - 1e-6);
    timers = timers.filter((t) => now < t.at - 1e-6);
    due.forEach((t) => t.fn());
    const mv = (at, key, to, q, tiny) => {
      const d = to - at[key];
      if (Math.abs(d) < (tiny || 0.05)) {
        at[key] = to;
        return;
      }
      at[key] += d * q;
      act = true;
    };
    const { L } = G;
    const R = L.rows;
    const e = ease(dt, modern ? 16 : 20);
    const e2 = ease(dt, modern ? 9 : 18);
    if (G.swap != null) { // 两张叠着换：旧的 0.34 秒淡完，新的 0.4 秒浮上来
      G.swap += dt;
      G.I = EASE(G.swap / 0.4);
      G.under = 1 - EASE(G.swap / 0.34);
      if (G.swap >= 0.4) G.swap = null;
      act = true;
    } else if (G.leave != null) {
      G.leave += dt;
      G.out = SLIDE(G.leave / 0.42);
      G.I = 1 - EASE(G.leave / 0.34);
    } else if (G.I < 1) {
      G.I = rm ? 1 : Math.min(1, G.I + dt * 2.4);
      act = true;
    }
    if (G.ph === 'final') return act || !!timers.length;

    if (G.ph === 'back') {
      const to = lineTop();
      G.raw[1] = Math.max(to, G.raw[1] - dt * (rm ? 9999 : 900));
      if (G.raw[1] <= to) {
        G.raw[1] = to;
        G.ph = 'draw';
      }
      G.full = false;
      if (!modern) {
        for (let j = G.lock; j < R.length; j += 1) if (G.raw[1] < band(R[j])[0]) R[j].side = 0;
      } else if (G.ph === 'draw') {
        R[G.lock].side = 0;
        setLine(R.map((r) => r.side));
      }
      tell();
      if (G.ph === 'draw') emit('rows');
      act = true;
      G.dirty = true;
    }
    // 新版外壳不调示范；首轮无人触碰时，线从第一条两边各绕一次。
    if (modern && !rm && !G.used && !G.round && !G.lock && now >= (G.nextDemo || G.born + 2.4) && !R.some((r) => r.side)) {
      G.nextDemo = now + 7.8;
      demo();
    }
    playDemo(dt, now);
    if (G.go) {
      act = true;
      if (G.ph !== 'pull' || G.asked || G.off) G.go = 0;
      else if (now >= G.go) { G.go = 0; pull(PULL * 0.6); }
    } else if (!modern && tug(now)) act = true;
    G.dk = G.tug * (TUG.open[look] || 2);

    // 绷着等：过不去第一条，也看不出对错；拉到哪停在哪，等久了只有明暗
    const mute = G.asked && !G.verdict;
    G.breath = mute && !rm ? breath(now - G.askT) : 0;
    if (G.ph === 'pull' && G.asked) {
      act = true;
      if (!G.verdict) {
        const cap = G.k0 ? 0.22 : 0.99;
        mv(G, 'k', G.k0 + cap * (1 - Math.exp(-(G.bank + 8) / 44)), ease(dt, 24), 0.002);
      } else if (G.bank > 0) {
        const d = Math.min(G.bank, dt * BANK);
        G.bank -= d;
        tear(d);
      } else if (!G.dn) tear(dt * (rm ? 9999 : AUTO));
    } else if (G.closing) {
      const to = G.k0 + slack();
      mv(G, 'k', to, ease(dt, 10), 0.002);
      if (Math.abs(G.k - to) < 0.02) {
        G.k = to;
        G.closing = false;
      }
      act = true;
    }

    // 线头跟手；句子被挤到另一边
    const w = G.raw;
    let tx = w[0];
    let ty = w[1];
    if (G.full) {
      ty = L.bot + 12;
      tx = mix(w[0], L.mid, 0.3);
    }
    R.forEach((r) => {
      const b = band(r);
      if (r.side && !G.parked && w[1] >= b[0] && w[1] <= b[1] + 2.5) tx = r.ux; // 多一点：刚过这一条就停手时，线头还贴着线
      const { off, gx } = r;
      mv(r, 'off', push(r, r.side) - r.side * TUG.out * G.tug * clamp((G.fy - r.y0) / 60 + 0.5), e2);
      if (r.side) {
        if (!r.on) {
          r.gx = r.ux == null ? tx : r.ux;
          r.on = 1;
        }
        mv(r, 'gx', r.ux, e);
      } else r.on = 0;
      if (r.off !== off || r.gx !== gx) G.dirty = true;
    });
    const [t0, t1] = G.tip;
    if (!(G.dn && G.dn.trace && G.dn.far < 7)) {
      mv(G.tip, 0, tx, e);
      mv(G.tip, 1, ty, e);
    }
    if (G.tip[0] !== t0 || G.tip[1] !== t1) G.dirty = true;

    // 从上往下分开
    const Y = [L.top - 26].concat(R.map((r) => r.y0 - 9), L.bot + 250);
    const at = Math.min(Y.length - 1, G.k + G.dk);
    const K = Math.floor(at);
    const fr = at - K;
    let fy = K >= Y.length - 1 ? Y[Y.length - 1] : mix(Y[K], Y[K + 1], rm ? fr : Math.pow(fr, 1.9));
    if (G.ph === 'pull' && !rm) {
      if (!mute && G.k < 0.3 && !G.dn && !G.off && !G.tug) fy += 5;   // 划完了：口子张开一点等人拉，不来回动
    }
    mv(G, 'fy', fy, ease(dt, mute ? 24 : 13));
    if (G.dirty) pathOf(G);
    G.fs = G.k + G.dk <= 0 && G.ph !== 'pull' ? 0 : lenAt(G, G.fy);
    if (G.ph === 'done') G.fs = Math.max(G.fs, Math.max(G.len, G.maxLen) * 1.02);
    const part = clamp((G.fy - L.top) / (L.bot - L.top));
    G.reach = (look === 'paper' ? 40 + 330 * part : 26 + 210 * part) + G.W1 * 260 + (look === 'stardust' ? 150 * G.tug : 0);

    const A = AIR[look];
    const lean = G.dn && G.ph === 'pull' ? Math.min(7, G.far * 0.06) : 0;
    const open = A[0] ? 1 : 0;
    const out = TUG.out * G.tug;
    mv(G.dl, 0, open * (-A[0] - out - (G.grab < 0 ? lean : 0) - G.strain * 5), e2);
    mv(G.dr, 0, open * (A[0] + out + (G.grab > 0 ? lean : 0) + G.strain * 5), e2);
    G.dl[1] = A[1];
    G.dr[1] = -A[1] * 0.4;
    const whole = G.jam >= 0 && G.verdict && G.verdict.row < 0;
    R.forEach((r, i) => {
      const tight = i === G.jam || whole;
      const h = tight ? G.strain : r.scar && look === 'survival' ? 0.34 : 0;
      if (tight && G.strain >= r.hot) r.hot = h;
      else mv(r, 'hot', h, 1 - Math.exp(-dt * 5));
      if (r.hot > 0.01 && look !== 'survival') act = true;
    });

    // 起笔的地方一直看得见
    G.dot = [G.tip[0], Math.min(G.tip[1], L.bot)];
    const drawing = G.ph === 'draw' || G.ph === 'back';
    mv(G, 'dotR', drawing ? (G.dn ? 6 : 8) : 0, e2);
    if (G.ph === 'draw' && !G.dn && !G.used && !rm && (shows.can() || G.demo)) {
      G.dotR = 7.5 + 1.6 * Math.sin(now * 3.4);
      act = true;
    }

    // 纸比屏幕长：镜头跟着线头，划完回到上面，再跟着裂口往下
    if (L.tall && (!modern || G.asked)) {
      const view = bottom() - L.top;
      const intro = !G.used && !G.round && !rm && now - G.born < 2.2; // 先让人看见箱名全文
      if (intro) act = true;
      const focus = intro ? L.top : drawing ? G.tip[1] : G.k > 0 ? G.fy : L.top;
      const to = G.ph === 'done' ? 0 : Math.max(0, Math.min(L.bot - L.top - view + 8, focus - L.top - view * 0.6));
      const s0 = G.scroll;
      mv(G, 'scroll', to, ease(dt, 7));
      if (s0 !== G.scroll && (G.scroll === to || (s0 > 12) !== (G.scroll > 12))) emit('rows');
      if (G.ph === 'done') mv(G, 'zoom', Math.min(1, view / (L.bot - L.top)), ease(dt, 7), 0.0005);
    }

    if (G.ph === 'done') {
      G.W1 = Math.min(1, G.W1 + dt / (rm ? 0.1 : 1.35));
      G.gold = smooth(0.08, 0.95, G.W1);
      act = true;
      if (G.W1 >= 1 && !G.fin) {
        G.fin = true;
        after(rm ? 0.05 : 0.35, finished);
      }
    }
    return act || G.dirty || !!G.dn || !!G.demo || !!timers.length;
  }

  // 读屏和点按：每条一个，最上面一个「分开」
  function hits() {
    if (!G || G.ph === 'final' || G.ph === 'done') return [];
    const pair = [data.bins[G.round].label, data.bins.slice(G.round + 1).map((b) => b.label).join('、')];
    const list = rows().map((r, i) => {
      const h = Math.max(44, r.y1 - r.y0 + 10);
      return { i, top: Math.round((r.y0 + r.y1 - h) / 2 - G.scroll), h: Math.round(h), label: r.t + (r.side ? `，${pair[r.side > 0 ? 0 : 1]}` : '') };
    });
    const h = Math.max(44, G.L.hh);
    return [{ i: -1, top: Math.round(G.L.top - G.scroll), h: Math.round(h), label: G.full ? '分开' : `左边${pair[0]}，右边${pair[1]}` }].concat(list);
  }
  // 纸滚下去以后箱名留在上沿
  const pins = () => (G.L.fold && G.ph !== 'final' && G.ph !== 'done' && G.scroll > 12 ? { left: G.L.hl[0].L, right: G.L.hl[1].L } : G.L.tall && G.ph !== 'final' && G.ph !== 'done' && G.scroll > 12 ? { left: [data.bins[G.round].label], right: data.bins.slice(G.round + 1).map((b) => b.label) } : null);
  function tap(i) {
    if (modern && G.dn) return;
    if (i < 0) undemo();   // 示范到底的那一刻不算真划到底了
    if (i >= 0) flip(i);
    else if (G.full && !G.asked && (G.ph === 'pull' || G.ph === 'draw')) {
      undemo();
      G.ph = 'pull';
      pull(PULL * 0.6);
      kick();
    }
  }

  if (o.kept && !(o.receipt && o.receipt.all)) {
    // 接着上次划：判对的几类听服务器的；整份才判的，本机记着
    const ids = (m) => data.items.reduce((r, q) => { if (m && m[q.id]) r[q.id] = m[q.id]; return r; }, {});
    if (!data.step) placed = Object.assign(ids(o.kept.placed), placed);
    tore = !steps && !!o.kept.tore;
    tugs = steps ? 0 : o.kept.tugs || 0;
    Object.keys(o.kept.lines || {}).forEach((k) => { memo[k] = ids(o.kept.lines[k]); });
  }
  build(resumeRound(), o.now ? o.now() : 0);
  if (rec.all) finish();
  else rest();

  function open(k) { build(k, G.now); rest(); }
  function rest() {
    if (!none()) return;
    const k = G.round; // 只剩空的几类
    compose(true, true);
    after(0.02, () => askTail(k));
  }

  // 已经分好的类不再出现。服务器记着判过哪几类；没有就从分好的条反推
  function resumeRound() {
    const { rounds, cats = {} } = data.done || {};
    if (Number.isInteger(rounds)) return Math.max(0, Math.min(rounds, data.bins.length - 2)); // 做完几类，空的也算
    const at = data.bins.some((b) => b.id in cats) ? data.bins.filter((b) => b.id in cats).length : data.bins.reduce((m, b, k) => (data.items.some((q) => placed[q.id] === b.id) ? k + 1 : m), 0);
    return Math.min(at, data.bins.length - 2);
  }

  // 箱名那条的上沿，页面像素：外壳的提示底板不许盖过这里
  const keep = () => Math.round(G.L.top + (pins() ? -4 : 14));

  // 划到哪了：整份才判的带上已经收走的几类，再加这一轮每条在哪边
  function kept() {
    const lines = Object.assign({}, memo);
    if (G.ph !== 'final' && G.ph !== 'done') {
      const preview = modern && G.demo && G.demo.row;
      lines[G.round] = {};
      rows().forEach((r) => { if (r.side && r !== preview) lines[G.round][r.id] = r.side; });
    }
    return { placed: data.step ? {} : Object.assign({}, placed), lines, tore, tugs };
  }
  // 按返回时存哪些。交出去还没回来的那一份不存：再进来看不出它错没错，照着再拉一次就多错一次
  const leave = () => (tail >= 0 || (G.asked && asks()) ? null : kept());

  return {
    get G() { return G; },
    keep, kept, leave,
    down, move, up, tap, hits, pins, demo, nudge, undemo, receive, waiting, finish, step,
    look(l, f) { look = l; face = f; },
    still(on) { rm = !!on; },
  };
}

module.exports = { createModel, PULL };
