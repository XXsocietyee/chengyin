'use strict';
// 优惠码「化尘」粒子:票面从一端被扫成细尘,尘先聚拢,再沿一条弧线流进合计旁的小票位。
// 只碰 canvas 2D 上下文(小程序 type="2d" 与浏览器同一套接口),不碰 wx / DOM,
// 所以同一份文件既给组件用,也能在 node 里单测、在浏览器里预览。
//
// 每一粒都是真的在积分:弹簧拉向它在弧线上的落点、阻尼收速度,
// 不是按时间轴摆位置 —— 所以尾巴会甩、弯道会散,被打断也不会跳。

const PALETTE = ['#FFFFFF', '#E6DAFF', '#CDE6FF', '#FFD6EE', '#D2FFEA', '#FFF1C4'];

const DEFAULTS = {
  count: 900,
  seed: 7,
  dir: 1,          // 1 = 票面从左往右被扫掉,尘从右端流出;-1 反向
  sweepMs: 380,    // 票面扫完的时长(宿主的遮罩过渡要用同一个数)
  holdMs: 330,     // 第一粒离开票位前,尘云停留的时长
  spreadMs: 340,   // 头尾出发时刻之差:越大流越长
  travelMs: 450,   // 单粒走完弧线的时长
};

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function clamp01(v) { return v < 0 ? 0 : (v > 1 ? 1 : v); }
function smooth(v) { const t = clamp01(v); return t * t * (3 - 2 * t); }

// 弧线是一道 S 弯:从票的出口端先往下走,横扫过页面中部,再从上方落进小票位。
// 两个控制点都留在页面的深色区里 —— 尘是加色混合,压在白色主按钮上会看不见。
function buildSpine(from, to, viewW, dir) {
  const p0 = { x: dir > 0 ? from.x + from.w : from.x, y: from.y + from.h / 2 };
  const p3 = { x: to.x + to.w / 2, y: to.y + to.h / 2 };
  const drop = p3.y - p0.y;
  const pad = 14;
  const clampX = function (v) { return Math.max(pad, Math.min(viewW - pad, v)); };
  // 目标在左半屏就从它的右上方落下来,反之亦然
  const side = p3.x < viewW / 2 ? 1 : -1;
  return {
    p0,
    p1: { x: clampX(p0.x + dir * viewW * 0.1), y: p0.y + drop * 0.5 },
    p2: { x: clampX(p3.x + side * viewW * 0.3), y: p3.y - drop * 0.62 },
    p3,
  };
}

function spineAt(sp, t, out) {
  const u = 1 - t;
  const a = u * u * u, b = 3 * u * u * t, c = 3 * u * t * t, d = t * t * t;
  out.x = a * sp.p0.x + b * sp.p1.x + c * sp.p2.x + d * sp.p3.x;
  out.y = a * sp.p0.y + b * sp.p1.y + c * sp.p2.y + d * sp.p3.y;
  // 切线 → 法线,用来把流摊出宽度
  const tx = 3 * u * u * (sp.p1.x - sp.p0.x) + 6 * u * t * (sp.p2.x - sp.p1.x) + 3 * t * t * (sp.p3.x - sp.p2.x);
  const ty = 3 * u * u * (sp.p1.y - sp.p0.y) + 6 * u * t * (sp.p2.y - sp.p1.y) + 3 * t * t * (sp.p3.y - sp.p2.y);
  const len = Math.sqrt(tx * tx + ty * ty) || 1;
  out.nx = -ty / len;
  out.ny = tx / len;
  return out;
}

/**
 * @param {object} o
 * @param {{x:number,y:number,w:number,h:number}} o.from 票面在画布里的位置(CSS px)
 * @param {{x:number,y:number,w:number,h:number}} o.to   合计旁小票位
 * @param {number} o.width 画布宽(CSS px)
 */
function createDust(o) {
  const cfg = Object.assign({}, DEFAULTS, o);
  const from = cfg.from, to = cfg.to;
  const n = Math.max(1, cfg.count | 0);
  const rnd = mulberry32(cfg.seed);
  const dir = cfg.dir < 0 ? -1 : 1;
  const spine = buildSpine(from, to, cfg.width, dir);
  const palette = cfg.palette || PALETTE;

  const x = new Float32Array(n), y = new Float32Array(n);
  const vx = new Float32Array(n), vy = new Float32Array(n);
  const born = new Float32Array(n), go = new Float32Array(n), dur = new Float32Array(n);
  const lat = new Float32Array(n), endX = new Float32Array(n), endY = new Float32Array(n);
  const size = new Float32Array(n), base = new Float32Array(n), phase = new Float32Array(n);
  const fade = new Float32Array(n);   // 落位后的淡出进度 0→1
  const color = new Uint8Array(n);
  const state = new Uint8Array(n);    // 0 未生 1 尘云 2 在流 3 已落位

  for (let i = 0; i < n; i++) {
    const fx = rnd();                 // 沿票面的位置
    const along = dir > 0 ? fx : 1 - fx;   // 0 = 最先被扫到的那端
    x[i] = from.x + fx * from.w;
    y[i] = from.y + rnd() * from.h;
    born[i] = along * cfg.sweepMs + rnd() * 40;
    // 离出口近的先走:尘云是从出口那端被抽走的
    go[i] = cfg.sweepMs * 0.25 + cfg.holdMs + (1 - along) * cfg.spreadMs + rnd() * 70;
    if (go[i] < born[i] + 120) go[i] = born[i] + 120;
    dur[i] = cfg.travelMs * (0.88 + rnd() * 0.24);
    lat[i] = rnd() * 2 - 1;
    endX[i] = to.x + rnd() * to.w;
    endY[i] = to.y + rnd() * to.h;
    const glint = rnd() < 0.08;
    size[i] = glint ? 1.9 + rnd() * 0.7 : 0.5 + rnd() * 0.8;
    base[i] = glint ? 1 : 0.45 + rnd() * 0.5;
    phase[i] = rnd() * Math.PI * 2;
    color[i] = (rnd() * palette.length) | 0;
  }

  const pt = { x: 0, y: 0, nx: 0, ny: 0 };
  const halfH = from.h * 0.5;
  const api = { time: 0, count: n, absorbed: 0, done: false, spine, sweepMs: cfg.sweepMs };

  function stepOnce(dt) {
    const h = dt / 1000;
    const t = api.time += dt;
    let landed = 0;
    for (let i = 0; i < n; i++) {
      let s = state[i];
      if (s === 3) {
        landed++;
        if (fade[i] < 1) fade[i] = Math.min(1, fade[i] + dt / 110);
        continue;
      }
      if (s === 0) {
        if (t < born[i]) continue;
        // 被扫下来那一下:向四周松开一点,整体略微落后于扫过去的那条线
        const ang = phase[i] * 3.1;
        const sp0 = 10 + 34 * ((i * 0.6180339) % 1);
        vx[i] = Math.cos(ang) * sp0 - dir * 16;
        vy[i] = Math.sin(ang) * sp0 - 6;
        s = state[i] = 1;
      }
      let ax = 0, ay = 0, drag;
      if (s === 1 && t < go[i]) {
        // 尘云:飘 + 临走前往出口聚
        const gather = smooth((t - (go[i] - 260)) / 260);
        const gx = spine.p0.x - dir * halfH * 0.6;
        ax = (gx - x[i]) * 22 * gather + Math.sin(t * 0.006 + phase[i]) * 26;
        ay = (spine.p0.y + lat[i] * halfH * 0.7 - y[i]) * 22 * gather + Math.cos(t * 0.005 + phase[i] * 1.7) * 26;
        drag = 3.2;
      } else {
        if (s === 1) s = state[i] = 2;
        const u = clamp01((t - go[i]) / dur[i]);
        const prog = u * u * (3 - 2 * u);
        spineAt(spine, prog, pt);
        // 流的宽度:出口处约半张票高,很快收成一束,进小票位前再摊开成票的形状
        const wide = 7 + (halfH * 0.8 - 7) * (1 - smooth(prog * 3.2));
        const land = smooth((prog - 0.8) / 0.2);
        const tx = (pt.x + pt.nx * lat[i] * wide) * (1 - land) + endX[i] * land;
        const ty = (pt.y + pt.ny * lat[i] * wide) * (1 - land) + endY[i] * land;
        ax = (tx - x[i]) * 260;
        ay = (ty - y[i]) * 260;
        drag = 24;
        if (u >= 1) {
          const dx = tx - x[i], dy = ty - y[i];
          if (dx * dx + dy * dy < 9 || t > go[i] + dur[i] + 260) { state[i] = 3; landed++; continue; }
        }
      }
      vx[i] += (ax - vx[i] * drag) * h;
      vy[i] += (ay - vy[i] * drag) * h;
      x[i] += vx[i] * h;
      y[i] += vy[i] * h;
    }
    api.absorbed = landed / n;
    if (landed === n) {
      let out = true;
      for (let i = 0; i < n; i++) if (fade[i] < 1) { out = false; break; }
      api.done = out;
    }
  }

  // 大帧拆小步:后台回来的一帧可能有几百毫秒,一步积分会把弹簧炸飞
  api.step = function (dtMs) {
    let left = Math.max(0, Math.min(dtMs, 120));
    while (left > 0 && !api.done) {
      const d = Math.min(left, 12);
      stepOnce(d);
      left -= d;
    }
    return api;
  };

  api.draw = function (ctx) {
    const t = api.time;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    for (let c = 0; c < palette.length; c++) {
      ctx.fillStyle = palette[c];
      ctx.strokeStyle = palette[c];
      for (let i = 0; i < n; i++) {
        if (color[i] !== c || state[i] === 0) continue;
        let a = base[i] * (0.62 + 0.38 * Math.sin(t * 0.012 + phase[i]));
        if (state[i] === 1) a *= clamp01((t - born[i]) / 60);
        if (state[i] === 3) a *= 1 - fade[i];
        if (a <= 0.01) continue;
        const sz = size[i];
        const sp2 = vx[i] * vx[i] + vy[i] * vy[i];
        ctx.globalAlpha = a > 1 ? 1 : a;
        if (sp2 > 40000) {
          // 流速快时拉成细丝,方向跟速度走
          const k = 0.0045;
          ctx.lineWidth = sz * 0.7;
          ctx.beginPath();
          ctx.moveTo(x[i], y[i]);
          ctx.lineTo(x[i] - vx[i] * k, y[i] - vy[i] * k);
          ctx.stroke();
        } else if (sz > 1.8) {
          // 亮片:一个小十字,比方点更像反光
          ctx.fillRect(x[i] - sz, y[i] - 0.4, sz * 2, 0.8);
          ctx.fillRect(x[i] - 0.4, y[i] - sz, 0.8, sz * 2);
        } else {
          ctx.fillRect(x[i] - sz / 2, y[i] - sz / 2, sz, sz);
        }
      }
    }
    ctx.restore();
  };

  // 单测 / 调试用:读某一粒的位置与状态
  api.peek = function (i) { return { x: x[i], y: y[i], state: state[i], born: born[i], go: go[i] }; };

  return api;
}

module.exports = { createDust, buildSpine, PALETTE, DEFAULTS };
