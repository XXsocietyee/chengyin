/* 选字：下半截是字块，手马上要去换字，所以答错时阿蓬不从底边探头，站到字块盘的上沿，在匾和字块之间那条空墙上。 */
BUDDY.set('spell', {
  ok: ['一笔都没差。', '接上了！', '这几个字我会念。'],
  ok2: ['这下顺眼了。', '早该是它。'],
  bad: ['好像差了一笔。', '看着有点别扭。', '我认字也不多。'],
  spot(x) { const t = x.root.querySelector('.sp-t'), b = [...t.children].map(e => JN.u.rect(e)), r = Math.max(...b.map(q => q.x + q.w)); return {right: Math.round(390 - r - 8), bottom: Math.round(844 - b[0].y - 1)}; }
});
