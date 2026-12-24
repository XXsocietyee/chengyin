/* 手机框外面的「跳到结局」：故事页走到头太久，看稿的人从这里直接站到结局那一屏。手机里面不加东西。
   这一局掷过的开局骰子留着；没掷过、没走过的，用样例里定死的一份 */
{ const jump = () => { const g = S && !S.g.xmas ? S.g : GAMES.find(x => +x.id === 9900001), keep = S && S.run && S.run.start && S.run.start.v ? S.run.start : null, c = RUNS[g.id] || RUNS['*'];
    FIN.kill(); if (JN.leave && JN.X()) JN.leave(); if (DICE.cur) DICE.cur.kill(); document.querySelectorAll('#ph .jn,#ph .rwd,#ph .popw,#ph>.gate,#ph>.dz-back,#ph .sky-t').forEach(e => e.remove()); ph().classList.remove('jn-on', 'jn-hd', 'light-sb');
    startGame(g, true); STEPS.clear(g.id); S.opened = true; S.t0 = Date.now() - 52 * 6e4; S.stops.forEach(s => { s.done = true; s.result = '已完成'; s.at = FIN.hour(s.i); S.trace++; }); S.si = S.stops.length; S.ci = S.route.length - 1;
    Object.assign(ST(), {hp: 4, sta: 4, luck: 3}); ST().items = ['cake', 'charm', 'ticket'].map(id => ({id})); S.clues = [{t: c.clue || '线索'}]; S._legs = {1: {got: 1, done: 1}, 2: {got: 1, done: 1}};
    S.run = {start: keep || {n: 12, ok: true, v: {hp: 3, sta: 6, luck: 3}}, mid: {n: 20, total: 20, ok: true}, end: {n: 17, total: 17, ok: true}, side: 1}; S.ending = RUN.tail(g.chapters.find(x => x.end), true); S.inEnding = true; openChapter(); };
  /* 宽屏放在左边那一栏最上面，窄屏放在底下那条 */
  const mk = c => { const b = document.createElement('button'); b.textContent = '跳到结局'; b.className = 'to-end' + c; b.onclick = jump; return b; }, bar = document.querySelector('.twb'), side = document.querySelector('.twp'); if (bar) bar.insertBefore(mk(''), bar.lastChild); if (side) { side.prepend(mk(' sv'));
    /* 四套外观紧跟在下面，不用翻到底 */ const t = [...side.querySelectorAll('h2')].find(e => e.textContent === '主题'); if (t) { const q = [t, t.nextElementSibling, t.nextElementSibling.nextElementSibling]; side.children[1].after(...q); } } }
