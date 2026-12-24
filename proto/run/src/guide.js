/* 引导、输赢的大字、宠物在掷骰这一场说的话。句子和小程序 core/pet-words.js 是同一张表，不改字。数在 docs/delivery/dice-run/guide-numbers.md */
const PETSAY = (() => {
  const T = {
    startPrize: {peng: '掷到 {n} 就算你赢，赢了有大奖励！', douya: '掷到 {n} 就算你赢，大奖励我三只眼睛都盯着！', gudu: '掷到 {n} 就算你赢，大奖励我给你照着！', mashu: '掷到 {n} 就算你赢，赢了有大奖励，我不偷吃！', mian: '掷到 {n} 就算你赢，大奖励我捂得热乎乎的！'},
    startPlain: '掷到 {n} 就算你赢！',
    midAgain: {peng: '再赢我一次，多给你一段路！', douya: '再赢我一次，我指一段新路给你！', gudu: '再赢我一次，我亮着灯多带你走一段！', mashu: '再赢我一次，多分你一段路！', mian: '再赢我一次，多陪你走一段路！'},
    midFirst: {peng: '这次赢了我，多给你一段路！', douya: '这次赢了我，我指一段新路给你！', gudu: '这次赢了我，我亮着灯多带你走一段！', mashu: '这次赢了我，多分你一段路！', mian: '这次赢了我，多陪你走一段路！'},
    startLost: {peng: '没关系，点数照样给你。', douya: '没关系，点数照样给你，我数过了。', gudu: '没关系，点数照样给你，拿好。', mashu: '没关系，点数照样给你，我没偷吃。', mian: '没关系，点数照样给你，抱一个！'},
    midLost: {peng: '这段路先归我了。', douya: '这段路先归我了，我替你看着。', gudu: '这段路先归我了，我去照一照。', mashu: '这段路先归我了，我揣好了。', mian: '这段路先归我了，我去滚一圈。'},
    deal: {peng: '挑你的开局点数吧！', douya: '挑你的开局点数吧，我帮你看着！', gudu: '挑你的开局点数吧，我给你打灯！', mashu: '挑你的开局点数吧，随你分！', mian: '挑你的开局点数吧，慢慢挑！'}
  }, PETS = ['peng', 'douya', 'gudu', 'mashu', 'mian']; let pet = 'peng';
  const t = (k, n) => { const v = T[k]; return (typeof v === 'string' ? v : v[pet]).replace('{n}', n); }, D = RUNS['*'];
  /* 作者写过的用作者的；空着，或者和默认那句一字不差，才换成表里的 */
  const own = (s, d) => s && s !== d ? s : '';
  return {T, PETS, t, get pet() { return pet; }, set pet(p) { pet = PETS.includes(p) ? p : 'peng'; },
    start: c => own(c.say, D.say).replace(/\d+/, c.need) || t(c.clue ? 'startPrize' : 'startPlain', c.need), mid: (c, won) => own(c.ask, D.ask) || (c.side || c.q ? t(won ? 'midAgain' : 'midFirst') : '')};
})();

/* 什么算「摇」：来回两次以上（四个半程）、每个半程够用力、停手了才算。只吃数，不碰页面，真机和电脑上的「摇一下」走同一份。
   push(毫秒, [x,y,z] 去掉重力的加速度) → 'start' 开始摇 | 'stop' 没摇够就停了 | {pw 0~1, x 往哪边偏} 掷 | 空 */
const SHAKER = {ON: 6, HARD: 10, HALF: 4, QUIET: 240,
  make() { let live = 0, n = 0, d = null, hit = 0, last = 0, sum = 0, x = 0; const zero = () => { live = n = hit = sum = x = 0; d = null; };
    return {get n() { return n; }, get live() { return !!live; }, reset: zero, push(t, v) {
      const m = Math.hypot(...v); if (m > SHAKER.ON) { let r = ''; last = t; if (!live) { live = 1; r = 'start'; } const back = d && v[0] * d[0] + v[1] * d[1] + v[2] * d[2] < 0; if (!d || back) { d = v; hit = 0; } if (!hit && m > SHAKER.HARD) { hit = 1; n++; } if (hit) { sum = Math.max(sum, m); x = v[0] / m; } return r; }
      if (!live || t - last < SHAKER.QUIET) return ''; const ok = n >= SHAKER.HALF, q = {pw: clamp((sum - SHAKER.HARD) / 20, 0, 1), x}; zero(); return ok ? q : 'stop'; }}; }};

const GUIDE = (() => {
  const READ = 2500, AGAIN = 4000, WORD = 1200;   // 大字读多久才换；没动静隔多久再示范；输赢至少停多久
  const PHONE = '<svg viewBox="0 0 44 44" aria-hidden="true"><g><rect x="13" y="5" width="18" height="34" rx="4.500"/><path d="M19.500 34h5"/></g><path class="a" d="M6.500 15.500c-2.200 4-2.200 9 0 13M37.500 15.500c2.200 4 2.200 9 0 13"/></svg>';
  /* 一行大字，站在开场那两行的正中间。shake 时前面有手机 */
  const UP = '<svg viewBox="0 0 44 44" aria-hidden="true"><path class="u" d="M22 37V8M10 20L22 8l12 12"/></svg>';
  const line = (pm, shake, mid) => { const e = h('p', {class: 'dz__lead dz__how' + (mid ? ' mid' : ''), role: 'status', 'data-noink': ''}); if (shake || mid) e.innerHTML = shake ? PHONE : UP; if (mid) { e.style.top = mid[0] + 'px'; e.style.fontSize = mid[1] + 'px'; } e.append(h('b', {text: shake ? '摇一摇手机' : '往上划，掷出去'})); pm.append(e); return e; };
  const wave = e => { const s = e.querySelector('svg'); if (!s || DICE.still()) return; e.classList.remove('go'); void e.offsetWidth; e.classList.add('go'); };
  /* 输赢。off() 等它站够了再收 */
  function word(pm, ok, a, b, top, luck) { const t0 = performance.now(), e = h('div', {class: 'dz__word ' + (ok ? 'ok' : 'no'), role: 'status'}, h('b', {text: ok ? '你赢了！' : '你输了'}), top ? h('span', {text: '掷出 20'}) : ok && luck ? h('span', {text: '掷出 ' + a + '，幸运救场'}) : ok && a < b ? null : h('span', {text: a + ' 比 ' + b})); pm.append(e); LETTER.put(e.firstChild, ph().dataset.look, ok, pm.dataset.tone === 'light'); let gone = null;
    return {e, off: () => gone || (gone = (async () => { const w = WORD - (performance.now() - t0); if (w > 0) await sleep(w); if (GUIDE.hold) await new Promise(r => pm.addEventListener('pointerdown', r, {once: true})); e.classList.add('bye'); await sleep(DICE.still() ? 0 : 200); e.remove(); })())}; }
  return {READ, AGAIN, WORD, line, wave, word, hold: 0};
})();
