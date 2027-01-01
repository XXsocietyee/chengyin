'use strict';
// 把图、手、画接成一件事。不碰 wx，小程序里和截图网页里跑的是同一份。
const { createModel } = require('./model.js');
const { openGl, openFlat } = require('./draw.js');
const P = require('./pics.js');
const { freeImage } = require('../../../core/canvas.js');
const { inBox } = require('./shape.js');
const { colors } = require('../../q-kit/colors.js');

const ROOM = 26;      // 图的四周要多出这么多，放圈的边和光
const LATE = 8;       // 一张图最多等几秒，等不到先写字；后来到了再换上去

/**
 * o = { st, clock, look, pal, reduced, options, W, H, up, top, room, y1, peak 推近后图的上沿, floor 没有回复时图最低到哪, seed, say(),
 *       answer(i) settle({ok, at, image 路径的承诺}) feel(name) busy(on) step(n) loaded({R, plain}) }
 * y 从摆图那块的上沿往上 ROOM 算起；画布比它还高出 up，给镜片。top 是 y=0 在屏幕上的高，材质的纹路按屏幕铺。
 * st 是 stage() 的结果，clock 是 q-kit 的 Clock。贴图传不上去会叫 o.flat()，外面换一块二维画布再开。
 */
function open(o) {
  const { st, clock, options } = o;
  const n = Math.min(4, options.length);
  const { face } = colors(o.look, o.pal);
  const pen = st.gl ? openGl(st, o.look, o.pal, o.up || 0, o.top || 0, o.dice) : openFlat(st, o.look, o.pal, o.up || 0, o.dice);
  let dead = false;
  const kick = () => { if (!dead) clock.kick(loop); };
  const m = createModel({
    n, look: o.look, dice: o.dice, W: o.W, H: o.H, y0: ROOM + 8, y1: o.y1 || o.H - 22, up: o.up, peak: o.peak, floor: o.floor, top: o.top || 0, room: o.room, reduced: o.reduced, multi: o.multi, ready: o.ready, changed: o.changed, seed: o.seed, say: o.say, now: clock.now, kick,
    answer: o.answer, feel: o.feel, busy: o.busy, step: o.step,
    settle(d) {
      if (!d.ok || !d.at) { o.settle(d); return; }
      pen.paint(m);
      o.settle({ ok: true, at: d.at, image: pen.shot(m, d.at).catch(() => '') });
    },
  });
  let painted = false;
  function loop(dt, now) {
    if (dead) return false;
    const go = m.step(dt, now);
    if (dead) return false;
    try {
      pen.paint(m);
      if (!painted && open_ && m.g.inn > .2 && (!m.g.on || m.g.on.every(v => v > .2))) {
        if (st.gl && (st.gl.isContextLost?.() || st.gl.getError())) { o.flat('draw'); return false; }
        painted = true;
        o.painted?.(plain);
      }
    } catch (e) { if (!o.flat) throw e; o.flat('draw'); return false; }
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
  function give(i, r) {
    const list = [];
    const cv = put(i, r);
    list[i] = cv;
    try { pen.pics(list, imgs); }
    catch (e) { if (!st.gl) throw e; o.flat('upload'); return false; }
    finally { if (st.gl) P.drop(cv); }
    return true;
  }
  const here = new Array(n).fill(false);   // 到了的，取不到的也算（写着字的卡）
  const size = new Array(n).fill(0);       // 已经给显卡的那张多大
  // 开着掷骰的：到一张出一张，没到的不画。第一张到的时候排好格子（别的先按 4:3 留），以后不再挪，后到的缩在自己那一格里
  let cells = null;
  function lay() {
    if (!o.dice) return m.place(imgs.map((im) => (im ? P.ratio(im) : 1.25)));
    if (!cells || m.g.inn === 0 || !m.g.on.some((v) => v > 0)) cells = m.place(imgs.map((im) => (im ? P.ratio(im) : 4 / 3)));
    return cells.map((c, i) => (imgs[i] ? inBox(c, P.ratio(imgs[i])) : c));
  }
  function part(i) {
    here[i] = true;
    const R = lay();
    if (!give(i, R[i])) return;
    size[i] = side(R[i]);
    m.part(R, here, here.map((on, k) => on && !imgs[k]));
    kick();
  }
  function start(immediate = false) {
    if (open_ || dead) return;
    open_ = true;
    for (let i = 0; i < n; i += 1) plain[i] = !imgs[i];
    const ar = imgs.map((im) => (im ? P.ratio(im) : 1.25));
    const R = m.g.grid ? m.place(ar) : lay();
    for (let i = 0; i < n; i++) {
      if (size[i] && Math.abs(side(R[i]) / size[i] - 1) < 0.1) continue;
      if (!give(i, R[i])) return;
    }
    imgs.forEach(freeImage);   // 原图用完就放
    imgs.fill(null);
    m.ready(ar, plain, o.dice ? R : null, immediate);
    if (o.loaded) o.loaded({ R: m.home(), plain: plain.slice() });
  }
  const pending = new Set();
  options.slice(0, n).forEach((q, i) => {
    const job = {};
    pending.add(job);
    P.take(st, q.img, job).then((im) => {
      pending.delete(job);
      if (dead) { freeImage(im); return; }
      left -= 1;
      if (im && im.width && im.height) imgs[i] = im;
      if (!open_) {
        if (!left) start();
        // 同一帧内到齐就直接按最终尺寸裁，别先按缺图布局裁一遍再传一次。
        else if (o.dice) clock.after(0, () => {
          if (dead || open_) return;
          try { part(i); } catch (_) { o.flat('crop'); }
        });
        return;
      }
      if (!imgs[i]) return;
      // 来晚了：占着原来的位置换上去
      painted = false;
      plain[i] = false;
      m.light(plain);
      const ok = give(i, m.home()[i]);
      freeImage(imgs[i]);
      imgs[i] = null;
      if (ok) { if (o.loaded) o.loaded({ R: m.home(), plain: plain.slice() }); kick(); }
    }).catch(() => { if (!dead) o.flat('crop'); });
  });
  clock.after(LATE, start);
  if (!st.gl) pen.pics(options.slice(0, n).map(() => P.blank(st)));
  kick();
  return { m, kick, start, free() {
    dead = true;
    pending.forEach(job => { job.dead = true; if (job.quit) job.quit(); });
    pending.clear();
    imgs.forEach(freeImage); imgs.fill(null); pen.free();
  } };
}

module.exports = { open, ROOM };
