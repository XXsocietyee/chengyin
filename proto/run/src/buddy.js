/* 阿蓬看着你做题。做题时它不在场；有了结果才来，对和错是两种来法：
   一次答对：从右边跑进来，站上「继续」，接住那颗星，跳两下。试过才对：走进来，站着点点头。
   答错：从底下探出半个身子，垂着头，过一会儿自己缩回去；同一道题再错，它留下来，点它就给提示；只剩一颗心，换一句话。
   收起来的阿蓬不会自己出来。
   每种题在 kinds/<id>/pet.js 里微调，不写就用这里的：
   BUDDY.set('match', {ok:[句], ok2:[句], bad:[句], wait:{ok:秒, bad:秒}, spot(x){return {right, bottom}}, onok(p, x, first), onbad(p, x, 第几次错)}) */
const BUDDY = (() => {
  const OK2 = ['这下对了。', '对，就是这个。'], ONE = '只剩一颗心了，慢慢来。'; let bt = 0, out = 0, n = 0, m = 0, m2 = 0, last = null;
  const X = () => JN.X && JN.X(), P = () => { const p = PET.p; return p && p.el.isConnected && !p.el.classList.contains('is-tuck') ? p : null; }, cl = document.getElementById('ph').classList;
  const K = {}, set = (id, o) => { K[id] = {...K[id], ...o}; }, cfg = x => K[x.kind.id] || K[x.kind.of] || {}, pick = (k, i) => { const a = cfg(X())[k] || (k === 'ok2' ? OK2 : PET.SAY[k]); return a[i % a.length]; };
  const gone = () => { clearTimeout(bt); clearTimeout(out); cl.remove('by-ok', 'by-bad', 'by-in', 'by-low', 'by-mute'); const p = PET.p; if (p && p.el.isConnected) { p.el.classList.remove('is-low'); p.el.querySelector('.pt__bub').classList.remove('on'); p.act = null; } };
  const enter = (p, k) => { clearTimeout(bt); clearTimeout(out); cl.remove('by-ok', 'by-bad', 'by-in'); p.el.style.transition = 'none'; cl.add(k); void p.el.offsetWidth; p.el.style.transition = ''; void p.el.offsetWidth; cl.add('by-in'); };
  const hop = (p, up) => DICE.still() || p.el.querySelector('canvas').animate([{transform: 'none'}, {transform: 'scale(1.08,.9)', offset: .16}, {transform: `translateY(${-up}px) scale(.95,1.06)`, offset: .48}, {transform: 'scale(1.07,.92)', offset: .82}, {transform: 'none'}], {duration: 520, easing: 'ease-out'});
  function bad(v) {
    const p = P(), x = X(); if (!p || !x || v < 1) return; /* 一颗都不剩：摇球那一场里见 */ if (last !== x) { last = x; x._miss = 0; } x._miss++; const hint = x._miss > 1 && x.data.h && x.data.h.length && (x.st.hintLv || 0) < x.data.h.length;
    clearTimeout(bt); /* 连着错两下：只来一次，按后一下来，不然后一下的提示会被前一下挤掉 */
    bt = setTimeout(() => { if (X() !== x || x.ph !== 'play') return; const c = cfg(x), sp = c.spot && c.spot(x) || {}; ['right', 'bottom'].forEach(k => p.el.style.setProperty('--b' + k[0], sp[k] == null ? '' : sp[k] + 'px')); p.el.style.removeProperty('--by'); enter(p, 'by-bad'); p.a.set('sad', hint ? 7000 : 2800); const hold = hint ? 7000 : 2700; hint ? p.say(PET.SAY.hint, hold - 300, () => { x.root.querySelector('.jn-h').click(); p.a.set('sniff', 1500); clearTimeout(out); out = setTimeout(() => cl.remove('by-in'), 1300); }) : p.say(v === 1 ? ONE : pick('bad', n++), hold - 500); out = setTimeout(() => cl.remove('by-in'), hold); c.onbad && c.onbad(p, x, x._miss); }, DICE.still() ? 0 : (cfg(x).wait && cfg(x).wait.bad != null ? cfg(x).wait.bad : .52) * 1000);
  }
  /* 正文（没有就是那张成品）到哪一行为止。按排版算，不量还在动的样子 */
  const floor = x => { const l = x.txt.lastElementChild; if (l) return Math.min(732, x.txt.offsetTop + l.offsetTop + l.offsetHeight); const v = x.out && (x.out.style.transform.match(/-?[\d.]+(?:e-?\d+)?/g) || []).map(Number); return v && v.length > 2 ? x.o.at.y + v[1] + x.o.at.h * v[2] : 560; };
  /* 站在「继续」右边时气泡放哪，和 App 同一份数（390×844）：右边离屏幕 35，最宽 327，下沿离屏幕底 120，放不下往下挪、最低 104，离正文至少 4，最多两行；还放不下这句就不说 */
  const SAY = {pad: 13, fs: 15, lh: 21, py: 6, max: 327, at: 120, low: 104, gap: 4};
  const place = (t, y) => { const a = WRAP.lines(t, (SAY.max - SAY.pad * 2) / SAY.fs), b = Math.min(SAY.at, 844 - y - SAY.gap - a.length * SAY.lh - SAY.py * 2); return a.length > 2 || b < SAY.low ? null : {t: a.join('\n'), b: Math.floor(b)}; };
  function good(first) {
    const p = P(), x = X(); if (!p || !x) return; clearTimeout(bt); clearTimeout(out); p.el.querySelector('.pt__bub').classList.remove('on');
    /* 连线、选图一直站在「继续」右边；别的题站在它上面，回复长、上面没地方，也站到右边 */
    const y = floor(x), by0 = clamp((740 - y) / 150, .5, .92), low = by0 <= .7 || /^(match|image)$/.test(x.kind.id), t = first ? pick('ok', m++) : pick('ok2', m2++), at = low && place(t, y), b = at ? at.b : SAY.at, foot = 814 + (SAY.at - b) / 2, by = low ? Math.min(.5, (foot + b - 850) / 162) : by0; /* 欢呼时手举到最高，也够不着气泡 */
    cl.toggle('by-low', low); cl.toggle('by-mute', low && !at); [['--by', by.toFixed(3)], ['--lb', (844 - foot - by * 8.2).toFixed(1) + 'px'], ['--bt', b + 'px']].forEach(q => p.el.style.setProperty(...q)); enter(p, 'by-ok'); p.el.classList.toggle('is-low', low); const still = DICE.still(), say = ms => (!low || at) && p.say(low ? at.t : t, ms);
    p.a.set('walk', 700); bt = setTimeout(() => { if (X() !== x) return; if (first) { p.a.set('cheer', 2600); say(2600); hop(p, low ? 8 : 34); bt = setTimeout(() => X() === x && hop(p, low ? 5 : 20), 620); } else { p.a.set('talk', 1700); say(2200); } cfg(x).onok && cfg(x).onok(p, x, first); }, still ? 0 : (cfg(x).wait && cfg(x).wait.ok != null ? cfg(x).wait.ok : .64) * 1000);
  }
  const _sa = statAdd; statAdd = function (k, d) { const v0 = ST()[k], q = _sa.apply(this, arguments); if (k === 'hp' && q < 0 && X()) { Promise.resolve().then(() => { if (PET.p) PET.p.wrong = S.wrong; }); bad(v0 + q); } return q; };
  const _w = JN.onwin; JN.onwin = () => { _w && _w(); const x = X(); if (x && x.kind.id !== 'story') good(!x.st._missed); };
  const _s = JN.onshut; JN.onshut = () => { gone(); _s && _s(); }; const _l = JN.leave; JN.leave = function () { gone(); return _l.apply(this, arguments); };
  return {bad, good, gone, set, hop};
})();
