// 开场彩纸(原型 prototype/web/mp.html celebrate(fx, glow),themeOpening / op2 拉回全线后、介绍卡之前放一次)。
// 原型用 canvas-confetti 1.9.3;这里只搬它的粒子物理(randomPhysics / updateFetti 的 square / circle 两种),不引第三方库。
//   第一发:中间 90 片,spread 70,startVelocity 48,origin (0.5, 0.62),scalar 1.1,ticks 260
//   260ms 后:左右各 50 片,angle 60 / 120,spread 55,origin (0, 0.7) / (1, 0.7)
//   颜色:glow / #FFFFFF / #FFD66B / #7FD1FF
// 原型画布是 2 倍 CSS 像素(390×844 的屏,画布 780×1688),粒子物理按画布像素算;这里同样在「2× CSS 像素」里模拟,
// 画的时候缩回设备像素,任何 dpr 下与原型同大小、同速度。tick = 原型的一帧(1/60 s),慢放按 motionScale 拉长每一拍。
'use strict';

const PROTO_PX = 2;          // 原型画布像素 / CSS 像素
const SIDE_DELAY = 260;      // 左右两发晚 260ms(原型 setTimeout 260)
const TICK_MS = 1000 / 60;   // canvas-confetti 按 rAF 走,一帧一拍

const DEFAULTS = { particleCount: 50, angle: 90, spread: 45, startVelocity: 45, decay: 0.9, gravity: 1, drift: 0, ticks: 200, scalar: 1 };

/** 原型 celebrate 的三发 */
function shots(glow) {
  const colors = [rgb(glow) || rgb('#5AB8FF'), rgb('#FFFFFF'), rgb('#FFD66B'), rgb('#7FD1FF')]; // ds-ok 原型定值
  return [
    { at: 0, particleCount: 90, spread: 70, startVelocity: 48, origin: { x: 0.5, y: 0.62 }, colors, scalar: 1.1, ticks: 260 },
    { at: SIDE_DELAY, particleCount: 50, angle: 60, spread: 55, origin: { x: 0, y: 0.7 }, colors },
    { at: SIDE_DELAY, particleCount: 50, angle: 120, spread: 55, origin: { x: 1, y: 0.7 }, colors },
  ];
}

/** '#RGB' / '#RRGGBB' → {r,g,b};认不出返回 null */
function rgb(hex) {
  let s = String(hex || '').trim().replace(/^#/, '');
  if (/^[0-9a-f]{3}$/i.test(s)) s = s.replace(/./g, (c) => c + c);
  if (!/^[0-9a-f]{6}$/i.test(s)) return null;
  const n = parseInt(s, 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

/** 一发:canvas-confetti fireLocal + randomPhysics。W/H = 模拟空间(2× CSS 像素) */
function fire(shot, W, H, rand) {
  const o = Object.assign({}, DEFAULTS, shot); const R = rand || Math.random;
  const x = W * o.origin.x; const y = H * o.origin.y;
  const radAngle = o.angle * (Math.PI / 180); const radSpread = o.spread * (Math.PI / 180);
  const out = [];
  for (let n = o.particleCount; n--;) {
    out.push({
      x, y,
      wobble: R() * 10,
      wobbleSpeed: Math.min(0.11, R() * 0.1 + 0.05),
      velocity: o.startVelocity * 0.5 + R() * o.startVelocity,
      angle2D: -radAngle + (0.5 * radSpread - R() * radSpread),
      tiltAngle: (R() * 0.5 + 0.25) * Math.PI,
      color: o.colors[n % o.colors.length],
      shape: R() < 0.5 ? 'square' : 'circle',
      tick: 0, totalTicks: o.ticks, decay: o.decay, drift: o.drift,
      random: R() + 2, tiltSin: 0, tiltCos: 0, wobbleX: 0, wobbleY: 0,
      gravity: o.gravity * 3, scalar: o.scalar,
    });
  }
  return out;
}

/** 走一拍(canvas-confetti updateFetti 的物理部分);返回还活着没有 */
function step(p, rand) {
  const R = rand || Math.random;
  p.x += Math.cos(p.angle2D) * p.velocity + p.drift;
  p.y += Math.sin(p.angle2D) * p.velocity + p.gravity;
  p.velocity *= p.decay;
  p.wobble += p.wobbleSpeed;
  p.wobbleX = p.x + 10 * p.scalar * Math.cos(p.wobble);
  p.wobbleY = p.y + 10 * p.scalar * Math.sin(p.wobble);
  p.tiltAngle += 0.1;
  p.tiltSin = Math.sin(p.tiltAngle);
  p.tiltCos = Math.cos(p.tiltAngle);
  p.random = R() + 2;
  p.tick++;
  return p.tick < p.totalTicks;
}

/** 画一片(canvas-confetti updateFetti 的绘制部分;progress 用走这一拍之前的 tick) */
function draw(ctx, p) {
  const progress = (p.tick - 1) / p.totalTicks;
  const x1 = p.x + p.random * p.tiltCos; const y1 = p.y + p.random * p.tiltSin;
  const x2 = p.wobbleX + p.random * p.tiltCos; const y2 = p.wobbleY + p.random * p.tiltSin;
  ctx.fillStyle = 'rgba(' + p.color.r + ', ' + p.color.g + ', ' + p.color.b + ', ' + (1 - progress) + ')';
  ctx.beginPath();
  if (p.shape === 'circle' && ctx.ellipse) {
    ctx.ellipse(p.x, p.y, Math.abs(x2 - x1) * 0.6, Math.abs(y2 - y1) * 0.6, Math.PI / 10 * p.wobble, 0, 2 * Math.PI);
  } else {
    ctx.moveTo(Math.floor(p.x), Math.floor(p.y));
    ctx.lineTo(Math.floor(p.wobbleX), Math.floor(y1));
    ctx.lineTo(Math.floor(x2), Math.floor(y2));
    ctx.lineTo(Math.floor(x1), Math.floor(p.wobbleY));
  }
  ctx.closePath();
  ctx.fill();
}

/**
 * 一场彩纸,按时钟推进(时钟可注入,测试 / 慢放逐帧用)。
 * @param {{w:number,h:number,glow:string,scale?:number,rand?:Function}} o  w/h = CSS 像素;scale = 慢放倍数
 * @returns {{advance:(elapsed:number)=>boolean, render:(ctx:any, dpr:number)=>void, particles:()=>Array}}
 *   advance(elapsed ms,真实流逝)→ 还有没有要画的;render 清屏后画当前一帧
 */
function scene(o) {
  const W = o.w * PROTO_PX; const H = o.h * PROTO_PX; const k = o.scale > 0 ? o.scale : 1; const rand = o.rand;
  const pending = shots(o.glow); let live = []; let ticks = 0;
  return {
    advance(elapsed) {
      const want = Math.floor(elapsed / k / TICK_MS);
      // 按拍推进;到点的那一发在那一拍放出,下一拍才开始走(与 canvas-confetti 先建后画一致),大步跳帧也不会让晚发的多走
      const due = (tt) => { for (let i = pending.length - 1; i >= 0; i--) if (tt >= pending[i].at) live = live.concat(fire(pending.splice(i, 1)[0], W, H, rand)); };
      due(ticks * TICK_MS);
      while (ticks < want) { ticks++; live = live.filter((p) => step(p, rand)); due(ticks * TICK_MS); }
      return live.length > 0 || pending.length > 0;
    },
    render(ctx, dpr) {
      const s = (dpr || 1) / PROTO_PX;
      if (ctx.setTransform) ctx.setTransform(s, 0, 0, s, 0, 0);
      ctx.clearRect(0, 0, W, H);
      live.forEach((p) => { if (p.tick > 0) draw(ctx, p); });
    },
    particles() { return live; },
  };
}

module.exports = { scene, shots, fire, step, draw, rgb, SIDE_DELAY, TICK_MS, PROTO_PX };
