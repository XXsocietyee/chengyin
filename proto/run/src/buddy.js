/* 阿蓬看着你做题。做题时它不在场；有了结果才来，对和错是两种来法：
   一次答对：从右边跑进来，站上「继续」，接住那颗星，跳两下。试过才对：走进来，站着点点头。
   答错：从底下探出半个身子，垂着头，过一会儿自己缩回去；同一道题再错，它留下来，点它就给提示；HP 只剩 1，换一句话。
   收起来的阿蓬不会自己出来。
   每种题在 kinds/<id>/pet.js 里微调，不写就用这里的：
   BUDDY.set('match', {ok:[句], ok2:[句], bad:[句], wait:{ok:秒, bad:秒}, spot(x){return {right, bottom}}, onok(p, x, first), onbad(p, x, 第几次错)}) */
const BUDDY = (() => {
  const OK2 = ['这下对了。', '对，就是这个。'], ONE = () => HPX.on() ? 'HP 只剩 1 了，慢慢来。' : '只剩一颗心了，慢慢来。'; let bt = 0, out = 0, n = 0, m = 0, m2 = 0, last = null;
  const X = () => JN.X && JN.X(), P = () => { const p = PET.p; return p && p.el.isConnected && !p.el.classList.contains('is-tuck') ? p : null; }, cl = document.getElementById('ph').classList;
  const K = {}, set = (id, o) => { K[id] = {...K[id], ...o}; }, cfg = x => K[x.kind.id] || K[x.kind.of] || {}, pick = (k, i) => { const a = cfg(X())[k] || (k === 'ok2' ? OK2 : PET.SAY[k]); return a[i % a.length]; };
  const gone = () => { clearTimeout(bt); clearTimeout(out); cl.remove('by-ok', 'by-bad', 'by-in', 'by-low'); const p = PET.p; if (p && p.el.isConnected) { p.el.classList.remove('is-low'); p.el.querySelector('.pt__bub').classList.remove('on'); p.act = null; } };
  const enter = (p, k) => { clearTimeout(bt); clearTimeout(out); cl.remove('by-ok', 'by-bad', 'by-in'); p.el.style.transition = 'none'; cl.add(k); void p.el.offsetWidth; p.el.style.transition = ''; void p.el.offsetWidth;
    /* 答错：整张脸露出来，离底留 40（安全区）。脸到脚 54.7、格子底到脚 11.9，都按它自己的大小缩；和小程序 run-pet/core.js 同一条 */ if (k === 'by-bad') { const c = getComputedStyle(p.el), z = parseFloat(c.scale) || .9, b = parseFloat(c.bottom) || 0; const d = cl.contains('od-tight') ? 46 : Math.min(46, (66.6 * z + b - 40) / z), e = p.el.querySelector('.pt__bub'); p.el.style.setProperty('--dip', d.toFixed(1) + 'px'); /* 气泡离屏底至少 12 加安全区 34 */ e.style.bottom = ''; e.style.bottom = Math.max(parseFloat(getComputedStyle(e).bottom) || 0, (46 - b) / z + (/jn-spell/.test(X().root.className) ? 0 : d)) + 'px'; void p.el.offsetWidth; } else p.el.querySelector('.pt__bub').style.bottom = '';
    cl.add('by-in'); };
  const hop = (p, up) => DICE.still() || p.el.querySelector('canvas').animate([{transform: 'none'}, {transform: 'scale(1.08,.9)', offset: .16}, {transform: `translateY(${-up}px) scale(.95,1.06)`, offset: .48}, {transform: 'scale(1.07,.92)', offset: .82}, {transform: 'none'}], {duration: 520, easing: 'ease-out'});
  /* 点一下话就提前收，它也缩回去；不当成要提示 */
  const skip = p => { const b = p.el.querySelector('.pt__bub'); b.classList.add('is-skip'); b.onpointerup = () => { if (b._go || !b.classList.contains('is-skip')) return; b.classList.remove('on', 'is-skip'); clearTimeout(out); cl.remove('by-in'); }; };
  function bad(v) {
    const p = P(), x = X(); if (!p || !x || v < 1) return; /* 一颗都不剩：摇球那一场里见 */ if (last !== x) { last = x; x._miss = 0; } x._miss++; const hint = x._miss > 1 && x.data.h && x.data.h.length && (x.st.hintLv || 0) < x.data.h.length;
    clearTimeout(bt); /* 连着错两下：只来一次，按后一下来，不然后一下的提示会被前一下挤掉 */
    let more = 0; bt = setTimeout(() => { if (X() !== x || x.ph !== 'play') return; const c = cfg(x), sp = c.spot && c.spot(x) || {}; ['right', 'bottom'].forEach(k => p.el.style.setProperty('--b' + k[0], sp[k] == null ? '' : sp[k] + 'px')); p.el.style.removeProperty('--by'); enter(p, 'by-bad'); p.a.set('sad', hint ? 7000 : 2800); const line = v === 1 ? ONE() : hint ? '' : pick('bad', n++), hold = hint ? 7000 : TALKING.read(line) + 500; hint ? p.say(PET.SAY.hint, hold - 300, () => { x.root.querySelector('.jn-h').click(); p.a.set('sniff', 1500); clearTimeout(out); out = setTimeout(() => cl.remove('by-in'), 1300); }) : (more = p.say(line, hold - 500) || 0, skip(p)); out = setTimeout(() => cl.remove('by-in'), hold + more); c.onbad && c.onbad(p, x, x._miss); }, DICE.still() ? 0 : (cfg(x).wait && cfg(x).wait.bad != null ? cfg(x).wait.bad : .52) * 1000);
  }
  function good(first) {
    const p = P(), x = X(); if (!p || !x) return; clearTimeout(bt); clearTimeout(out);
    /* 站在「继续」上面；回复长，上面没地方，就站到它右边 */
    const t = x.txt, l = t.lastElementChild, y = l ? Math.min(732, JN.u.rect(l).y + JN.u.rect(l).h) : 560; const by0 = clamp((740 - y) / 150, .5, .92), room = by0 > .7, low = !room, by = low ? .5 : by0; cl.toggle('by-low', low); p.el.style.setProperty('--by', by.toFixed(2)); enter(p, 'by-ok'); p.el.classList.toggle('is-low', low); /* 回复长：站到「继续」右边，按钮让开，话放在底下那条空里 */ const still = DICE.still();
    p.a.set('walk', 700); bt = setTimeout(() => { if (X() !== x) return; if (first) { p.a.set('cheer', 2600); (room || low) && p.say(pick('ok', m++), 2600); hop(p, room ? 34 : 10); bt = setTimeout(() => X() === x && hop(p, room ? 20 : 6), 620); } else { p.a.set('talk', 1700); (room || low) && p.say(pick('ok2', m2++), 2200); } cfg(x).onok && cfg(x).onok(p, x, first); }, still ? 0 : (cfg(x).wait && cfg(x).wait.ok != null ? cfg(x).wait.ok : .64) * 1000);
  }
  const _sa = statAdd; statAdd = function (k, d) { const v0 = ST()[k], q = _sa.apply(this, arguments); if (k === 'hp' && q < 0 && X()) { Promise.resolve().then(() => { if (PET.p) PET.p.wrong = S.wrong; }); bad(v0 + q); } return q; };
  const _w = JN.onwin; JN.onwin = () => { _w && _w(); const x = X(); if (x && x.kind.id !== 'story') good(!x.st._missed); };
  const _s = JN.onshut; JN.onshut = () => { gone(); _s && _s(); }; const _l = JN.leave; JN.leave = function () { gone(); return _l.apply(this, arguments); };
  return {bad, good, gone, set, hop};
})();
