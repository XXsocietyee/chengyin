// 城市那本从头到尾：画好几张贴图、交给 WebGL、按毫秒出每一帧。不碰 wx。
const { measure, fit, seedOf } = require('./kit.js');
const { paint } = require('./city-paint.js');
const { engine, shoot, hold, press, at, rest: REST, LONG, HIT, STILL } = require('./city-gl.js');
const { cityTint } = require('../../skins/passport.js');
const { MAX_SIDE, freeCanvas } = require('../../core/canvas.js');

// gl 已经定好大小；sw、sh 页面像素；lamps 两种灯色，各 [r, g, b]（0～1）；make、rest、lap 见 city-paint.js
async function openCity({ gl, trip, photos, lamps, sw, sh, dpr, make, rest, lap }) {
  const Z = measure(sw, sh);
  const seed = seedOf(trip.id);
  const art = await paint({ trip, photos, seed, Z, D: dpr, k: Math.min(dpr * 2, MAX_SIDE / (Z.H * 2)), make, rest, lap });
  const view = { Z, seed, lamps, tint: cityTint, ...art };
  const E = engine(gl, view);
  [art.lines, art.deep, art.glow, art.halo, art.front, ...art.pics.map((p) => p.c), ...art.spare].forEach(freeCanvas);
  lap('上显卡');
  const F = fit(Z);
  await rest();
  hold(E, view, F);
  lap('盖章备好');
  return { frame: (t) => (t >= STILL && t < LONG ? press : shoot)(E, view, F, t == null || t >= LONG ? REST : at(t)), off: E.off };
}

// 手感：掀到底、两张照片插到位、章落下
const CUES = [[1330, 'snap'], [1500, 'tick'], [1640, 'tick'], [HIT, 'slam']];

module.exports = { openCity, LONG, CUES };
