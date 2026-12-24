'use strict';
/* 护照的四声：turn 掀页，land 落桌，stamp 盖章，shut 合上。文件在 sound/，都是 Kenney 的 CC0，出处见 BOOK.md。
   createSound(api, on)：api 是 wx，on 是那个「音频」开关。关着就一个都不建。建不起来、放不出来就算了，不抛、不等。
   play(名字, 多响)；hush() 切后台；off() 走人。掀页会接连来，轮着用两份 */
const DIR = '/subpackagePass/run-passport/sound/', LOUD = { turn: .5, land: .7, stamp: 1, shut: .8 }, COPIES = { turn: 2 };
function createSound(api, on) {
  const held = {}, turn = {}; let dead = !on || !api || typeof api.createInnerAudioContext !== 'function';
  const each = (f) => Object.values(held).forEach((a) => a.forEach((c) => { try { f(c); } catch (e) { /* 坏了就算了 */ } }));
  if (!dead) Object.keys(LOUD).forEach((name) => { held[name] = []; for (let i = 0; i < (COPIES[name] || 1); i += 1) { try { const c = api.createInnerAudioContext(); if (c.onError) c.onError(() => {}); c.autoplay = false; c.src = `${DIR}${name}.mp3`; held[name].push(c); } catch (e) { /* 没有这一声 */ } } });
  return {
    play(name, k = 1) {
      const a = held[name]; if (dead || !a || !a.length) return; turn[name] = ((turn[name] || 0) + 1) % a.length;
      try { const c = a[turn[name]]; c.stop(); c.volume = LOUD[name] * k; c.play(); } catch (e) { /* 放不出来 */ }
    },
    hush() { each((c) => c.stop()); },
    off() { if (dead) return; dead = true; each((c) => c.destroy()); },
  };
}
module.exports = { createSound };
