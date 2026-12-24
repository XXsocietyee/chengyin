/* 一整局：开局掷点数 → 照常走剧情 → 路上一次检定，过了开支线 → 结局前再掷一次。故事页的版式一律不动 */
const RUN = (() => {
  const JK = {spell: 'spell', sort: 'order', match: 'match', classify: 'sorting', choice: 'choice', branch: 'story'};
  const R = () => RUNS[S.g.id] || RUNS['*'], FP = () => (S.run = S.run || {});
  const lines = t => String(t || '').split('\n').map(x => x.trim()).filter(Boolean);

  /* 题：用发布者手里那几种题型的格式填，这里翻成题要的数据 */
  const data = q => { if (!q) return null; const o = lines(q.o), b = {k: q.k, q: q.q, ok: q.ok || '', no: q.no || '再想想。', h: [], n: ''};
    if (q.k === 'order') return o.length > 1 ? {...b, o, w: q.w || ''} : null;
    if (q.k === 'spell') { const a = [...String(q.ans || '')]; return a.length ? {...b, ans: a.join(''), pool: [...new Set(String(q.pool || '').split(/\s+|(?=[\u4e00-\u9fff])/).filter(Boolean).concat(a))]} : null; }
    if (q.k === 'choice') return o.length > 1 ? {...b, o: o.map(t => [t.replace(/^\*/, ''), t[0] === '*' ? 1 : 0, ''])} : null;
    if (q.k === 'match') { const p = o.map(t => t.split('=')).filter(p => p[1]); return p.length > 1 ? {...b, o: p.map(p => [p[0].trim(), p[1].trim()]), x: []} : null; }
    if (q.k === 'image') return (q.im || []).length > 1 ? {...b, im: q.im.slice(), a: clamp(q.a || 0, 0, q.im.length - 1), h: q.h || []} : null;
    if (q.k === 'story') { const p = JN.story.parse(q.x); return p && {...b, s: p.s, a: p.a}; }
    if (q.k === 'sorting') { const p = o.map(t => t.split('=')).filter(p => p[1]); return p.length > 1 ? {...b, b: lines(q.b), o: p.map(p => [p[0].trim(), Math.max(0, parseInt(p[1]) - 1)])} : null; }
    return null; };
  /* 选择题换着来：原来那版、句号，轮流 */
  const CH = () => ['choice', 'choice-dot'].filter(k => JN.kinds[k]);
  const jn = (d, n) => ({...d, k: d.k === 'choice' ? CH()[n % CH().length] : d.k});

  const _sg = startGame; startGame = function (g, quiet) { const r = _sg.apply(this, arguments); if (!g || g.xmas || !S) return r; let c = GAMES.indexOf(g) + 1;
    S.stops.forEach(s => { if (s.n._jn) return; const d = JN.find(+g.id, s.i + 1); if (!d || !JK[d.k]) return; const w = d.k === 'sort' && ((JN.kinds.order.examples || []).find(x => x.data.r == d.r && x.data.i == d.i) || {data: {}}).data.w; s.n = {...s.n, _jn: jn({...d, k: JK[d.k], ...(w ? {w} : {})}, d.k === 'choice' ? c++ : 0)}; });
    let w = 0; Object.defineProperty(S, 'wrong', {configurable: true, get: () => w, set: v => { const up = v > w; w = v; if (up && JN.X && JN.X()) statAdd('hp', -1, '答错'); }}); return r; };

  /* 点「到了」：这一站自己的话接在正文后面，题从最后一句里长出来。点一下就不等了 */
  const _ps = playStop; playStop = function (s, cb) {
    const card = SCR && SCR.querySelector('.nx[data-i="' + s.i + '"]'); if (!s.n._jn || !card) return _ps(s, cb);
    const scr = SCR, w0 = S.wrong; if (!card.previousElementSibling || !card.previousElementSibling.classList.contains('jn-st')) JN.tell(s, s.n._jn);
    const st = card.previousElementSibling, has = st && st.classList.contains('jn-st'); if (has && s.i >= 0 && !DICE.still()) [...st.children].forEach((l, i) => l.animate([{opacity: 0}, {opacity: 1}], {duration: 600, delay: i * 260, fill: 'backwards'}));
    const fin = () => { ST().act++; if (s.i >= 0) statAdd('sta', R().tired === s.i + 1 ? -ST().sta : -1, '走到' + s.n.name.slice(0, 6)); if (ST().sta === 0) HEAL.due('sta'); const clean = S.wrong === w0 && !s._missed && s.n._jn.k !== 'story'; if (clean) { statAdd('luck', 1, '一次答对'); if (s.i >= 0) setTimeout(() => itemGive(REWARD_ORDER[s.i % REWARD_ORDER.length], s.n.name.slice(0, 8)), 1500); } if (s.n._jn.k === 'story' && s.i >= 0 && !S.ending) S.ending = endOf(s); s.score = stopScore(s); S.score = (S.score || 0) + s.score; ECHO.landed(); cb && cb(); paintStats(); };
    let on = 0; const go = () => { if (on) return; on = 1; scr.removeEventListener('pointerdown', tap, true); if (SCR !== scr || JN.X()) return; at(scr, st); setTimeout(() => SCR === scr && _ps(s, fin), 60); }, tap = e => { if (e.target.closest('.tophd,.hud2')) return; e.stopPropagation(); e.preventDefault(); go(); };
    if (!has || s.i < 0 || RUN.now) return go(); at(scr, st, 1); const n = st.textContent.length; setTimeout(() => scr.addEventListener('pointerdown', tap, true), 500); setTimeout(go, JN.fast ? 30 : Math.min(9000, 1200 + n * 62));
  };
  const at = (scr, st, soft) => { const rd = scr.querySelector('.rd'), l = st && st.lastElementChild; if (!rd || !l) return; const f = rd.getBoundingClientRect().height / rd.clientHeight, y = (l.getBoundingClientRect().bottom - rd.getBoundingClientRect().top) / f; rd.scrollTo({top: rd.scrollTop + y - 520, behavior: soft && !DICE.still() && !JN.fast ? 'smooth' : 'instant'}); };
  const endOf = s => { const o = s.n._jn.s || {}, k = Object.values(o).filter(x => x.e), es = S.g.chapters.filter(c => c.end), t = s.result || ''; const i = k.findIndex(x => t.includes(x.t.replace(/^结局 · /, '')) || x.t.includes(t)); return es[i] || es[0]; };

  /* ---------- 开局 ---------- */
  const _route = showRoute; showRoute = function () { if (!S.g.xmas && S.ci === 0 && !S.inEnding) return STEPS.from(FP().start || !STEPS.rolls() ? 'opening' : 'dice'); _route.apply(this, arguments); };
  const gotClue = c => { if (c.clue && !S.clues.some(k => k.id === 'peng')) S.clues.push({id: 'peng', t: c.clue, who: '阿蓬', av: '蓬', time: '线索'}); };
  /* ---------- 加成：剩下的 HP，和一路上跟阿蓬做过的事 ---------- */
  const deeds = () => { if (!S._legs) return []; return S.stops.filter(s => S._legs[s.i] && S._legs[s.i].done).map(s => LEGS.of(s)).slice(-3); };
  const bonus = end => { const b = Array.from({length: ST().hp}, () => ({k: 'hp', n: 1, t: 'HP，加 1'})); deeds().forEach(l => b.push({k: 'pic', n: 1, src: l.o ? PLAY3.pic('o', l.o) : PLAY3.pic('p', l.part), t: l.name + '，加 1'})); if (!end && FP().start && FP().start.ok) b.push({k: 'clue', n: 2, src: PLAY3.pic('c', 'letter'), t: '开局赢来的线索，加 2'}); if (end && FP().side) b.push({k: 'side', n: 2, src: PLAY3.pic('c', (LEGS.tb(S.g) || {}).carry || 'letter'), t: '支线，加 2'}); return b; };
  const odds = (need, b, re) => { const p = clamp((21 - (need - b)) / 20, 0, 1); return re ? 1 - (1 - p) * (1 - p) : p; };

  /* ---------- 途中 ---------- */
  const die = (n, ok, lucky) => { const e = h('span', {class: 'dz-die' + (lucky ? ' lucky' : ok ? '' : ' no'), 'aria-label': '掷出 ' + n}); e.innerHTML = DICE.D20; e.append(h('b', {text: String(n)})); return e; };
  const _open = openChapter; openChapter = function () { const r = _open.apply(this, arguments); if (!S || S.g.xmas || !SCR || !SCR.querySelector('.rd')) return r; S.inEnding ? epilogue() : mid(); return r; };
  function mid() {
    const c = R(), s = S.stops[c.after - 1], f = FP(); if (c.dice === false || !s || s.ci !== S.ci || !lines(c.side).length && !c.clue) return;
    const card = SCR.querySelector('.nx[data-i="' + s.i + '"]'), grp = card && card.closest('.grp').nextElementSibling, at0 = spots().filter(x => x[0] === c.after), q = at0[Math.min(c.p || 1, at0.length) - 1], p = grp && q && [...grp.querySelectorAll('.ln')].find(l => l.textContent.trim().endsWith(q[2])); if (!p) return;
    if (f.mid && f.mid.ok || f.start && f.start.ok && !lines(c.side).length) return side(p, c); if (f.mid) return void p.append(die(f.mid.total));
    const t = p.lastChild; if (t && t.nodeType === 3) t.data = t.data.replace(/。\s*$/, '');
    const b = h('button', {class: 'dz-dot', 'aria-label': c.ask}); b.innerHTML = DICE.D20; p.append(b); let seen = 0;
    const io = new IntersectionObserver(q => { if (!q[0].isIntersecting || seen || !SCR) return; seen = 1; io.disconnect(); if (PET.p && PET.p.say) setTimeout(() => b.isConnected && !f.mid && PET.p && PET.p.say(c.ask), 700); }, {threshold: 1, rootMargin: '-130px 0px -220px 0px'}); io.observe(b);
    b.addEventListener('click', e => { e.stopPropagation(); if (b.disabled) return; b.disabled = true; vibrate(10); stopReading && stopReading(); const q = b.getBoundingClientRect(), k = ph().getBoundingClientRect(), z = k.width / ph().offsetWidth;
      DICE.open({need: c.mid, say: PETSAY.mid(c, (f.start || {}).ok), lost: PETSAY.t('midLost'), bonus: bonus(), from: {x: (q.left - k.left) / z, y: (q.top - k.top) / z, w: q.width / z}}).then(r => { if (!r) { b.disabled = false; return; } f.mid = r; b.replaceWith(die(r.total, r.ok, r.lucky)); if (r.ok) { gotClue(c); side(p, c, 1); } else { const l = h('p', {class: 'ln', text: c.miss}); l._revealed = true; p.after(l); grow([l]); } }); });
  }
  const grow = a => { if (!DICE.still()) a.forEach((e, i) => e.animate([{opacity: 0, transform: 'translateY(14px)'}, {opacity: 1, transform: 'none'}], {duration: 520, delay: 250 + i * 260, easing: 'ease-out', fill: 'backwards'})); const rd = SCR.querySelector('.rd'); rd && rd.dispatchEvent(new Event('scroll')); };
  function side(p, c, fresh) {
    const f = FP(), d = data(c.q); if (d && d.k === 'story') d.s = {...d.s, [d.a]: {...d.s[d.a], t: c.name || ''}}; const out = lines(c.side).map(t => { const l = h('p', {class: 'ln', text: t}); l._revealed = true; return l; }); let at = p; const add = e => { at.after(e); at = e; };
    if (out.length) { const b = h('div', {class: 'jn-st'}, ...out); add(b); } if (!d) { f.side = 1; return fresh && grow(out); }
    const st = {i: -1, ci: S.ci, min: 0, m: 0, nid: 'side', n: {name: c.name || '支线', addr: '', hints: [], kit: {type: 'qa'}, _jn: jn(d, GAMES.indexOf(S.g))}, done: !!f.side, result: f.res};
    const k = h('div', {class: 'nx ec-side', 'data-i': -1, role: 'button', tabindex: '0', 'aria-label': '支线：' + st.n.name}, h('div', {class: 'nx__b'}, h('div', {class: 'nx__t'}, h('span', {text: st.n.name})), h('div', {class: 'nx__r'}))), gift = () => { const l = h('p', {class: 'ln', text: c.gift}); l._revealed = true; k.after(l); return l; };
    k._st = null; k._paint = () => { k.classList.toggle('done', !!st.done); if (st.done) ECHO.settle(k, st); }; k._paint();
    k.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); k.click(); } }); k.addEventListener('click', () => { if (st.done || S._sheetOpen) return; S._sheetOpen = true; const si = S.si, tr = S.trace, ri = S.right; playStop(st, () => { S._sheetOpen = false; S.si = si; S.trace = tr; S.right = ri; f.side = 1; f.res = st.result; vibrate([20, 40, 60]); if (c.gift) { const g = gift(); setTimeout(() => grow([g]), 60); } }); });
    add(k); if (st.done && c.gift) gift(); if (fresh) grow([...out, k]);
  }
  const _tell = JN.tell; JN.tell = (s, d) => s.i < 0 ? undefined : _tell(s, d);

  /* ---------- 结尾 ---------- */
  /* 一章讲完，接着就是下一章：中间不再停在地图和封面上，标题自己走过去 */
  const _leave = leaveChapter; leaveChapter = function () { const f = FP(); if (S.g.xmas) return _leave.apply(this, arguments); if (S._leaving || f.busy) return; const pend = !S.inEnding && S.stops.find(s => s.ci === S.ci && !s.done); if (pend) return toast('还有一站没到：' + pend.n.name);
    if (S.inEnding) return ECHO.carry(() => finale(), '.sc__tt'); if (S.ci < S.route.length - 1) { S.ci++; return ECHO.carry(() => openChapter(), '.chh'); }
    const go = () => { S.ending = S.ending || S.g.chapters.find(x => x.end); S.inEnding = true; openChapter(); }; if (f.end || R().dice === false) return go();
    f.busy = 1; const c = R(), b = SCR.querySelector('.ec-go'), k = ph().getBoundingClientRect(), z = k.width / ph().offsetWidth, q = b && b.offsetParent ? b.getBoundingClientRect() : {left: k.left + 172 * z, top: k.top + 600 * z, width: 46 * z, height: 46 * z}; const y = clamp((q.top + q.height / 2 - k.top) / z, 200, 780), x = (q.left + q.width / 2 - k.left) / z; if (b) b.style.visibility = 'hidden';
    DICE.open({need: c.end, end: 1, say: '最后一次，我陪你掷。', bonus: bonus(1), from: {x: x - 23, y: y - 23, w: 46}}).then(r => { f.busy = 0; if (!r) { if (b) b.style.visibility = ''; return; } f.end = r; S.ending = tail(S.ending || S.g.chapters.find(x => x.end), r.ok); go(); }); };
  /* 选的结局不变；掷过了是圆满的那一版，没掷过是留着遗憾的那一版 */
  const nm = e => e.name.replace(/^结局\s*·\s*/, ''), tail = (e, ok) => { const c = R(), alt = !ok && c.bad && c.bad[nm(e)], more = ok ? c.win : alt ? '' : c.lose, b = alt ? [...e.blocks.filter(x => x.k !== 'text'), {k: 'text', text: alt}] : e.blocks; return {...e, blocks: more ? [...b, {k: 'text', text: more}] : b, _mark: (more || alt || '').split('\n')[0].slice(0, 12)}; };
  const epilogue = () => ECHO.epilogue(FP().end, die), trio = () => { const f = FP(); return [f.start, f.mid, f.end].filter(Boolean).map(r => ({v: r === f.start ? r.n : r.total, ok: r.ok, lucky: r.lucky, need: r === f.start ? R().need : r === f.end ? R().end : R().mid})); };
  const _rec = recapSheet; recapSheet = function () { _rec.apply(this, arguments); const a = trio(), t = [...document.querySelectorAll('#ph .rc__facts')].pop(); if (t && a.length) t.after(h('div', {class: 'dz-trio'}, ...a.map(r => die(r.v, r.ok)))); };
  const _fin = finale; finale = function () { _fin.apply(this, arguments); const c = SCR && SCR.querySelector('.sc'); if (!c || S.g.xmas) return; c.dataset.noink = ''; ECHO.card(trio(), die); };

  /* 可以放骰子的地方：每一站后面的每一段，用段尾几个字认 */
  const spots = () => { const o = []; S.stops.slice(0, -1).forEach(s => { const c = S.route[s.ci], i = c.blocks.findIndex(b => b.id === s.nid); let n = 0; for (let j = i + 1; j < c.blocks.length && c.blocks[j].k !== 'node'; j++) if (c.blocks[j].k === 'text') lines(c.blocks[j].text).forEach(t => o.push([s.i + 1, ++n, t.slice(-14)])); }); return o; };
  return {tail, nm, R, spots, data, odds, get deal() { return OPENING.deal; }, bonus, FP, jn, CH, gotClue, die};
})();
