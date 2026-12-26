/* 支线和一章尽头的规则，不依赖微信。 */
const { str, list, saidOf, missesOf, cleanOf } = require('../story-echo/model.js');
const { takeRow, dims } = require('../story-ending/model.js');
const { skin, contrast, mix } = require('../../skins/index.js');

const { carry, seen, MS } = require('./carry.js');

const STATES = ['idle', 'opening', 'done'];
const KINDS = ['next', 'fin'];   // 最后一章的尽头是 story-die 的 end，不在这里

function view(data) {
  const d = data && typeof data === 'object' ? data : {};
  const w = d.way && typeof d.way === 'object' ? d.way : null;
  const title = str(d.title);
  const way = w && KINDS.indexOf(w.kind) >= 0 ? { kind: w.kind, k: str(w.k), title: str(w.title), hold: !!w.hold, slow: !!w.slow } : null;
  return {
    title,
    lines: list(d.lines).map(str).filter(Boolean),
    gift: str(d.gift),
    state: STATES.indexOf(d.state) >= 0 ? d.state : 'idle',
    said: saidOf(d.said),
    answer: str(d.answer),
    misses: missesOf(d.misses),
    clean: cleanOf(d.clean),
    fresh: !!d.fresh,
    out: !!d.out,     // 那几行已经飞成题了：空着，位置不动
    hold: !!d.hold,   // 那句话正飞回来：先空着，位置留好
    /* 下一章没有名字就没有可点的东西：不显示，也不自动走 */
    way: way && way.title ? way : null,
    fly: flyOf(d.fly),
    stop: d.stop && str(d.stop.name) ? d.stop : null,   // 下一站的地图卡，story-stop 画
  };
}

/* 换章时盖在新一页上面的那两行字：先停在旧的位置，to 来了就走过去（carry.js）。整块一起走，不缩放，照网页 echo.js:84 */
function flyOf(f) {
  if (!f || typeof f !== 'object' || !seen(f.from, { h: Infinity }) || !str(f.title)) return null;
  const r = f.to ? carry(f.from, { x: f.to.x, y: f.to.y }, 0) : null;
  return { k: str(f.k), title: str(f.title), go: !!r,
    st: 'left:' + f.from.x + 'px;top:' + f.from.y + 'px;width:' + f.from.w + 'px;' + (r && !r.still ? 'transform:translate(' + (-r.x).toFixed(1) + 'px,' + (-r.y).toFixed(1) + 'px);transition:transform ' + MS + 'ms var(--cy-ease-way)' : '') };
}

/* 支线入口：连点只算一次；页面把 state 从 opening 改回 idle 才能再点。
   页面没来得及改成 opening 就失败、又写了一次 idle：至少隔 quiet 毫秒才放开，挡住连点 */
function gate(quiet) {
  const Q = quiet || 800;
  let last = 'idle', sent = -1;
  return {
    /* 页面写来一次状态，返回还要等多久才放开（0 = 已经放开或本来就没锁） */
    state(s, now) {
      const back = last !== 'idle' && s === 'idle';
      last = s;
      if (s !== 'idle' || sent < 0) return 0;
      if (back || now - sent >= Q) { sent = -1; return 0; }
      return Q - (now - sent);
    },
    tap(now) {
      if (last !== 'idle' || sent >= 0) return false;
      sent = now;
      return true;
    },
    get locked() { return sent >= 0 || last !== 'idle'; },
  };
}

/* 一章滑到底：到底以后停稳 still 毫秒才走，一次到底只走一次；离开底部再回来才算下一次。
   一打开就已经在底部（恢复进度、章太短）不算滑到底，得先离开过。 */
const STILL = 170, SLOW = 3000, AGAIN = 1200;   // SLOW：路上那颗还没掷，多停一会儿
const NEAR = 3200;   // 没滑到最底、名字已经亮出来，停这么久也走（真机 12-26：差一点到底，等 40 秒都不走）
function arrival() {
  let away = false, bottom = false, near = false, since = 0, fired = false, sent = -1e9;
  const wait = (slow) => Math.max(slow ? SLOW : STILL, bottom ? 0 : NEAR);
  return {
    /* 底线进出屏幕 */
    see(on, now) {
      if (!on) { away = true; fired = false; } else if (!bottom) since = now;
      bottom = on;
    },
    /* 名字亮出来多少（0–1），每变一次都从头数 */
    peek(v, now) { const on = v > 0.25; if (on && !bottom) since = now; near = on; },
    /* 换了下一章：重新算，但记得此刻是不是正停在底部 */
    reset() { away = !bottom; fired = false; sent = -1e9; },
    /* 量过了：这一刻底线在屏幕下面（微信的观察器一开始就看不见时不回话） */
    out() { away = true; },
    /* 重铺把组件换掉了：滑没滑过接着算，此刻在不在底部等新的观察器说 */
    keep() { bottom = near = false; fired = false; },
    /* 又滑动了（页面愿意告诉的话）：重新数 */
    move(now) { if ((bottom || near) && !fired) since = now; },
    /* 到点了没有 */
    due(now, hold, slow) {
      if (!(bottom || near) || !away || fired || hold || now - since < wait(slow) || now - sent < AGAIN) return false;
      fired = true; sent = now;
      return true;
    },
    /* 直接点：和自动走共用一次 */
    tap(now) {
      if (now - sent < AGAIN) return false;
      fired = true; sent = now;
      return true;
    },
    /* 还要停多久。中间重画多少次都从停稳那一刻算 */
    left(now, slow) { return Math.max(0, since + wait(slow) - now); },
    /* 掷完了：停在原地也要再走一次 */
    again() { fired = false; },
    get waiting() { return (bottom || near) && away && !fired; },
  };
}

/* 那一段空白露出来多少（0–1）→ 名字升到哪里（0–1）。名字挂在这一段的中间偏下，露出四成才开始看得见 */
const FROM = 0.42;
const rise = (ratio) => Math.max(0, Math.min(1, ((Number(ratio) || 0) - FROM) / (0.98 - FROM)));
const STEPS = [0].concat(Array.from({ length: 21 }, (_, i) => +(FROM + (i * (1 - FROM)) / 20).toFixed(3)));

/* 「第 N 章」那行的颜色：skins 的强调色（末世是橙）。小字要看得清，不够 4.5:1 就往墨色靠 */
function eyebrow(look, pal) {
  const s = skin(look, pal), bg = s.bg;
  let c = s.acc;
  for (let t = 0.05; t <= 1 && contrast(c, bg) < 4.5; t += 0.05) c = mix(s.acc, s.ink, t);
  return c;
}

/* 「收下…」那一行：字号、折行用结局那边的 takeRow；位置照网页，844 高时这一行正中离屏底 214 */
const TAKE_AT = 214 / 844;
function takeAt(title, W, H) {
  const l = takeRow(title, dims({ W, H }).inner);
  return { show: l.show, fs: l.fs, lh: l.lh, h: l.h, base: Math.round(H * TAKE_AT - l.h / 2) };
}

/* 箭头：每 every 毫秒一次，at 开始往右，back 开始回来；FLOW 线走一趟（网页 5 秒 70 像素，这里一趟 700） */
const TAP = { every: 2600, at: 1430, back: 1872 }, FLOW = 50000;

module.exports = { TAP, FLOW, eyebrow, takeAt, view, gate, arrival, rise, STEPS, STILL, SLOW, AGAIN, NEAR };
