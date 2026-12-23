// 替身：run-duel 还没到，先用它给 geo、收 cue。宠物是一个同样大小的色块，骰子是一个圆加数字，不画新形象。
const { createView, restGeo, REST, RAD } = require('../../engine/view.js');

function createDuel({ W, H, n, need }) {
  const view = createView({ W, H }), cam = { dz: 0, dx: 0 }, to = { dz: 0, dx: 0 };
  // 掷完以后骰子停在这儿：离自己远了一点，和原型落定的地方差不多
  const die = { d: 22, x: 0.4, face: String(n), heat: 0.2, luck: 0 }, rival = { heat: 0.8 }, pet = { d: view.home.d, x: view.home.x, act: 'idle', say: '', sq: 0 }, log = [];
  const ball = (o, k) => { const q = view.proj(o.d, o.x, REST * k, cam); return { x: q.x, y: q.y, r: RAD * k * q.k }; };
  const geo = () => {
    const p = view.proj(pet.d, pet.x, 0, cam), h = restGeo(view).pet.h * p.k / view.proj(view.home.d, 0, 0).k;
    return { W, H, die: ball(die, 1), rival: ball(view.rival, 1.34), pet: { x: p.x, t: p.y - h, b: p.y, w: h * 0.945, h } };
  };
  return {
    view, die, pet, rival, log, geo,
    cue(who, act, args) {
      const a = args || [];
      log.push([who, act].concat(a));
      if (who === 'cam') { to.dz = act === 'by' ? to.dz + a[0].dz : a[0].dz; to.dx = act === 'by' ? to.dx + a[0].dx : a[0].dx; }
      if (who === 'die' && act === 'face') die.face = a[0];
      if (who === 'die' && act === 'heat') die.heat = a[0];
      if (who === 'die' && act === 'luck') die.luck = a[0];
      if (who === 'rival' && act === 'heat') rival.heat = a[0];
      if (who === 'pet' && act === 'place') { pet.d = a[0].d; pet.x = a[0].x; }
      if (who === 'pet' && act === 'act') pet.act = a[0];
      if (who === 'pet' && act === 'say') pet.say = a[0];
      if (who === 'pet' && act === 'hush') pet.say = '';
    },
    step(ms) { const k = 1 - Math.exp(-ms / 200); cam.dz += (to.dz - cam.dz) * k; cam.dx += (to.dx - cam.dx) * k; },
    settle() { cam.dz = to.dz; cam.dx = to.dx; },
    need: need || 11,
  };
}
module.exports = { createDuel };
