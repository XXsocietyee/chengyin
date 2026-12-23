const { createScene } = require('../die/engine/scene');
const { makeDie, restDie } = require('../die/engine/die');
const { petArt } = require('./assets-manifest');

const wait = (ms) => new Promise((r) => { setTimeout(r, ms); });
function within(p, ms, text) {
  let id;
  const late = new Promise((r, reject) => { id = setTimeout(() => reject(new Error(text || `${ms / 1000} 秒没跑完`)), ms); });
  return Promise.race([p, late]).finally(() => clearTimeout(id));
}
// 取画布。有的地方一直不回话，5 秒就当拿不到
function nodes(owner, ids) {
  return within(new Promise((resolve, reject) => {
    const q = owner.createSelectorQuery();
    ids.forEach((id) => q.select(`#${id}`).fields({ node: true, size: true }));
    q.exec((r) => (r.every((x) => x && x.node) ? resolve(r) : reject(new Error('画布没建出来'))));
  }), 5000, '5 秒拿不到画布');
}
const clockOf = (c) => ({ now: () => Date.now(), raf: (f) => c.requestAnimationFrame(f), caf: (i) => c.cancelAnimationFrame(i) });
const small2d = (width, height) => wx.createOffscreenCanvas({ type: '2d', width, height });

// 真的那颗骰子，站在整块画布里
function openDie(canvas, W, H, { dpr = 2, look = 'stardust', luck = 3, rival = true, onLost } = {}) {
  const scene = createScene({ canvas, W, H, dpr, look, pal: 'default', reduced: false, clock: clockOf(canvas), canvas2d: small2d, onLost });
  const cost = [];
  let t0 = 0;
  scene.add({ z: -1e6, step() { if (!t0) t0 = Date.now(); } });
  const die = makeDie(scene, { luck });
  const v = scene.view;
  const d = v.dist(v.Y(0.4)) - 5;
  if (rival) restDie(scene, { n: 11, d, x: (v.W * d) / v.f * 0.25, scale: 1.34 });
  scene.add({ z: 1e6, step() {}, draw() { cost.push(Date.now() - t0); t0 = 0; } });
  scene.start();
  return { scene, die, cost };
}

async function rollMany(die, times) {
  for (let i = 0; i < times; i += 1) {
    die.throw([(i % 5 - 2) * 0.3, -1.4]);
    await wait(250);
    await within(die.land((i * 7) % 20 + 1), 9000);
    await wait(200);
    die.reset();
  }
}

// 用画布自己的下一帧数间隔
function meter(canvas) {
  const list = [];
  let last = 0;
  let id = 0;
  let on = true;
  const loop = () => {
    if (!on) return;
    const n = Date.now();
    if (last) list.push(n - last);
    last = n;
    id = canvas.requestAnimationFrame(loop);
  };
  id = canvas.requestAnimationFrame(loop);
  return { list, cut: () => list.splice(0), stop() { on = false; canvas.cancelAnimationFrame(id); return list; } };
}

function loadImage(canvas, url) {
  return within(new Promise((resolve, reject) => {
    const img = canvas.createImage();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('图没下来'));
    img.src = url;
  }), 20000);
}

// 二维画布上走一只宠物，后面飘些方块，差不多就是原型那一屏的量
function openPet(canvas, W, H, dpr, img, art) {
  canvas.width = Math.floor(W * dpr);
  canvas.height = Math.floor(H * dpr);
  const c = canvas.getContext('2d');
  c.scale(dpr, dpr);
  let on = true;
  let t = 0;
  const w = 260;
  const h = (w * art.h) / art.w;
  const loop = () => {
    if (!on) return;
    t += 1;
    c.clearRect(0, 0, W, H);
    for (let i = 0; i < 40; i += 1) {
      c.fillStyle = `rgba(207,224,255,${0.1 + (i % 5) * 0.08})`;
      c.fillRect((i * 97) % W, (i * 61 + t * (1 + (i % 3))) % H, 3, 14);
    }
    const f = Math.floor(t / 3) % art.frames;
    c.drawImage(img, (f % art.cols) * art.w, Math.floor(f / art.cols) * art.h, art.w, art.h, (W - w) / 2, H * 0.26, w, h);
    canvas.requestAnimationFrame(loop);
  };
  loop();
  return { stop() { on = false; }, ctx: c };
}

module.exports = { wait, within, nodes, openDie, rollMany, meter, loadImage, openPet, petArt };
