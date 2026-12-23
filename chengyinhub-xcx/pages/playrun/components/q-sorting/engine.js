// 把手（model）、画（draw）、时钟接在一起。小程序的 index.js 和截图的 demo.js 用同一个。
const { Clock } = require('../q-kit/clock.js');
const { createModel } = require('./model.js');
const { createView, measure } = require('./draw.js');

// 画布放哪：题的那一块，上下各留一点给影子
function boxOf(area) {
  const y = area.top - 8;
  return { x: 0, y, w: area.w, h: Math.min(area.h, area.bottom + 14) - y };
}

// o = { canvas, clock | 无, area, look, pal, reduced, data, receipt, flat, on:{answer step settle feel rows verdict} }
// 拿不到 webgl 回 null，换一块二维画布再来一次，flat:true
function createEngine(o) {
  const on = o.on || {};
  const view = createView({ canvas: o.canvas, box: boxOf(o.area), dpr: o.area.dpr, look: o.look, pal: o.pal, flat: o.flat });
  if (!view) return null;
  const clock = Clock(o.clock ? { clock: o.clock } : { canvas: o.canvas });
  let m = null;
  let dead = false;
  const frame = (dt, now) => {
    if (dead) return false;
    const go = m.step(dt, now);
    view.paint(m.G);
    return go || !!m.G.grow;
  };
  const kick = () => { if (m && !dead) clock.kick(frame); };
  const emit = (name, detail) => {
    if (dead) return;
    if (name === 'kick') kick();
    else if (name === 'final') {
      // 停在最后一帧，再把成品裁下来
      clock.after(0, () => {
        view.paint(m.G);
        if (on.settle) on.settle({ seq: detail.seq, final: true, crop: view.crop(m.G) });
      });
    } else if (on[name]) on[name](detail);
  };
  m = createModel({ data: o.data, area: o.area, look: view.tones.look, face: view.tones.face, measure, reduced: o.reduced, receipt: o.receipt, now: clock.now, emit });
  kick();
  return {
    canvas: o.canvas,
    model: m,
    view,
    clock,
    paint: () => view.paint(m.G),
    skin(look, pal) {
      view.skin(look, pal);
      m.look(view.tones.look, view.tones.face);
      m.G.fresh = true;
      kick();
    },
    kick,
    free() {
      dead = true;
      clock.stop();
      view.free();
    },
  };
}

module.exports = { createEngine, boxOf };
