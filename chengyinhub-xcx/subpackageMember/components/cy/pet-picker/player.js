// 中间那个会动的宠物。画布、时钟、取图都从外面给，node 里能直接跑。
const { CLIP, COLS, CELL, STILL, sheet } = require('./pets.js');

// 过了 ms 毫秒放第几帧；一次性的动作放完返回 -1
function frameAt(clip, ms, once) {
  const c = CLIP[clip];
  const f = Math.floor((ms / 1000) * c.fps);
  if (once) return f < c.n ? f : -1;
  const span = 2 * c.n - 2;
  const g = (f + STILL) % span;
  return g < c.n ? g : span - g;
}

/* o: { ctx, w, h, raf(fn), caf(id), now(), load(url) → Promise<img>, base, onLive(on) } */
function createPlayer(o) {
  let pet = '';
  let turn = 0;
  let idle = null;   // 待机的图，一直留着
  let act = null;    // { clip, img, t0 }，放完就丢。手里最多两张大图
  let t0 = 0;
  let timer = 0;
  let drawn = '';

  function draw() {
    const now = o.now();
    let clip = 'idle';
    let img = idle;
    let f;
    if (act) {
      f = frameAt(act.clip, now - act.t0, true);
      if (f < 0) { act = null; t0 = now; } else { clip = act.clip; img = act.img; }
    }
    if (!act) f = frameAt('idle', now - t0, false);
    const key = clip + f;
    if (key === drawn) return;
    drawn = key;
    o.ctx.clearRect(0, 0, o.w, o.h);
    o.ctx.drawImage(img, (f % COLS) * CELL.w, Math.floor(f / COLS) * CELL.h, CELL.w, CELL.h, 0, 0, o.w, o.h);
  }
  function loop() { draw(); timer = o.raf(loop); }

  function stop() {
    turn += 1;
    if (timer) o.caf(timer);
    timer = 0; pet = ''; idle = null; act = null; drawn = '';
    o.onLive(false);
  }
  function perform(clip) {
    if (!idle) return Promise.resolve(false);
    const mine = turn;
    return o.load(sheet(pet, clip, o.base)).then((img) => {
      if (mine !== turn) return false;
      act = { clip, img, t0: o.now() };
      return true;
    }, () => false);
  }
  // 换成谁。hello：换到中间时高兴一下
  function show(id, hello) {
    stop();
    pet = id;
    const mine = turn;
    return o.load(sheet(id, 'idle', o.base)).then((img) => {
      if (mine !== turn) return false;
      idle = img; t0 = o.now();
      loop();
      o.onLive(true);
      return hello ? perform('cheer') : true;
    }, () => false);
  }
  return { show, stop, poke: () => perform('poke'), held: () => (idle ? 1 : 0) + (act ? 1 : 0) };
}

module.exports = { createPlayer, frameAt };
