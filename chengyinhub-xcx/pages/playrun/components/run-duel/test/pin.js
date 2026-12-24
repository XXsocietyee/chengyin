/* 比图用：骰子滚到哪儿两边各滚各的，落定以后把小程序那颗（和宠物）挪到网页这次停的地方，再往下演，同一毫秒才有得比。只给 film.js 用，不进产品代码。
   清单里在 ['until','sum'] 后面写 ['pin']。两边都以镜头没推之前站的地方为原点：d 多远，x 往右。 */
'use strict';
const web = {
  /* 扔之前记下镜头站在哪 */
  mark: page => page.evaluate(() => { const X = window.__me.X; window.__c0 = [X.ct[0], X.ct[1]]; }),
  read: page => page.evaluate(() => {
    const m = window.__me, X = m.X, A = X.fw(), R = X.rt(), c = window.__c0, at = (x, z) => ({ d: (x - c[0]) * A[0] + (z - c[1]) * A[1], x: (x - c[0]) * R[0] + (z - c[1]) * R[1] }), p = m.die.pos, q = m.die.body.m.quaternion;
    return { die: at(p.x, p.z), y: p.y, q: [q.x, q.y, q.z, q.w], pet: at(X.pos[0], X.pos[1]), yaw: X.yaw(), cam: at(X.ct[0], X.ct[1]) };
  })
};
/* 在小程序那一页里跑，s 是 createStage 的返回值。走 cue：宠物就停在那儿，不再往它自己晃到的那一边走 */
const put = (s, k) => { const B = s.die.body; B.p[0] = k.die.x; B.p[1] = k.y; B.p[2] = -k.die.d; if (Math.abs(k.yaw) < 1e-4) B.q = k.q.slice(); s.cue('pet', 'place', [{ x: k.pet.x, d: k.pet.d }]); const v = s.scene.view; v.dz = k.cam.d; v.dx = k.cam.x; };
/* 小程序里图没有跨域一说，浏览器里要写明才量得到像素 */
const OPEN_PIC = `{const d=Object.getOwnPropertyDescriptor(HTMLImageElement.prototype,'src');Object.defineProperty(HTMLImageElement.prototype,'src',{...d,set(v){if(/^http/.test(v))this.crossOrigin='anonymous';d.set.call(this,v);}});}`;
module.exports = { web, put, OPEN_PIC };
