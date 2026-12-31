// 手指在画布里的位置，页面像素。微信触摸事件、浏览器的指针和触摸事件都认。
// rect：画布在屏幕上的位置 { left, top, width, height }；画布被缩放过就再给 w、h（没缩放时的大小）
function point(e, rect) {
  const list = (e.touches && e.touches.length && e.touches) || (e.changedTouches && e.changedTouches.length && e.changedTouches);
  const t = list ? list[0] : e;
  const cx = t.clientX == null ? t.pageX : t.clientX;
  const cy = t.clientY == null ? t.pageY : t.clientY;
  // 微信画布的触摸点自带 x、y，已经是画布里的位置
  if (cx == null || !rect) return [t.x || 0, t.y || 0];
  const kx = rect.w && rect.width ? rect.width / rect.w : 1;
  const ky = rect.h && rect.height ? rect.height / rect.h : 1;
  return [(cx - rect.left) / kx, (cy - rect.top) / ky];
}

// 题里的手势都从这里过：
// 1 一次只认一根手指。第二根落下（落在题外面也算），手里的那一下按「被打断」收，两根都作废；抬起一根，再按下的那一根照常。
// 2 iPhone 从屏幕左边往右划就是返回，关不掉。从离左边 24 以内起手的，不算开始拖：点一下照样算，划过的当没碰；别的手指照常。
// 3 字体还没到、有字空着的时候不收手：看不见写的是什么，不能算作答。
// 组件的「按下」回真 = 手里拿住了东西。记在 took 上，外壳看它决定震不震；moves 数手指动了几下，外壳看它还在不在涨：手动着的时候不发不急的 setData。
// names：这一块的 [按下, 拖, 松手, 被打断]，照组件自己的方法名。一个组件有两块就套两层，手指是同一份账。
// taps：手指也点得到的那几个 bindtap。作废的手指抬起来时微信可能还补一个 tap，不能当成点了。
const EDGE = 24, SLIP = 10, LATE = 350;
const spot = (t) => [t.clientX == null ? t.pageX : t.clientX, t.clientY == null ? t.pageY : t.clientY];
const each = (l) => Array.from(l || []);
const has = (l, id) => l.some((t) => t.identifier === id);
const pen = require('./pen.js');
function edge(methods, names, taps) {
  const [down, move, up, cancel] = names, was = {};
  names.concat(taps || []).forEach((n) => { was[n] = methods[n]; });
  // hold 正认着的那一根；dead 作废了还没抬的；side 按下时题外面已经有的；free 作废以后抬过一根；foul 上一次作废的时刻（事件自己的时间）
  const book = (c) => { if (!c._grip) c._grip = { hold: null, dead: new Set(), side: new Set(), free: false, foul: null }; return c._grip; };
  const only = (e, t, off) => Object.assign({}, e, { changedTouches: [t], touches: off ? [] : [t] });
  const drop = (c, g, e) => { const h = g.hold; if (!h) return; g.hold = null; g.dead.add(h.id); h.stop.call(c, only(e, h.t, true)); };
  // 题外面后来又搭上的手指：题收不到它的按下，只在别人的 touches 里看得到
  const more = (g, e) => { const all = each(e.touches); g.side.forEach((id) => { if (!has(all, id)) g.side.delete(id); }); return all.filter((x) => x.identifier !== g.hold.id && !g.dead.has(x.identifier) && !g.side.has(x.identifier)); };
  const jam = (c, g, e, all) => { drop(c, g, e); all.forEach((t) => g.dead.add(t.identifier)); g.free = false; g.foul = e.timeStamp; };
  const out = {};
  out[down] = function onEdgeDown(e) {
    if (pen.blank()) return undefined;
    const g = book(this), ch = each(e.changedTouches), rest = each(e.touches).filter((t) => !has(ch, t.identifier)), t = ch[0];
    g.dead.forEach((id) => { if (!has(rest, id)) { g.dead.delete(id); g.free = true; } });
    const h = g.hold, lost = h && !has(rest, h.id);
    if (h && (h.edge || lost)) { drop(this, g, e); g.free = true; if (lost) g.dead.delete(h.id); }   // 搭在左边的那根让开；上一下没收到松手的先收掉
    if (ch.length > 1 || g.hold || (g.dead.size && !g.free)) { jam(this, g, e, ch); return undefined; }
    const p = spot(t);
    g.side = new Set(rest.map((x) => x.identifier));
    g.foul = null;
    const r = was[down].call(this, only(e, t)); this.took = !!r;
    g.hold = { id: t.identifier, t, stop: was[cancel], edge: p[0] < EDGE, x: p[0], y: p[1], far: false };
    return r;
  };
  out[move] = function onEdgeMove(e) {
    const g = book(this), h = g.hold; if (!h) return undefined;
    const t = each(e.changedTouches).find((x) => x.identifier === h.id), extra = h.edge ? [] : more(g, e);
    if (extra.length) { jam(this, g, e, extra); return undefined; }
    if (!t) return undefined;
    h.t = t; this.moves = (this.moves || 0) + 1;
    if (!h.edge) return was[move].call(this, only(e, t));
    const p = spot(t); if (Math.hypot(p[0] - h.x, p[1] - h.y) > SLIP) h.far = true;
    return undefined;
  };
  out[up] = function onEdgeUp(e) {
    const g = book(this), h = g.hold, ch = each(e && e.changedTouches);
    ch.forEach((t) => { if (g.dead.delete(t.identifier)) { g.free = true; g.foul = e.timeStamp; } });
    const t = h && (e ? ch.find((x) => x.identifier === h.id) : h.t); if (!t) return undefined;
    const extra = h.edge || !e ? [] : more(g, e);
    if (extra.length) { jam(this, g, e, extra); g.dead.delete(h.id); g.free = true; return undefined; }
    g.hold = null;
    // 有些设备把最后一段位移放在抬手事件里。点选题沿用各自的滑走距离，拖动题仍由题内落位。
    if (h.edge) {
      const p = spot(t);
      if (h.far || Math.hypot(p[0] - h.x, p[1] - h.y) > SLIP) {
        g.foul = e.timeStamp;
        return h.stop.call(this, only(e, t, true));
      }
    } else {
      const q = this.data?.data;
      if (q?.modern && (q.multi || q.kind === 'sorting' || q.kind === 'spell' && down === 'onTileDown')) {
        was[move].call(this, only(e, t));
      }
    }
    return was[up].call(this, only(e, t, true));
  };
  // 系统打断（来电、下拉），组件自己切出去、换题时也直接叫它，不带事件
  out[cancel] = function onEdgeCancel(e) {
    const g = book(this), ch = each(e && e.changedTouches);
    ch.forEach((t) => { if (g.dead.delete(t.identifier)) g.free = true; });
    if (g.hold && ch.length && !has(ch, g.hold.id)) return undefined;
    if (g.hold && !ch.length) g.dead.add(g.hold.id);   // 切出去的：那根还没抬，回来抬起时补的 tap 也不算
    if (e) g.foul = e.timeStamp;
    g.hold = null;
    return was[cancel].call(this, e);
  };
  (taps || []).forEach((n) => { out[n] = function onEdgeTap(e) { if (pen.blank()) return undefined; const g = book(this); return g.foul != null && e.timeStamp - g.foul < LATE ? undefined : was[n].call(this, e); }; });
  return Object.assign(methods, out);
}

// 选择题与证据表共用，按下和提交仍由各题判断。
const choiceControls = {
  demo() { if (this.m) { this.m.demo(); this.kick(); } },
  nudge() { if (this.can() && this.m) { const fn = this.m.nudge || this.m.demo; if (fn) { const r = fn.call(this.m); this.kick(); return r !== false; } } return false; },
  say(live) { if (this.on) this.setData({ live }); },
  busy(on) { if (this.held !== on) { this.held = on; if (this.on) this.triggerEvent('busy', { on }); } },
  can() { return this.m && (this.data.phase === 'play' || this.data.phase === 'off'); },
  onMove(e) { if (this.m) { e.changedTouches.forEach((t) => this.m.move(t.identifier, t.clientX, t.clientY)); this.kick(); } },
  onUp(e) { if (this.m) { e.changedTouches.forEach((t) => this.m.up(t.identifier)); if (!e.touches.length) this.busy(false); this.kick(); } },
  onCancel() { if (this.m) { this.m.cancel(); this.busy(false); this.kick(); } },
  onPick(e) { if (this.can()) { this.m.choose(Number(e.currentTarget.dataset.i)); this.kick(); } },
};

module.exports = { point, edge, EDGE, choiceControls };
