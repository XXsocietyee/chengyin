// 截图用。每种手势一个场景，加 -still 的是减弱动态；all 是八种放在一张里。
const { createNudge } = require('../../core/nudge.js');
const { KINDS, LENGTH, plan, frame, still } = require('./engine/draw.js');

const AIM = {
  tap: [[0, 0]],
  drag: [[-58, 38], [58, -34]],
  link: [[-72, -34], [72, 34]],
  swipe: [[66, 0], [-66, 0]],
  hold: [[0, 0]],
  tilt: [[0, 0]],
  shake: [[0, 0]],
  throw: [[-14, 66], [22, -78]],
};

function show(env, kind, cx, cy, reduced) {
  const [from, to] = AIM[kind].map(([x, y]) => ({ x: cx + x, y: cy + y }));
  const o = { kind, from, to, skin: env.skin };
  const parts = plan(o);
  const nodes = parts.map(() => env.text('', ''));
  const paint = (moves) => nodes.forEach((node, i) => {
    node.style.cssText = parts[i].css + moves[i];
  });
  paint(frame(o, 0));
  const nudge = createNudge({
    clock: env.clock,
    reduced,
    length: LENGTH[kind],
    play: (p) => paint(frame(o, p)),
    still: (on) => paint(on ? still(o) : frame(o, 0)),
  });
  nudge.start();
  return nudge;
}

const scenes = {};
const add = (name, at, list) => {
  [false, true].forEach((quiet) => {
    scenes[quiet ? `${name}-still` : name] = {
      at: quiet ? [100] : at,
      mount(env) {
        const all = list(env).map(([kind, x, y]) => show(env, kind, x, y, quiet || env.reduced));
        return { free: () => all.forEach((one) => one.free()) };
      },
    };
  });
};
KINDS.forEach((kind) => {
  const at = [0.3, 0.55, 0.85].map((k) => Math.round(LENGTH[kind] * k));
  add(kind, at, (env) => [[kind, env.W / 2, env.H / 2]]);
});
add('all', [350, 700, 1000], (env) => KINDS.map((kind, i) => [
  kind,
  env.W * (0.25 + 0.5 * (i % 2)),
  env.H * (0.125 + 0.25 * Math.floor(i / 2)),
]));

module.exports = { scenes };
