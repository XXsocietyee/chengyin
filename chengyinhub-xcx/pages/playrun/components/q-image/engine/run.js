'use strict';
// 把图、手、画接成一件事。不碰 wx，小程序里和截图网页里跑的是同一份。
const { createModel } = require('./model.js');
const { openGl, openFlat } = require('./draw.js');
const P = require('./pics.js');
const { colors } = require('../../q-kit/colors.js');

const ROOM = 26;      // 图的四周要多出这么多，放圈的边和光
const LATE = 8;       // 一张图最多等几秒，等不到先写字；后来到了再换上去

/**
 * o = { st, clock, look, pal, reduced, options, W, H, up, top, room, y1, peak 推近后图的上沿, seed, say(),
 *       lost() 给了就不画写字的卡，answer(i) settle({ok, at, image 路径的承诺}) feel(name) busy(on) step(n) loaded({R, plain}) }
 * y 从摆图那块的上沿往上 ROOM 算起；画布比它还高出 up，给镜片。top 是 y=0 在屏幕上的高，材质的纹路按屏幕铺。
 * st 是 stage() 的结果，clock 是 q-kit 的 Clock。贴图传不上去会叫 o.flat()，外面换一块二维画布再开。
 */
function open(o) {
  const { st, clock, options } = o;
  const n = Math.min(4, options.length);
  const { face } = colors(o.look, o.pal);
  const pen = st.gl ? openGl(st, o.look, o.pal, o.up || 0, o.top || 0) : openFlat(st, o.look, o.pal, o.up || 0);
  let dead = false;
  const kick = () => { if (!dead) clock.kick(loop); };
  const m = createModel({
    n, look: o.look, W: o.W, H: o.H, y0: ROOM + 8, y1: o.y1 || o.H - 22, up: o.up, peak: o.peak, room: o.room, reduced: o.reduced, multi: o.multi, ready: o.ready, changed: o.changed, seed: o.seed, say: o.say, kick,
    answer: o.answer, feel: o.feel, busy: o.busy, step: o.step,
    settle(d) {
      if (!d.ok || !d.at) { o.settle(d); return; }
      pen.paint(m);
      o.settle({ ok: true, at: d.at, image: pen.shot(m, d.at).catch(() => '') });
    },
  });
  function loop(dt, now) {
    if (dead) return false;
    const go = m.step(dt, now);
    if (!dead) pen.paint(m);
    return go;
  }

  const imgs = new Array(n).fill(null);
  const plain = new Array(n).fill(false);
  const name = (i) => options[i].alt || options[i].label || `第 ${i + 1} 张`;
  // 贴图给到推近以后还清楚的大小，再大没用
  const side = (r) => Math.max(r.w, r.h) * 2 * st.dpr * 1.9;
  let open_ = false;
  let left = n;
  function put(i, r) {
    const ar = r.w / r.h;
    return imgs[i] ? P.crop(st, imgs[i], ar, side(r)) : P.card(st, name(i), ar, side(r), face);
  }
  function give(list) {
    try { pen.pics(list, imgs); } catch (e) { if (!st.gl) throw e; list.forEach((c) => c && P.drop(c)); o.flat(); return false; }
    if (st.gl) list.forEach((c) => c && P.drop(c));   // 已经在显卡里了
    return true;
  }
  let quit = false;
  const gone = () => { if (!dead && !open_ && !quit) { quit = true; o.lost(); } };   // 指认：有一张取不到，整题换成选择，不画写着字的卡
  function start() {
    if (open_ || dead || quit) return;
    if (o.lost && imgs.some((x) => !x)) { gone(); return; }
    open_ = true;
    for (let i = 0; i < n; i += 1) plain[i] = !imgs[i];
    const ar = imgs.map((im) => (im ? P.ratio(im) : 1.25));
    if (!give(m.place(ar).map((r, i) => put(i, r)))) return;   // 先有图，再亮出来：重进时一亮就要存成品图
    imgs.fill(null);   // 原图用完就放
    m.ready(ar, plain);
    if (o.loaded) o.loaded({ R: m.home(), plain: plain.slice() });
  }
  options.slice(0, n).forEach((q, i) => {
    P.take(st, q.img).then((im) => {
      if (dead || quit) return;
      left -= 1;
      if (!im && o.lost) { gone(); return; }
      if (im && im.width && im.height) imgs[i] = im;
      if (!open_) { if (!left) start(); return; }
      if (!imgs[i]) return;
      // 来晚了：占着原来的位置换上去
      plain[i] = false;
      m.light(plain);
      const list = new Array(n).fill(null);
      list[i] = put(i, m.home()[i]);
      const ok = give(list);
      imgs[i] = null;
      if (ok) { if (o.loaded) o.loaded({ R: m.home(), plain: plain.slice() }); kick(); }
    });
  });
  clock.after(LATE, start);
  if (!st.gl) pen.pics(options.slice(0, n).map(() => P.blank(st)));
  kick();
  return { m, kick, free() { dead = true; pen.free(); } };
}

module.exports = { open, ROOM };
