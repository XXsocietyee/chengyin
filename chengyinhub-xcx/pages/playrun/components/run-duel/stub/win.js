/* 输赢替身：只亮灯、只让宠物难过或高兴，时长按上限 2600 占着。形状照接口文件第 5 节 */
'use strict';
function playWin(o) {
  let raf = null, end, off = false; const ms = o.scene.reduced ? 100 : 2600, t0 = o.clock.now(), promise = new Promise(r => { end = r; });
  o.die.heat(null); o.die.glow(o.crit ? 'crit' : o.lucky ? 'luck' : o.ok); o.rival.glow(o.ok ? 'off' : null); o.pet.act(o.ok ? 'sad' : 'cheer', ms); if (!o.ok) o.pet.hop(2);
  const fin = () => { if (off) return; off = true; if (raf !== null) o.clock.caf(raf); raf = null; end(); };
  const loop = () => { raf = null; if (off) return; if (o.clock.now() - t0 >= ms) return fin(); raf = o.clock.raf(loop); }; loop();
  return { promise, skip: fin, free() { fin(); o.rival.glow(null); } };
}
module.exports = { playWin };
