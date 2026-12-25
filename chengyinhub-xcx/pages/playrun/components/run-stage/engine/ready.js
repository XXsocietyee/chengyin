'use strict';
// 骰子提前备好：还没点开就把慢的几样分成小块做掉，点开时较量直接用。一帧只做一块，玩家在滚就让路。
// 分包不用取：总控自己就在这个分包里。
//   createReady({ parts, tick, look, room, pen, gl, art }) → { want({look, pal, pet}), pause(), drop(), get left() }
//     parts  较量的零件盒 run-duel/parts.js；从它建出来的场景，数字图先到这里找
//     tick   (fn, 毫秒) → 取消；look() → Promise<{ gap, moving }>，gap 是骰子离屏幕还有几屏，在屏里是 0
//     room   现在还能不能多开一块画布；pen(w, h) 二维小画布；gl() 1×1 的 WebGL 画布；art({look, pal, pet}) 第一眼要的宠物图
// want 可以反复叫，要的没变就接着做；pause 是点开了，停手，备好的留着；drop 是离开那一段，全放掉。
const { single } = require('../../run-die/engine/glyph.js');
const { skin } = require('../../run-die/engine/skin.js');
const DIE = require('../../run-die/engine/shader.js');
const WIN = require('../../run-win/engine/shaders.js');
const { lightOf } = require('../../run-win/engine/skin.js');
const { freeCanvas, loseContext } = require('../../../core/canvas.js');

const NEAR = 1; // 离骰子一屏开始备
const FAR = 2; // 滑开两屏放掉
const WAIT = 60; // 编完等这么多帧再还画布
const GLYPH = /^g\d\|/; // run-die/engine/glyph.js 给数字图起的名字
const kept = new Map(); // 画好的数字图。故事页和后备页共用这一份
const hooked = new WeakSet();
// 有的手机还不掉 WebGL 画布，进一次页就多留一块：那就全程只用这一块，编过的那一套不再编
// 只给真机对照：diceOff 写 oldgl，照旧每页新建一块
// 只给真机对照：diceOff 写 wpic 不解宠物大图、wpen 不开小画布不画数字、wdie 不算骰子形状、wgl 不编着色器
const cut = (n) => { const g = (typeof getApp === 'function' && (getApp() || {}).globalData) || {}; if (String(g.diceOff || '').split(',').indexOf(n) < 0) return false; const h = g.offHit = g.offHit || {}; h[n] = (h[n] || 0) + 1; return true; };
const oldgl = () => { const g = (typeof getApp === 'function' && (getApp() || {}).globalData) || {}; if (String(g.diceOff || '').split(',').indexOf('oldgl') < 0) return false; const h = g.offHit = g.offHit || {}; h.oldgl = (h.oldgl || 0) + 1; return true; };
let spare = null; // { canvas, ctx, deriv, made }

const keep = (key, make) => {
  if (!kept.has(key)) kept.set(key, make());
  return kept.get(key);
};

// 场景里要数字图时先看备好的；没备到的当场画，画完也留下
function hook(parts) {
  if (hooked.has(parts)) return;
  hooked.add(parts);
  const make = parts.createScene;
  parts.createScene = (o) => {
    const S = make(o);
    const { share } = S;
    S.share = (key, fn) => share(key, GLYPH.test(key) ? () => keep(key, fn) : fn);
    return S;
  };
}

// 掷骰要用到的着色器，和 run-die、run-win 编的是同样的字
function sources(look, pal, deriv) {
  const { k } = lightOf(look, pal);
  const fs = (s) => WIN.of(s, k);
  const list = [
    [DIE.VS, DIE.fs(deriv)], [DIE.GV, DIE.GF],
    [WIN.FULL_VS, fs(WIN.SKY_FS)], [WIN.GROUND_VS, fs(WIN.GROUND_FS)], [WIN.STEP_VS, fs(WIN.STEP_FS)],
    [WIN.FULL_VS, fs(WIN.AIR_FS)],
  ];
  return list;
}

function createReady({ parts, tick, look, room, pen, gl, art, take }) {
  hook(parts);
  let spec = '';
  let jobs = [];
  let turn = 0; // 换一轮就加一，晚到的回话作废
  let cancel = null;
  let going = false;
  let pic = null;
  let brush = null;
  let glass = null; // 编着色器的那块，编完就还

  const stop = () => {
    turn += 1;
    going = false;
    if (cancel) cancel();
    cancel = null;
  };
  const wipe = () => {
    if (!glass) return;
    const { canvas, ctx } = glass;
    const held = glass === spare;
    glass = null;
    if (held) return;
    loseContext(ctx);
    freeCanvas(canvas);
  };
  const empty = () => {
    kept.clear();
    if (pic) pic.src = '';
    pic = null;
    freeCanvas(brush && brush.canvas);
    brush = null;
    wipe();
  };

  // 真机上二维小画布可能建不出来，那就和 run-die 一样自己填
  const open2d = () => {
    if (brush) return brush;
    const canvas = pen(128, 160);
    brush = { canvas, ctx: canvas && canvas.getContext('2d', { willReadFrequently: true }) };
    return brush;
  };
  const digit = (n, kind) => () => {
    const { ctx } = open2d();
    single({ pen: ctx, share: keep, texture: () => null }, String(n), kind);
  };
  const compile = (i, s) => () => {
    if (!room()) return;
    if (!glass && spare && !oldgl() && !(spare.ctx.isContextLost && spare.ctx.isContextLost())) glass = spare;
    if (!glass) {
      const canvas = gl();
      const ctx = canvas && canvas.getContext('webgl');
      if (!ctx) return;
      glass = { canvas, ctx, deriv: !!ctx.getExtension('OES_standard_derivatives'), made: new Set() };
      spare = ctx.getExtension('WEBGL_lose_context') || oldgl() ? null : glass;
    }
    const c = glass.ctx;
    const id = `${s.look}|${s.pal}|${i}`;
    if (glass.made.has(id)) return;
    glass.made.add(id);
    const [vs, fs] = sources(s.look, s.pal, glass.deriv)[i];
    const p = c.createProgram();
    [[c.VERTEX_SHADER, vs], [c.FRAGMENT_SHADER, fs]].forEach(([type, src]) => {
      const x = c.createShader(type);
      c.shaderSource(x, src);
      c.compileShader(x);
      c.attachShader(p, x);
    });
    c.linkProgram(p); // 不问编好没有，一问就要等
  };

  // 着色器在后台编，这时去还画布会一直等到编完，所以先空等一阵
  const rest = (n) => () => { if (glass && n) jobs.unshift(rest(n - 1)); };

  const plan = (s) => {
    const { kind } = skin(s.look, s.pal);
    const list = [() => {
      if (cut('wpic')) return;
      const src = art(s), { canvas } = open2d();
      if (take) { if (src) take(src, () => {}); return; }   // 共用的那份：解一次，走了也留着
      if (!canvas || !canvas.createImage) return;
      pic = canvas.createImage();
      pic.src = src;
    }];
    if (!cut('wpen')) list.push(open2d);
    if (!cut('wdie')) list.push(() => { const S = parts.createScene({ canvas: null, W: 390, H: 844, dpr: 1, look: s.look, pal: s.pal, reduced: true }); parts.makeDie(S, { hidden: true }); S.free(); }); // 骰子的形状，算一次整个小程序都能用
    if (!cut('wpen')) for (let n = 20; n > 0; n -= 1) list.push(digit(n, kind));
    list.push(() => { freeCanvas(brush && brush.canvas); });
    if (!cut('wgl')) for (let i = 0; i < sources(s.look, s.pal, true).length; i += 1) list.push(compile(i, s));
    list.push(rest(WAIT), wipe);
    return list;
  };

  function next(ms) {
    const mine = turn;
    cancel = tick(() => {
      cancel = null;
      Promise.resolve(look()).then(({ gap, moving }) => {
        if (mine !== turn) return;
        if (gap > FAR) {
          empty();
          jobs = plan(JSON.parse(spec));
          next(600);
        } else if (gap > NEAR) next(300);
        else if (moving) next(120);
        else if (!jobs.length) next(1500); // 备好了，只看还在不在附近
        else {
          cancel = tick(() => {
            cancel = null;
            try { jobs.shift()(); } catch (e) { /* 备不成就算了，点开时照样当场做 */ }
            next(0);
          }, 0);
        }
      });
    }, ms);
  }

  const ready = {
    want(s) {
      const key = JSON.stringify(s);
      if (key !== spec) {
        ready.drop();
        spec = key;
        jobs = plan(s);
      }
      if (going) return;
      going = true;
      next(0);
    },
    pause() {
      stop();
      if (glass) cancel = tick(wipe, 1000); // 点开的这一下不能等显卡
    },
    drop() {
      stop();
      empty();
      spec = '';
      jobs = [];
    },
    get left() { return jobs.length; },
  };
  return ready;
}

module.exports = { createReady, sources, kept };
