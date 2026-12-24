'use strict';
// 要横着划、描、擦、拖的，起手离屏边都在 60 以上：七种题四套，加上字少放大以后的两种
const test = require('node:test'), A = require('node:assert/strict'), { K, SAY, W } = require('./starts.js'), LOOKS = ['stardust', 'paper', 'survival', 'cyber'];
const ok = (s, say) => { A.ok(s.left >= 60, `${say} 左 ${s.left}`); if (s.right != null) A.ok(s.right >= 60, `${say} 右 ${s.right}`); if (s.tray != null) A.ok(s.tray >= 60 && s.trayRight >= 60, `${say} 字块 ${s.tray}`); };
for (const look of LOOKS) test(`${look}：起手离屏边 60 以上`, () => { for (const w of W) { Object.keys(SAY).forEach((k) => ok(K[k](look, w, true), `${k} ${w}`)); ok(K.spell(look, w, true, '渡口', [0, 1], ['渡', '口', '山', '头']), `一词两空 ${w}`); ok(K.multi(look, w, true, ['车票', '手套']), `两个短选项 ${w}`); } });
