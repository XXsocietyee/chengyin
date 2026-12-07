/* ===== Hints, score, cooldown and easter eggs (after the mini-program: play-help, theme-backpack, companionLine).
   Hint ladder: two hints then the answer, each paid with points, with 幸运值, with one of two free uses per run, or
   unlocked by charging an orb with six taps. A wrong answer starts a short cooldown. Every stop scores out of 100.
   Easter eggs: collapsed 延伸阅读 cards, a 念头 that pays off two stops later, and the companion's bubble on the way. ===== */
const HINT_COST = [10, 20, 40];
function SC() { if (S.score == null) { S.score = 0; S.hintFree = 2; S.thoughts = []; S.eggs = 0; } return S; }
function hintPop(st, api) { SC(); const hs = st.n.hints || []; st.hintLv = st.hintLv || 0; st._hintCost = st._hintCost || 0;
  const wrap = h('div', {class: 'hl'}); let charge = 0;
  const paint = () => { wrap.innerHTML = '';
    hs.forEach((x, i) => { const open = i < st.hintLv, next = i === st.hintLv, label = x.type === 'ANSWER' ? '答案' : '提示 ' + (i + 1);
      const row = h('div', {class: 'hl__row' + (open ? ' open' : next ? ' next' : '')}, h('div', {class: 'hl__h'}, h('b', {text: label}), h('span', {text: open ? '已解锁' : '−' + HINT_COST[Math.min(i, 2)] + ' 分'})));
      if (open) row.append(h('p', {text: x.text}));
      else if (next) row.append(h('div', {class: 'hl__pay'},
        S.hintFree > 0 && x.type !== 'ANSWER' ? sbtn('免费（剩 ' + S.hintFree + ' 次）', () => unlock(i, 'free'), 'pri') : sbtn('扣 ' + HINT_COST[Math.min(i, 2)] + ' 分', () => unlock(i, 'pts'), 'pri'),
        sbtn('用 1 点幸运值', () => unlock(i, 'luck'), '')));
      wrap.append(row); });
    if (st.hintLv < hs.length && hs[st.hintLv].type !== 'ANSWER') { const orb = h('button', {class: 'hl__orb', 'aria-label': '充能解锁提示，点六下', onclick: () => { charge++; orb.style.setProperty('--c', charge / 6); vibrate(8); if (typeof SPR !== 'undefined') { SPR.set(orb, {x: .9, y: .9, vx: 0, vy: 0}); springTo(orb, 1, 1, 300, 9); } if (charge >= 6) unlock(st.hintLv, 'orb'); }}, h('i'));
      wrap.append(h('div', {class: 'hl__charge'}, orb, h('span', {text: '不想花分？点六下给它充能，也能解锁下一条。'}))); }
    const now = stopScore(st);
    wrap.append(h('div', {class: 'hl__score'}, h('span', {text: '这一站现在能拿'}), h('b', {text: now + ' 分'}), h('small', {text: '满分 100 · 答错一次 −10 · 已用提示 −' + st._hintCost})),
      h('div', {class: 'hl__more'}, h('button', {class: 'lnk', text: '跳过这一站', onclick: () => { st._skipped = true; close && close(true); api && api.done('已跳过'); }}), h('button', {class: 'lnk', text: '这一站有问题', onclick: () => toast('已记下，会转给这条线的作者')}))); };
  const unlock = (i, how) => { if (how === 'luck') { if (ST().luck < 1) return toast('幸运值不够了'); statAdd('luck', -1, '换提示'); } else if (how === 'free') S.hintFree--; else if (how === 'pts') st._hintCost += HINT_COST[Math.min(i, 2)];
    st.hintLv = i + 1; S.hints++; charge = 0; chime(true, 0); paint(); };
  let close = null; pop({k: '提示', t: st.n.name, extra: wrap, acts: [['回去答题', true]], onOpen: (card, c) => { close = c; }}); paint(); }
function stopScore(st) { if (st._skipped) return 0; if (/未拍照/.test(st.result || '')) return 50; return Math.max(10, 100 - (st._wrong || 0) * 10 - (st._hintCost || 0)); }

/* the story quiz gets the hint link and the cooldown */
const _qaPickHints = KIT.qaPick;
KIT.qaPick = function (box, d, api) { const st = S && S.stops.find(s => s.n.kit.options && s.n.kit.options === d.options);
  if (!st) return _qaPickHints(box, d, api);
  const api2 = {ok: api.ok, done: api.done, bad: (...a) => { st._wrong = (st._wrong || 0) + 1; api.bad(...a); cool(); }};
  _qaPickHints(box, d, api2);
  const list = box.querySelector('.opts'), note = h('div', {class: 'coolnote', hidden: true}); list.after(note);
  const cool = () => { const sec = clamp((st.n.cool || 2) * st._wrong, 2, 30); list.classList.add('cool'); note.hidden = false; let left = sec; note.textContent = '先别急，' + left + ' 秒后再选'; const t = setInterval(() => { left--; if (left <= 0 || !note.isConnected) { clearInterval(t); list.classList.remove('cool'); note.hidden = true; } else note.textContent = '先别急，' + left + ' 秒后再选'; }, 1000); };
  if ((st.n.hints || []).length) box.append(h('button', {class: 'lnk hintlnk', text: '要个提示', onclick: e => { e.stopPropagation(); LAST_PRESS = e.currentTarget.getBoundingClientRect(); hintPop(st, api2); }})); };

/* easter eggs */
function eggCard(k, t, sub) { if (typeof islandNotify === 'function' && islandNotify({title: k, sub: t + (sub ? ' · ' + sub : ''), tile: '念', color: '#B9A7E8', ms: 3600})) return; const c = h('div', {class: 'rwd rwd--egg', role: 'status'}, h('span', {class: 'itile', text: '念'}), h('div', {}, h('b', {text: k}), h('span', {text: t}), sub ? h('span', {text: sub}) : null)); c.querySelector('.itile').style.setProperty('--c', '#B9A7E8'); ph().append(c); requestAnimationFrame(() => c.classList.add('on')); setTimeout(() => { c.classList.remove('on'); setTimeout(() => c.remove(), 500); }, 3600); }
const _playStopHints = playStop;
playStop = function (st, cb) { _playStopHints(st, () => { SC(); const got = stopScore(st); st.score = got; S.score += got;
    const doneN = S.stops.filter(x => x.done).length, fb = (S.ex && S.ex.char && S.ex.char.fb) || [];
    /* 伏笔: the first stop of a chapter leaves a thought; two stops later it pays off */
    if (fb.length && S.stops.filter(x => x.ci === st.ci && x.done).length === 1) { const t = fb[st.ci % fb.length]; S.thoughts.push({t, due: doneN + 2, open: false}); S.clues.push({t: '念头：' + t}); setTimeout(() => eggCard('得到一个念头', '「' + t + '」', '收进了线索里'), 3400); }
    S.thoughts.filter(x => !x.open && doneN >= x.due).forEach(x => { x.open = true; S.eggs++; setTimeout(() => { eggCard('伏笔揭晓', '走到这里，那个念头对上了。', '幸运值 +1'); statAdd('luck', 1, '伏笔揭晓'); }, 3600); });
    if (!S.g.xmas) setTimeout(() => { if (!(typeof islandNotify === 'function' && islandNotify({title: '这一站 +' + got + ' 分', sub: '总分 ' + S.score, tile: '分', color: '#34C759', ms: 1800}))) toast('这一站 +' + got + ' 分', 1500); }, 300);
    cb && cb(); }); };
const _openChapterHints = openChapter;
openChapter = function () { _openChapterHints.apply(this, arguments); const scr = SCR; if (!scr || !scr.querySelector('.rd')) return; SC();
  /* 延伸阅读: optional background is a collapsed card that opens in place */
  scr.querySelectorAll('.rd__in .ln.opt').forEach(l => { if (l.closest('.more')) return; const who = l.querySelector('.who'), text = who ? l.textContent.slice(who.textContent.length) : l.textContent, card = h('div', {class: 'more'}), body = h('div', {class: 'more__b'}); l.replaceWith(card); l.classList.remove('opt'); l._revealed = true; l._read = true; body.append(l);
    const head = h('button', {class: 'more__h', 'aria-expanded': 'false', onclick: e => { e.stopPropagation(); const open = !card.classList.contains('open'); card.classList.toggle('open', open); head.setAttribute('aria-expanded', String(open)); body.style.height = open ? body.scrollHeight + 'px' : '0px'; if (open && !card._seen) { card._seen = true; S.eggs++; } }}, h('b', {text: '延伸阅读'}), h('span', {text: text.slice(0, 16) + '…'}), h('i', {'aria-hidden': 'true'}));
    body.style.height = '0px'; card.append(head, body); });
  /* 途中彩蛋: the companion says something at half way and near the stop */
  /* arrival: beyond 50 m the stop card says how far it is; within 50 m its button lights up as 我已到达 */
  const near = () => { if (SCR !== scr || !S) return; const st = S.next(); scr.querySelectorAll('.nx').forEach(c => { const go = c.querySelector('.nx__go'); if (!go || !c._st || c._st.done || c._st.n.choice || (c._st.n.tree && c._st.n.tree.anywhere)) return;   /* a story choice is not a place: no distance, no 我已到达 */ const cur = st && c._st === st, m = cur ? Math.max(0, Math.round(st.m * (1 - (S._readP || 0)))) : null, far = cur && m > 50; c.classList.toggle('far', !!far); const t = far ? '还有 ' + m + ' 米' : '我已到达'; if (go.textContent !== t) go.textContent = t;
      if (!c._farBound) { c._farBound = true; c.addEventListener('click', e => { if (!c.classList.contains('far') || c._okFar || typeof window.__drv === 'string' || e.target.closest('.nx__how,.nx__map')) return; e.stopImmediatePropagation(); pop({k: '还没到这一站', t: c._st.n.name, b: '看起来还有一段路。如果你已经站在那里了，可以直接开始。', acts: [['再走走', false, 'ghost'], ['我已经到了', true]]}).then(v => { if (v) { c._okFar = true; c.click(); } }); }, true); } }); };
  const said = {}; const iv = setInterval(() => { if (SCR !== scr) return clearInterval(iv); near(); const st = S.next(); if (!st || st.ci !== S.ci || document.querySelector('.walk:not(.out),.popw,.shw,.gfull,.nx__play,.gpopw')) return; const p = S._readP || 0, fb = (S.ex && S.ex.char && S.ex.char.fb) || [];
    [[.5, 'a'], [.9, 'b']].forEach(([at, tag]) => { const key = st.i + tag; if (p >= at && !said[key] && fb.length) { said[key] = true; const line = fb[(st.i + (tag === 'b' ? 1 : 0)) % fb.length];
        if (typeof islandNotify === 'function' && islandNotify({title: (S.ex.char.n || '同伴').slice(0, 6), sub: line, tile: (S.ex.char.n || '伴').slice(0, 1), color: 'var(--acc)', ms: 4200})) { S.eggs++; return; }
        const b = h('button', {class: 'eggb', onclick: () => { b.remove(); if (!said[key + 'x']) { said[key + 'x'] = true; S.eggs++; } }}, h('b', {text: (S.ex.char.n || '同伴').slice(0, 6)}), h('span', {text: line})); scr.append(b); requestAnimationFrame(() => b.classList.add('on')); setTimeout(() => { b.classList.remove('on'); setTimeout(() => b.remove(), 500); }, 5200); } }); }, 700); };
