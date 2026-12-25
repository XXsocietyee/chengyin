/* 问：跟立着的那样东西聊，宠物坐在旁边听。照原型 play3d.js 的 askIt 和 pet.js 的 askOn。
   只点写好的选项，不打字，不接 AI。句子从外面放在 leg.ask 里：{open, more, items:[{q, say, back:[{t, say}]}]}，名字写 {pet}。
   没有句子 can(leg) 就是假，不出入口。输入多一种 {type:'pick', i}：点了 view.options 的第几个。 */
const K = require('./_kit.js');
const list = leg => leg && leg.ask && Array.isArray(leg.ask.items) ? leg.ask.items.filter(q => q && q.q && q.say) : [];
const options = s => s.back ? s.back.map(b => ({ t: b.t, say: b.say })) : s.left.length ? s.left.slice(0, 3).map(i => ({ t: s.items[i].q, i })) : s.more ? [] : [{ t: '聊完了', end: 1 }];   // 还有一句没说，说了再收
/* 它说着话也能接着点，照网页的 chips：st 一直是 you，只有等它开口的那一下是 think */
function tell(s, a) { if (s.log.length) K.buzz(s, 'tick'); s.log.push({ me: 0, t: a.say }); const ms = K.clamp(a.say.length * 120, 1100, 3400); s.from = s.t; s.talk = s.t + ms; s.prop.hop = .6; K.tone(s, 300, .08, .06); K.act(s, 'sniff'); K.later(s, ms, 'said', a.hit); }
/* 它开口时左右摇、小跳，说完很快站住，数照网页 askIt 的 step */
const sway = s => { const on = s.t < s.talk, t = Math.min(s.t, s.talk) - s.from; return s.reduced || !s.talk ? [0, 0] : [Math.sin(t / 90) * .045 * (on ? 1 : Math.exp((s.talk - s.t) / 158)), on ? Math.abs(Math.sin(t / 130)) * .22 : 0]; };
module.exports = Object.assign(K.define('ask', {
  pu: c => c.h * (c.h < 700 ? .23 : .27) * .56 * K.C.distRow(c, c.h < 700 ? .3 : .37) / c.f,
  init(s, leg) {
    const c = s.cam, low = c.h < 700, D = K.C.distRow(c, low ? .3 : .37), o = K.T.of(leg), z = Math.min(c.h * (low ? .23 : .27) / o.h, c.w * .46 / o.w) * D / c.f, a = leg.ask || {}, items = list(leg);
    K.place(s, D, c.w * .1 * D / c.f, z / o.k); K.side(s, D * .97, 1);
    Object.assign(s, { open: a.open || '', more: a.more || '', items, left: items.map((_, i) => i), log: [], was: [], back: null, talk: 0, hit: -999, st: 'you' }); if (items.length) K.later(s, 650, 'open'); else K.end(s, false);
  },
  on: {
    open(s) { if (s.open) tell(s, { say: s.open }); }, answer(s, a) { s.st = 'you'; s.back = a.back; tell(s, a); },
    said(s, hit) { if (hit) { K.act(s, 'poke', 700 /* 抖完回到待机，脸朝玩家 */); K.hop(s, 0); } else K.act(s, 'idle'); /* 答完一句，旁边听的那只抖一下 */ K.ask(s); if (!s.back && !s.left.length && s.more) K.later(s, 500, 'more'); },
    more(s) { const t = s.more; s.more = ''; tell(s, { say: t }); }
  },
  input(s, ev) {
    if (ev.type === 'down') { const c = s.cam, q = s.prop, a = K.C.px(c, q.d, q.x, q.top), b = K.C.px(c, q.d, q.x, 0); if (ev.y > a.y - 12 && ev.y < b.y + 12 && Math.abs(ev.x - b.x) < 80) { q.hop = 1; s.hit = s.t; K.buzz(s, 'press'); } return; }   // 点那样东西，它抖一下
    if (ev.type !== 'pick' || s.st !== 'you') return; const o = options(s)[ev.i]; if (!o) return; if (o.end) return K.end(s, true);
    s.was = options(s).map(q => q.t); const q = o.i == null ? o : s.items[o.i], back = o.i == null ? [] : (q.back || []).filter(b => b && b.t && b.say); s.back = null; s.left = s.left.filter(i => i !== o.i);
    if (!s.log.length && s.open) s.log.push({ me: 0, t: s.open }); s.tm = []; s.log.push({ me: 1, t: o.t }); s.st = 'think'; K.buzz(s, 'press'); K.later(s, 450, 'answer', { say: q.say, hit: o.i != null, back: back.length ? back : null });
  },
  step() {},
  view(s) {
    const on = s.t < s.talk, [rot, up] = sway(s), q = K.propView(s, { mv: { talk: on ? 1 : 0, down: s.t - s.hit < 130 ? 1 : 0 }, rot: Math.abs(rot) < .001 ? 0 : +rot.toFixed(4) }, up);
    const ask = s.st === 'you' && !s.over;
    return { things: [q], log: s.log.slice(-12), fin: ask && !s.back && !s.left.length ? 1 : 0, options: s.over ? [] : ask ? options(s).map(o => o.t) : s.was /* 它想的时候那排先不动 */, hint: ask && !on && (s.asked != null || !s.open) /* 它先开口，再示范 */ && options(s).length ? K.hint(s, 'pick', []) : null };
  }
}), { can: leg => list(leg).length > 0 });
