/* ===== moregames.js — the mini-program game types the prototype was still missing, ported from
   chengyinhub-xcx pages/playkit/components:
     accusation  指认       playkit-accusation  (clue board → flip through suspects → final accusation → verdict)
     blindTaste  盲品       playkit-blindtaste  (take the sample → hold to close your eyes for 3 s → answer)
     dailySign   每日签到   playkit-dailysign + utils/dailysign-poster.js (printer → tear off → scratch → keep → save picture)
     compare     时间轴对照 playkit-compare     (two timelines, mark the entries that do not agree)
     diyname     作品命名   playkit-diyname     (name the thing you just photographed)
     silentorder 沉默点单   playkit-silentorder (mime your order; the clerk scans the witness code)
     slowtask    跨日慢任务 playkit-slowtask    (start today, come back another day, scratch to see what was left)
   Not ported: playkit-timewindow — it is the 时段限定 modifier's "not open yet" gate (a countdown and a
   reminder button), not a game that can be played to an end.
   Layout, wording, steps and rules follow each component's wxml / wxss / js. The verdict comes from the demo data
   instead of the server; WeChat-only parts (album save, clerk's scan, the day turning over) have an on-screen
   stand-in marked 演示. Colours are the look's variables only; "paper" and "eyelid" surfaces take the lighter / darker
   of --ink and --bg so they stay paper-white and eyes-shut-dark on every palette. ===== */
(function () {
  const rm = () => typeof RM !== 'undefined' && RM.matches;
  const fitOf = el => { const w = el.offsetWidth; return w ? el.getBoundingClientRect().width / w || 1 : 1; };   /* the phone is scaled to fit the window */
  const pad2 = n => String(n).padStart(2, '0');
  const rgbOf = s => { const m = (s || '').match(/[\d.]+/g) || [127, 127, 127]; return [+m[0], +m[1], +m[2]]; };
  const mixc = (a, b, t) => 'rgb(' + a.map((v, i) => Math.round(v + (b[i] - v) * t)).join(',') + ')';
  const SVG = {
    clock: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" stroke-width="1.9"/><path d="M12 7.4V12l3.1 2" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    arrow: '<svg viewBox="0 0 24 24"><path d="M5 12h13M13 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  };
  const ico = (name, cls) => { const s = h('span', {class: 'mg-ic' + (cls ? ' ' + cls : ''), 'aria-hidden': 'true'}); s.innerHTML = SVG[name]; return s; };
  const kicker = (box, t) => { const k = box.querySelector('.gk__k'); if (k && t) k.textContent = t; };
  /* the shell's api.bad always appends a result line; games that show their own red line drop the empty one */
  const badQuiet = (box, api) => { api.bad('', true); const g = box.querySelector('.gres.bad'); if (g) g.remove(); };

  /* lighter / darker of --ink and --bg, kept in step with the palette picker */
  function tone(el) {
    const set = () => { el.dataset.lt = getComputedStyle(ph()).getPropertyValue('--light').trim() === '1' ? '1' : '0'; };
    el.classList.add('mg-tone'); set(); let seen = false;
    const mo = new MutationObserver(() => { if (el.isConnected) seen = true; else if (seen) return mo.disconnect(); set(); });
    mo.observe(ph(), {attributes: true, attributeFilter: ['data-look', 'data-pal']}); return el;
  }

  /* centred pop-up over the phone: no outline, no blur; it grows out of the control that was pressed (spring.js) */
  function popup(label, build, cls, onClose) {
    const panel = h('div', {class: 'mg-pop' + (cls ? ' ' + cls : ''), role: 'dialog', 'aria-label': label});
    const w = h('div', {class: 'mg-popw'}, panel); let shut = false;
    const close = () => { if (shut) return; shut = true; onClose && onClose(); w.classList.remove('on'); w.classList.add('out'); if (typeof liquidClose === 'function') liquidClose(panel); setTimeout(() => w.remove(), 360); };
    w.addEventListener('click', e => { if (e.target === w) close(); });
    build(panel, close); ph().insertBefore(w, $('.sb', ph()));
    if (typeof liquidOpen === 'function') liquidOpen(panel);
    requestAnimationFrame(() => w.classList.add('on'));
    return close;
  }

  /* cy-scratch: the content is always in the DOM, a canvas cover on top is rubbed away (destination-out). Progress is
     the erased share on a 16 × 16 sample grid, measured at most every 120 ms. 直接揭示 is the way out for anyone who
     cannot rub; with Reduce Motion the cover is not mounted at all. */
  function scratch(content, o) {
    o = o || {}; const threshold = o.threshold || .55, brush = o.brush || 16; let done = false, g = null, last = null, down = false, touched = false, moves = 0, lastM = 0, cssW = 0, cssH = 0;
    const wrap = h('div', {class: 'mg-scr'}, h('div', {class: 'mg-scr__c'}, content));
    const fire = () => { o.onReveal && o.onReveal(); };
    if (o.revealed || rm()) { if (!o.revealed) setTimeout(fire, 0); return wrap; }
    const cv = h('canvas', {class: 'mg-scr__cv', role: 'img', 'aria-label': o.label ? '擦开看看：' + o.label : '擦开看看'});
    const finish = () => { if (done) return; done = true; cv.remove(); direct.remove(); wrap.classList.remove('is-wait'); vibrate(20); fire(); };
    const direct = h('button', {class: 'mg-scr__direct', text: '直接揭示', 'aria-label': '直接揭示' + (o.label ? '：' + o.label : ''), onclick: e => { e.stopPropagation(); finish(); }});
    wrap.classList.add('is-wait'); wrap.append(cv, direct);
    const fill = () => { if (done || touched) return; cssW = wrap.offsetWidth; cssH = wrap.offsetHeight; if (!cssW || !cssH) return;
      const dpr = Math.min(3, window.devicePixelRatio || 2); cv.width = Math.round(cssW * dpr); cv.height = Math.round(cssH * dpr); g = cv.getContext('2d'); g.scale(dpr, dpr);
      const cs = getComputedStyle(cv); g.fillStyle = mixc(rgbOf(cs.borderTopColor), rgbOf(cs.color), .3); g.fillRect(0, 0, cssW, cssH); wrap.classList.remove('is-wait'); };
    if (typeof ResizeObserver === 'function') new ResizeObserver(fill).observe(wrap); else setTimeout(fill, 60);
    const at = e => { const r = cv.getBoundingClientRect(), k = r.width / cssW || 1; return [(e.clientX - r.left) / k, (e.clientY - r.top) / k]; };
    const erase = (x, y) => { if (!g) return; touched = true; g.globalCompositeOperation = 'destination-out'; g.lineWidth = brush * 2; g.lineCap = g.lineJoin = 'round';
      if (last) { g.beginPath(); g.moveTo(last[0], last[1]); g.lineTo(x, y); g.stroke(); } g.beginPath(); g.arc(x, y, brush, 0, 6.2832); g.fill(); last = [x, y]; };
    const measure = () => { if (!g || done) return; let data; try { data = g.getImageData(0, 0, cv.width, cv.height).data; } catch (e) { return; }
      const N = 16, W = cv.width, H = cv.height; let clear = 0;
      for (let i = 1; i <= N; i++) for (let j = 1; j <= N; j++) { const x = Math.min(W - 1, Math.round(W / (N + 1) * i)), y = Math.min(H - 1, Math.round(H / (N + 1) * j)); if (data[(y * W + x) * 4 + 3] < 32) clear++; }
      if (clear / (N * N) >= threshold) finish(); };
    cv.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); try { cv.setPointerCapture(e.pointerId); } catch (x) {} down = true; last = null; erase(...at(e)); });
    cv.addEventListener('pointermove', e => { if (!down || done) return; erase(...at(e)); moves++; if (moves % 5 === 0) vibrate(5); const now = Date.now(); if (now - lastM >= 120) { lastM = now; measure(); } });
    const up = () => { if (!down) return; down = false; last = null; measure(); };
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
    return wrap;
  }

  /* ================= 指认 · accusation ================= */
  KIT_LABEL.accusation = '指认'; KIT_GROUPS[1][1].push('accusation');
  DEMO.accusation = () => ({title: '弄堂口唱片店的那张《四季歌》不见了，是谁拿走的？', board: 0, boardAlt: '线索板',
    intro: ['昨晚九点多，永嘉路弄堂口的唱片店少了一张老唱片。三个人都说和自己没关系。'],
    clues: [{name: '一截蓝布', text: '装唱片的木匣铜扣上，勾着一小截蓝色粗布，像是从袖口上扯下来的。', img: 1},
      {name: '电车票根', text: '柜台下面有半张电车票，打孔的时间是晚上九点四十。', img: 2},
      {name: '桂花糕屑', text: '柜台上有一点桂花糕的碎屑，已经干了，是傍晚留下的。'}],
    suspects: [{id: 'a', name: '阿婆', identity: '弄堂口卖桂花糕的', avatar: 1, testimony: ['我七点就收摊回家了。', '我的围裙是白的，你看。']},
      {id: 'b', name: '小陆', identity: '邮政大楼的邮差', avatar: 2, testimony: ['我九点半就坐电车走了。', '袖口是上礼拜勾破的。']},
      {id: 'c', name: '阿钟', identity: '借住亭子间的学生', avatar: 3, testimony: ['我一晚上都在楼上温书。', '老板答应过借我听的。']}],
    answer: 'b', tries: 2, retry: '还不是这个人，继续调查（还能指认 1 次）',
    solvedLabel: '结案', solved: ['蓝布袖口、九点四十的票根，都对上了。', '小陆红着脸从邮包里拿出唱片——他只想借去，给病着的母亲听一晚。'],
    failedLabel: '指认失败', failed: ['你指错了人。拿走唱片的人趁乱走远了，这桩案子只能先记在本子上。']});
  const PIN_SLOTS = [[40, 36, -4], [260, 120, 3], [460, 32, -2], [110, 136, 4], [340, 48, -3], [520, 130, 2]];   /* rpx on a 686rpx board; rotation */
  KIT.accusation = function (box, d, api) {
    const sus = (d.suspects || []).map(s => Object.assign({}, s, {initial: Array.from(String(s.name || ''))[0] || ''}));
    const pins = (d.clues || []).slice(0, 6), FLIP_MS = 480;
    let cur = 0, flipT = 0, tries = Math.max(1, d.tries || 1), cfOpen = false, over = false;
    const root = h('div', {class: 'mg-ac'});
    const openClue = c => { if (cfOpen || over) return; vibrate(8);
      popup('线索：' + c.name, (panel, close) => panel.append(h('div', {class: 'mg-cl__h', text: '线索'}),
        c.img != null ? h('img', {class: 'mg-cl__img', src: PIC(c.img), alt: '', onerror: e => e.currentTarget.remove()}) : null,
        h('div', {class: 'mg-cl__t', text: c.name}), c.text ? h('div', {class: 'mg-cl__p', text: c.text}) : null, sbtn('收起', close, 'w')), 'mg-cl'); };
    if (d.board != null || pins.length) root.append(h('div', {class: 'mg-ac__board', role: 'group', 'aria-label': d.boardAlt || '线索板'},
      d.board != null ? h('img', {class: 'mg-ac__bimg', src: PIC(d.board), alt: ''}) : null,
      pins.map((c, i) => { const s = PIN_SLOTS[i % PIN_SLOTS.length]; return h('button', {class: 'mg-ac__pin', style: {left: (s[0] / 686 * 100).toFixed(1) + '%', top: s[1] / 2 + 'px', transform: `rotate(${s[2]}deg)`}, 'aria-label': '线索：' + (c.name || '线索'), onclick: () => openClue(c)}, h('span', {text: c.name || '线索'})); })));
    (d.intro || []).forEach(t => root.append(h('div', {class: 'mg-ac__intro', text: t})));
    const err = h('div', {class: 'mg-ac__err', 'aria-live': 'polite'}); root.append(err);

    const deck = h('div', {class: 'mg-ac__deck'});
    const cards = sus.map((s, i) => h('div', {class: 'mg-ac__card' + (i === 0 ? ' is-on' : ''), role: 'button', tabindex: i === 0 ? 0 : -1, 'aria-hidden': i === 0 ? 'false' : 'true',
      'aria-label': `${s.name}${s.identity ? '，' + s.identity : ''}，第 ${i + 1} / ${sus.length} 位，点一下看下一位`, onclick: () => flipBy(1), onkeydown: e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); flipBy(1); } }},
      s.avatar != null ? h('img', {class: 'mg-ac__cov', src: PIC(s.avatar), alt: ''}) : h('div', {class: 'mg-ac__cov mg-ac__cov--none', text: s.initial}),
      h('div', {class: 'mg-ac__av', 'aria-hidden': 'true', text: s.initial}),
      h('div', {class: 'mg-ac__body'}, h('div', {class: 'mg-ac__name', text: s.name}), s.identity ? h('div', {class: 'mg-ac__role', text: s.identity}) : null, (s.testimony || []).map(t => h('div', {class: 'mg-ac__testi', text: '「' + t + '」'})))));
    const dots = h('div', {class: 'mg-ac__dots', 'aria-hidden': 'true'}, sus.map((s, i) => h('i', {class: i === 0 ? 'is-on' : ''})));
    deck.append(...cards); if (sus.length > 1) deck.append(h('div', {class: 'mg-ac__ctl'}, dots, h('button', {class: 'mg-ac__arrow', 'aria-label': '下一位', onclick: e => { e.stopPropagation(); flipBy(1); }}, icon('chev'))));
    /* one card at a time: this one turns out around the vertical axis, the next turns in; 「指认 X」 changes once it has landed */
    function flipBy(step) { const n = sus.length; if (n < 2 || flipT || cfOpen || over) return; const from = cur, next = (cur + step + n) % n; vibrate(8);
      cards[from].classList.add('is-out'); cards[next].classList.add('is-in');
      flipT = setTimeout(() => { flipT = 0; cur = next; cards.forEach((c, i) => { c.classList.remove('is-out', 'is-in'); c.classList.toggle('is-on', i === cur); c.setAttribute('aria-hidden', i === cur ? 'false' : 'true'); c.tabIndex = i === cur ? 0 : -1; });
        [...dots.children].forEach((x, i) => x.classList.toggle('is-on', i === cur)); go.textContent = '指认 ' + sus[cur].name; go.setAttribute('aria-label', '指认' + sus[cur].name); }, rm() ? 10 : FLIP_MS); }
    /* a sideways drag turns the page too (left = next, right = previous); the buttons do the same, so it is never the only way */
    let sw = null; deck.addEventListener('pointerdown', e => { sw = {x: e.clientX, y: e.clientY}; });
    deck.addEventListener('pointerup', e => { const f = sw; sw = null; if (!f) return; const k = fitOf(deck), dx = (e.clientX - f.x) / k, dy = (e.clientY - f.y) / k; if (Math.abs(dx) < 40 || Math.abs(dx) < Math.abs(dy) * 1.5) return; flipBy(dx < 0 ? 1 : -1); });

    const again = sbtn('再想想', () => flipBy(1), ''); again.setAttribute('aria-label', '再想想，看下一位');
    const go = sbtn(sus.length ? '指认 ' + sus[0].name : '指认', () => openConfirm(), 'pri');
    const bar = h('div', {class: 'acts mg-ac__bar'}, sus.length > 1 ? again : null, go);
    if (sus.length) root.append(deck, bar);
    box.append(root);

    /* 「指认 X」 only opens the confirmation; the accusation is sent from inside it */
    function openConfirm() { const p = sus[cur]; if (!p || cfOpen || flipT || over) return; cfOpen = true; vibrate(8); const text = '这是最终指认：' + (p.name || '所选人物');
      popup(text, (panel, close) => panel.append(
        h('div', {class: 'mg-cf__ava', 'aria-hidden': 'true'}, p.avatar != null ? h('img', {src: PIC(p.avatar), alt: ''}) : p.initial),
        h('div', {class: 'mg-cf__t', text}), h('div', {class: 'mg-cf__s', text: (p.identity ? p.identity + ' · ' : '') + '指认后不能更改'}),
        sbtn('确认指认', () => { close(); vibrate(20); judge(p); }, 'pri w'), h('button', {class: 'mg-cf__x', text: '再想想', onclick: close})), 'mg-cf', () => { cfOpen = false; }); }
    function judge(p) { if (p.id === d.answer) return end(true, p); tries--; if (tries <= 0) return end(false, p);
      err.replaceChildren(h('span', {text: d.retry || '还不是这个人，继续调查'})); err.classList.remove('is-show'); void err.offsetWidth; err.classList.add('is-show'); d.onBad && d.onBad(); badQuiet(box, api); }
    /* the verdict takes the whole block: mark, big verdict, the ending lines, then 继续 — rising one after another */
    function end(ok, p) { over = true; clearTimeout(flipT);
      const el = h('div', {class: 'mg-ac__end' + (ok ? '' : ' mg-ac__end--bad')}, h('div', {class: 'mg-ac__art'}, ok ? h('i', {class: 'mg-ac__glow', 'aria-hidden': 'true'}) : null, mark(ok, 112)),
        h('div', {class: 'mg-ac__vt', 'aria-live': 'polite', text: ok ? (d.solvedLabel || '结案') : (d.failedLabel || '指认失败')}), ((ok ? d.solved : d.failed) || []).map(t => h('div', {class: 'mg-ac__vs', text: t})),
        ok ? null : h('div', {class: 'mg-ac__vb'}, sbtn('继续', () => api.done('指认失败'), 'pri w')));
      root.replaceChildren(el); if (rm()) el.classList.add('is-on'); else setTimeout(() => el.classList.add('is-on'), 34);
      if (ok) setTimeout(() => api.ok('', '结案 · ' + p.name, true), rm() ? 0 : 1100); else { d.onBad && d.onBad(); vibrate(60); } }
  };

  /* ================= 盲品 · blindTaste ================= */
  KIT_LABEL.blindTaste = '盲品'; KIT_GROUPS[0][1].push('blindTaste');
  DEMO.blindTaste = () => ({title: '闭上眼，尝一口，猜猜是哪一种', eyebrow: '闭眼味觉师 · 盲品',
    options: [{key: 'A', label: '桂花乌龙'}, {key: 'B', label: '冻顶乌龙'}, {key: 'C', label: '茉莉香片'}], answer: 'B', cooldown: 5,
    okText: '是冻顶乌龙。湖心亭的老师傅朝你点了点头。', badText: '不是这一种，再回想一下那口茶。'});
  const TASTE_SECONDS = 3;
  KIT.blindTaste = function (box, d, api) {
    const opts = d.options || []; let stage = 0, eyes = 'open', chosen = '', locked = false, cdLeft = 0, cdT = 0, tick = 0, closedAt = 0, tasted = false, released = 0, peekT = 0, lidT = 0, lid = null, breathIn = false;
    box.classList.add('mg-center'); kicker(box, d.eyebrow || '闭眼味觉师 · 盲品');
    const steps = h('div', {class: 'mg-bt__steps', role: 'img', 'aria-label': d.steps || '玩法步骤：1 领小样,2 闭眼尝,3 作答'}, ['领小样', '闭眼尝', '作答'].map((l, i) => h('div', {class: 'mg-bt__step', 'aria-hidden': 'true'}, h('b', {text: i + 1}), h('span', {text: l}))));
    /* as many sample cups as there are options; only the letter is on the cup */
    const cups = h('div', {class: 'mg-bt__cups', 'aria-hidden': 'true'}, opts.map(o => h('div', {class: 'mg-bt__cup'}, h('div', {class: 'mg-bt__glass'}, h('i')), h('b', {text: o.key}))));
    const rows = opts.map((o, i) => h('button', {class: 'mg-bt__opt', style: {transitionDelay: i * 80 + 'ms'}, 'aria-label': `选择 ${o.key} ${o.label}`, 'aria-pressed': 'false', onclick: () => { if (locked || stage !== 2) return; vibrate(8); chosen = o.key;
      rows.forEach((r, j) => { r.classList.toggle('is-on', j === i); r.setAttribute('aria-pressed', j === i ? 'true' : 'false'); }); syncGo(); }}, h('b', {text: o.key}), h('span', {text: o.label}), h('i')));
    const cdTxt = h('span'), cdFill = h('i'), cdEl = h('div', {class: 'mg-cd', 'aria-live': 'polite'}, cdTxt, h('div', {class: 'mg-cd__bar'}, cdFill));
    const list = h('div', {class: 'mg-bt__opts'}, h('div', {class: 'mg-bt__q', text: '刚才那杯是哪一种？'}), rows);
    const foot = h('div', {class: 'acts'}), body = h('div', {class: 'mg-bt'}, steps, cups);
    const got = sbtn('小样拿到了', () => { vibrate(8); stage = 1; paint(); }, 'pri w');
    const hold = sbtn('按住，闭上眼', null, 'pri w mg-bt__hold'); hold.setAttribute('aria-label', '按住闭眼，尝完松手');
    const go = sbtn('确认选择', () => { if (locked || stage !== 2 || cdLeft > 0 || !chosen) return; vibrate(20); const i = opts.findIndex(o => o.key === chosen);
      if (chosen === d.answer) { locked = true; list.classList.add('is-lock'); rows[i].classList.add('is-right'); foot.remove(); api.ok(d.okText || '', '盲品 · ' + opts[i].label, true); }
      else { d.onBad && d.onBad(); api.bad(d.badText || '不是这一种', true); cooldown(d.cooldown); } }, 'pri w', true);
    function syncGo() { go.disabled = !chosen || cdLeft > 0; go.textContent = cdLeft ? cdLeft + 's 后可重试' : '确认选择'; go.setAttribute('aria-label', cdLeft ? cdLeft + ' 秒后可确认' : '确认选择'); }
    /* a wrong answer starts a short cooldown, so the options cannot simply be tried one after another */
    function cooldown(sec) { clearInterval(cdT); const total = clamp(Math.floor(+sec || 0), 0, 30); if (!total) return; let left = total;
      const set = pct => { cdLeft = left; cdTxt.textContent = `线索核对冷却中，${left} 秒后可再次作答`; cdFill.style.transform = `scaleX(${pct / 100})`; syncGo(); };
      list.append(cdEl); set(100);
      cdT = setInterval(() => { left--; if (left <= 0 || !box.isConnected) { clearInterval(cdT); cdLeft = 0; cdEl.remove(); syncGo(); return; } set(Math.round(left / total * 100)); }, 1000); }
    function paint() { [...steps.children].forEach((s, i) => s.classList.toggle('is-on', i <= stage));
      if (stage === 2) { cups.remove(); body.append(list); setTimeout(() => list.classList.add('is-open'), 30); setTimeout(() => rows.forEach(r => { r.style.transitionDelay = ''; }), 900); }
      foot.replaceChildren(stage === 0 ? got : stage === 1 ? hold : go); }
    /* the cups come up one by one, as if just set down on the counter */
    if (!rm()) { let i = 0; const step = () => { if (!box.isConnected) return; [...cups.children].forEach((c, j) => c.classList.toggle('is-lift', j === i)); if (i++ < opts.length) setTimeout(step, 220); }; setTimeout(step, 300); }

    /* eyelids: two dark halves close over the whole screen; inside, a breathing ring counts 3 · 2 · 1 · 好 */
    const lidCount = h('b'), lidTxt = h('span'), lidRing = h('div', {class: 'mg-lid__breath'}, lidCount);
    const setCount = n => { lidCount.textContent = n > 0 ? n : '好'; lidTxt.textContent = n > 0 ? '别睁眼，慢慢尝' : '尝好了，松手睁眼'; };
    function shutLid() { clearTimeout(lidT); if (!lid) { lid = tone(h('div', {class: 'mg-lid', 'aria-live': 'polite'}, h('i', {class: 'mg-lid__l mg-lid__l--top'}), h('i', {class: 'mg-lid__l mg-lid__l--bot'}), h('div', {class: 'mg-lid__dark'}, lidRing, lidTxt))); ph().insertBefore(lid, $('.sb', ph())); void lid.offsetWidth; }
      lid.classList.remove('is-peek'); lid.classList.add('is-closed'); }
    function liftLid(now) { if (!lid) return; const l = lid; l.classList.remove('is-closed', 'is-peek'); clearTimeout(lidT); lidT = setTimeout(() => { if (lid === l && eyes !== 'closed') { l.remove(); lid = null; } }, now || rm() ? 0 : 700); }
    const stopTaste = () => { clearInterval(tick); tick = 0; };
    function eyesClose() { if (stage !== 1 || eyes === 'closed') return; clearTimeout(peekT); closedAt = Date.now(); tasted = false; vibrate(8); eyes = 'closed'; setCount(TASTE_SECONDS); shutLid(); breathIn = true; lidRing.classList.add('is-in');
      tick = setInterval(() => { if (!box.isConnected) { stopTaste(); eyes = 'open'; liftLid(true); return; }
        const left = Math.max(0, TASTE_SECONDS - Math.floor((Date.now() - closedAt) / 1000)); if (left === 0 && !tasted) { tasted = true; vibrate(20); }
        setCount(left); breathIn = !breathIn; lidRing.classList.toggle('is-in', breathIn); }, 1000); }
    function eyesOpen() { if (eyes !== 'closed') return; stopTaste(); released = Date.now();
      if (!(tasted || Date.now() - closedAt >= TASTE_SECONDS * 1000)) {   /* let go early = peeking: the lids spring open a slit and the round starts over */
        eyes = 'peek'; if (lid) { lid.classList.remove('is-closed'); lid.classList.add('is-peek'); } clearTimeout(peekT); peekT = setTimeout(() => { if (eyes === 'peek') { eyes = 'open'; liftLid(); } }, 380); toast('偷看了？再闭一次眼'); return; }
      eyes = 'open'; liftLid(); stage = 2; paint(); }
    hold.addEventListener('pointerdown', e => { try { hold.setPointerCapture(e.pointerId); } catch (x) {} eyesClose(); });
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(t => hold.addEventListener(t, eyesOpen));
    /* keyboard / screen reader: no holding needed — one press closes, the next opens */
    hold.addEventListener('click', () => { if (released && Date.now() - released < 500) return; eyes === 'closed' ? eyesOpen() : eyesClose(); });
    hold.addEventListener('contextmenu', e => e.preventDefault());
    document.addEventListener('visibilitychange', function vis() { if (!box.isConnected) return document.removeEventListener('visibilitychange', vis); if (document.hidden) eyesOpen(); });
    box.append(body, foot); paint();
  };

  /* ================= 每日签到 · dailySign ================= */
  KIT_LABEL.dailySign = '每日签到'; KIT_GROUPS[2][1].push('dailySign');
  DEMO.dailySign = () => { const n = new Date(); return {title: '到这一站，领一张今天的城市签', dateLabel: pad2(n.getMonth() + 1) + ' / ' + pad2(n.getDate()), address: '永嘉路 · 慎成里弄堂口',
    lines: ['今日宜慢行', '梧桐有风，茶正好'], signer: '夜行者', leftAt: '昨天 16:20', serialLabel: 'NO. 0218', photo: 1}; };
  /* the barcode is only the look of one: seeded by the serial, so the same slip always prints the same 46 bars */
  function buildBars(serial) { let s = 77; for (let i = 0; i < (serial || '').length; i++) s = (s * 31 + serial.charCodeAt(i)) & 0x7fffffff;
    const rnd = () => (s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff, W = [2, 2, 2, 4, 4, 6], out = [];
    for (let i = 0; i < 46; i++) out.push({w: W[Math.floor(rnd() * 6)], g: 2 + Math.floor(rnd() * 2) * 2}); return out; }
  /* ---- the saved picture (utils/dailysign-poster.js): the same slip laid out on a 750-wide canvas, 1 unit = 1 rpx ---- */
  const SLIP = {W: 750, DPR: 2, DESK_Y: 64, DESK_BOTTOM: 64, PAPER_X: 92, PAPER_W: 566, PAD_X: 28, PAD_TOP: 20, PAD_BOTTOM: 14, TOOTH: 12, PERIOD: 24, GAP: 16, HR: 26, DASH: 6, HEAD_H: 40,
    MICRO_H: 28, CAP_H: 30, ADDR_H: 36, BIG_H: 48, GRID_H: 38, PHOTO_H: 200, PHOTO_R: 6, PHOTO_CAP_GAP: 8, POEM_LH: 50, POEM_PAD_X: 18, POEM_PAD_T: 12, POEM_PAD_B: 10, POEM_R: 16, POEM_GAP: 12, BAR_H: 36, BAR_T: 2, BAR_W_PCT: .82};
  const F_UI = '-apple-system, "PingFang SC", "Helvetica Neue", sans-serif', F_NUM = '"SF Mono", "DIN Alternate", ui-monospace, Menlo, Consolas, monospace', F_SERIF = '"Noto Serif SC", "Songti SC", serif';
  const FONT = {title: '600 28px ' + F_UI, date: '400 24px ' + F_NUM, k: '400 20px ' + F_UI, addr: '700 28px ' + F_UI, big: '700 44px ' + F_UI, sm: '400 22px ' + F_NUM, v: '600 28px ' + F_UI, poem: '600 28px ' + F_SERIF};
  const CONTENT_X = SLIP.PAPER_X + SLIP.PAD_X, CONTENT_W = SLIP.PAPER_W - SLIP.PAD_X * 2;
  /* character by character, so the joined lines are the original text exactly (an address must not lose a character) */
  function wrapText(text, maxW, font, measure) { const s = text == null ? '' : String(text); if (!s.trim()) return []; if (!(maxW > 0)) return [s]; const out = []; let line = '';
    for (const ch of s) { if (line && measure(line + ch, font) > maxW) { out.push(line); line = ch; } else line += ch; } if (line) out.push(line); return out; }
  function buildSignPoster(d, measure, hasPhoto) {
    const blocks = []; let cy = SLIP.DESK_Y + SLIP.PAD_TOP; const add = b => { b.y = cy; cy += b.h; blocks.push(b); return b; };
    const hr = () => { const last = blocks[blocks.length - 1]; if (last && last.type === 'hr') return last; return add({type: 'hr', h: SLIP.HR, x: CONTENT_X, w: CONTENT_W}); };
    add({type: 'head', h: SLIP.HEAD_H, x: CONTENT_X, w: CONTENT_W, title: '今日城市签', date: String(d.dateLabel || '')}); hr();
    const address = String(d.address || ''), serialLabel = String(d.serialLabel || '');
    const rightW = Math.max(measure('签号', FONT.k), measure(serialLabel, FONT.big), measure('你是第几位', FONT.sm)), addrMaxW = Math.max(120, CONTENT_W - SLIP.GAP - rightW), addrLines = wrapText(address, addrMaxW, FONT.addr, measure);
    const leftH = (addrLines.length ? SLIP.MICRO_H + 2 : 0) + addrLines.length * SLIP.ADDR_H + (address || addrLines.length ? 4 : 0) + SLIP.CAP_H, rightH = SLIP.MICRO_H + 2 + SLIP.BIG_H + 4 + SLIP.CAP_H;
    add({type: 'od', h: Math.max(leftH, rightH), x: CONTENT_X, w: CONTENT_W, leftH, rightH, pickLabel: '出发', addrLines, addrLineH: SLIP.ADDR_H, time: String(d.timeLabel || ''), serialLabel, serialCaption: '你是第几位'}); hr();
    const cells = [{k: '留签人', v: String(d.signer || '') || '这一站的发起人'}, {k: '留于', v: String(d.leftAt || '') || '这一站开场'}], colW = (CONTENT_W - SLIP.GAP) / 2; let cellLines = 1;
    cells.forEach(c => { c.lines = wrapText(c.v, colW, FONT.v, measure); cellLines = Math.max(cellLines, c.lines.length || 1); });
    add({type: 'grid', h: SLIP.MICRO_H + 4 + cellLines * SLIP.GRID_H, x: CONTENT_X, w: CONTENT_W, colW, cells});
    if (hasPhoto) { hr(); add({type: 'photo', h: SLIP.PHOTO_H + SLIP.PHOTO_CAP_GAP + SLIP.MICRO_H, x: CONTENT_X, w: CONTENT_W, imgH: SLIP.PHOTO_H, radius: SLIP.PHOTO_R, captionL: (String(d.signer || '') || 'TA') + ' 拍的', captionR: String(d.leftAt || '')}); }
    hr();
    const lines = []; (Array.isArray(d.lines) ? d.lines : []).forEach(one => wrapText(one, CONTENT_W - SLIP.POEM_PAD_X * 2, FONT.poem, measure).forEach(p => lines.push(p)));
    const boxH = SLIP.POEM_PAD_T + (lines.length || 1) * SLIP.POEM_LH + SLIP.POEM_PAD_B;
    add({type: 'poem', h: SLIP.MICRO_H + SLIP.POEM_GAP + boxH, x: CONTENT_X, w: CONTENT_W, k: '留给你的一句', lines, lineH: SLIP.POEM_LH, boxH, boxY: cy + SLIP.MICRO_H + SLIP.POEM_GAP}); hr();
    const bars = d.bars && d.bars.length ? d.bars : buildBars(d.serialLabel), maxW = Math.round(CONTENT_W * SLIP.BAR_W_PCT); let natural = 0; bars.forEach(b => { natural += b.w + b.g; });
    const scale = natural > maxW ? maxW / natural : 1, drawW = natural - (bars.length ? bars[bars.length - 1].g : 0);
    add({type: 'barcode', h: SLIP.BAR_H + SLIP.BAR_T, x: CONTENT_X, w: CONTENT_W, bars, scale, barH: SLIP.BAR_H, x0: CONTENT_X + (CONTENT_W - drawW * scale) / 2});
    const paperY = SLIP.DESK_Y, paperH = (cy + SLIP.PAD_BOTTOM) - paperY;
    return {w: SLIP.W, h: paperY + paperH + SLIP.DESK_BOTTOM, dpr: SLIP.DPR, paper: {x: SLIP.PAPER_X, y: paperY, w: SLIP.PAPER_W, h: paperH, tooth: SLIP.TOOTH, period: SLIP.PERIOD}, blocks};
  }
  function roundRect(g, x, y, w, hh, r) { const rr = Math.max(0, Math.min(r, w / 2, hh / 2)); g.beginPath(); g.moveTo(x + rr, y); g.lineTo(x + w - rr, y); g.arcTo(x + w, y, x + w, y + rr, rr); g.lineTo(x + w, y + hh - rr); g.arcTo(x + w, y + hh, x + w - rr, y + hh, rr); g.lineTo(x + rr, y + hh); g.arcTo(x, y + hh, x, y + hh - rr, rr); g.lineTo(x, y + rr); g.arcTo(x, y, x + rr, y, rr); g.closePath(); }
  function drawSignPoster(d, c, photo) {
    const cv = document.createElement('canvas'), g = cv.getContext('2d'); if (!g) return null;
    const p = buildSignPoster(d, (t, font) => { g.font = font; return g.measureText(String(t)).width; }, !!photo);
    cv.width = p.w * p.dpr; cv.height = p.h * p.dpr; g.scale(p.dpr, p.dpr); g.textBaseline = 'middle'; g.textAlign = 'left';
    g.fillStyle = c.desk; g.fillRect(0, 0, p.w, p.h);
    /* the paper: torn teeth top and bottom, and its shadow on the desk */
    const pp = p.paper, bottom = pp.y + pp.h - pp.tooth; g.save(); g.shadowColor = 'rgba(0,0,0,.3)'; g.shadowBlur = 44; g.shadowOffsetY = 20; g.fillStyle = c.paper; g.beginPath(); g.moveTo(pp.x, pp.y + pp.tooth);
    for (let x = pp.x; x < pp.x + pp.w - .5; x += pp.period) { g.lineTo(Math.min(x + pp.period / 2, pp.x + pp.w), pp.y); g.lineTo(Math.min(x + pp.period, pp.x + pp.w), pp.y + pp.tooth); }
    g.lineTo(pp.x + pp.w, bottom); for (let x = pp.x + pp.w; x > pp.x + .5; x -= pp.period) { g.lineTo(Math.max(x - pp.period / 2, pp.x), pp.y + pp.h); g.lineTo(Math.max(x - pp.period, pp.x), bottom); }
    g.closePath(); g.fill(); g.restore();
    const t = (text, x, y, font, color, align) => { const s = text == null ? '' : String(text); if (!s) return; g.font = font; g.fillStyle = color; g.textAlign = align || 'left'; g.fillText(s, x, y); g.textAlign = 'left'; };
    p.blocks.forEach(b => {
      if (b.type === 'head') { t(b.title, b.x, b.y + b.h / 2, FONT.title, c.ink); t(b.date, b.x + b.w, b.y + b.h / 2, FONT.date, c.ink2, 'right'); }
      else if (b.type === 'hr') { g.strokeStyle = c.rule; g.lineWidth = 2; const y = b.y + b.h / 2; for (let x = b.x; x < b.x + b.w; x += SLIP.DASH * 2) { g.beginPath(); g.moveTo(x, y); g.lineTo(Math.min(x + SLIP.DASH, b.x + b.w), y); g.stroke(); } }
      else if (b.type === 'od') { const lt = b.y + (b.h - b.leftH) / 2, rt = b.y + (b.h - b.rightH) / 2, addrY = lt + (b.addrLines.length ? SLIP.MICRO_H + 2 : 0), rx = b.x + b.w;
        t(b.pickLabel, b.x, lt + SLIP.MICRO_H / 2, FONT.k, c.faint); b.addrLines.forEach((l, i) => t(l, b.x, addrY + b.addrLineH * (i + .5), FONT.addr, c.ink));
        t(b.time, b.x, addrY + b.addrLines.length * b.addrLineH + 4 + SLIP.CAP_H / 2, FONT.sm, c.ink2);
        t('签号', rx, rt + SLIP.MICRO_H / 2, FONT.k, c.faint, 'right'); t(b.serialLabel, rx, rt + SLIP.MICRO_H + 2 + SLIP.BIG_H / 2, FONT.big, c.ink, 'right'); t(b.serialCaption, rx, rt + SLIP.MICRO_H + 2 + SLIP.BIG_H + 4 + SLIP.CAP_H / 2, FONT.sm, c.ink2, 'right'); }
      else if (b.type === 'grid') b.cells.forEach((cell, i) => { const x = b.x + i * (b.colW + SLIP.GAP); t(cell.k, x, b.y + SLIP.MICRO_H / 2, FONT.k, c.faint); cell.lines.forEach((l, j) => t(l, x, b.y + SLIP.MICRO_H + 4 + SLIP.GRID_H * (j + .5), FONT.v, c.ink)); });
      else if (b.type === 'photo' && photo) { const iw = photo.naturalWidth || b.w, ih = photo.naturalHeight || b.imgH, ir = Math.max(b.w / iw, b.imgH / ih), sw = b.w / ir, sh = b.imgH / ir;   /* aspectFill */
        g.save(); roundRect(g, b.x, b.y, b.w, b.imgH, b.radius); g.clip(); g.drawImage(photo, (iw - sw) / 2, (ih - sh) / 2, sw, sh, b.x, b.y, b.w, b.imgH); g.restore();
        const y = b.y + b.imgH + SLIP.PHOTO_CAP_GAP + SLIP.MICRO_H / 2; t(b.captionL, b.x, y, FONT.k, c.faint); t(b.captionR, b.x + b.w, y, FONT.k, c.faint, 'right'); }
      else if (b.type === 'poem') { t(b.k, b.x, b.y + SLIP.MICRO_H / 2, FONT.k, c.faint); g.fillStyle = c.poemBg; roundRect(g, b.x, b.boxY, b.w, b.boxH, SLIP.POEM_R); g.fill(); b.lines.forEach((l, i) => t(l, b.x + SLIP.POEM_PAD_X, b.boxY + SLIP.POEM_PAD_T + b.lineH * (i + .5), FONT.poem, c.ink)); }
      else if (b.type === 'barcode') { g.fillStyle = c.ink; let x = b.x0; b.bars.forEach(bar => { g.fillRect(x, b.y + SLIP.BAR_T, bar.w * b.scale, b.barH); x += (bar.w + bar.g) * b.scale; }); }
    });
    return cv;
  }

  KIT.dailySign = function (box, d, api) {
    const now = new Date(), timeLabel = pad2(now.getHours()) + ':' + pad2(now.getMinutes()), bars = buildBars(d.serialLabel);
    const HINT = {print: '出票中', pull: '按住小票，往下拉', scratch: '刮开今日签文'}, TEAR_PX = 80, DRAG_DAMP = .7, ROT_MAX = 9, PRINT_MS = 1500, MAX_Y = 74;
    let printing = false, printed = false, torn = false, unlocked = false, claimed = false, drag = null, saving = false, tok = 0, hasPhoto = d.photo != null;
    const hint = h('span'), stub = h('i', {class: 'mg-ds__stub', hidden: true});
    const alt = h('button', {class: 'mg-ds__alt', text: '撕不下来？点这里', 'aria-label': '直接撕下小票', hidden: true, onclick: () => { if (torn || !printed || printing) return; drag = null; tear(0); }});
    const lock = h('div', {class: 'mg-ds__lock', 'aria-hidden': 'true'}, h('span', {text: '先撕下来'}));
    /* the line is under a scratch layer; until the slip is torn off, the layer hands the touch to the pull instead */
    const scr = scratch(h('div', {class: 'mg-ds__poem'}, (d.lines || []).map(t => h('div', {text: t}))), {label: '留给你的一句', onReveal: () => { unlocked = true; sync(''); }});
    const photo = hasPhoto ? h('img', {class: 'mg-ds__photo', src: PIC(d.photo), alt: '上一个人拍的照片', onerror: () => { hasPhoto = false; pblock.forEach(x => x.remove()); }}) : null;
    const hr = () => h('div', {class: 'mg-ds__hr'});
    const pblock = hasPhoto ? [hr(), photo, h('div', {class: 'mg-ds__pk'}, h('span', {text: (d.signer || 'TA') + ' 拍的'}), h('span', {text: d.leftAt || ''}))] : [];
    const slip = h('div', {class: 'mg-ds__slip'},
      h('div', {class: 'mg-ds__row'}, h('b', {text: '今日城市签'}), h('span', {text: d.dateLabel || ''})), hr(),
      h('div', {class: 'mg-ds__od'}, h('div', {}, h('span', {class: 'mg-ds__k', text: '出发'}), d.address ? h('span', {class: 'mg-ds__addr', text: d.address}) : null, h('span', {class: 'mg-ds__sm', text: timeLabel})),
        d.serialLabel ? h('div', {}, h('span', {class: 'mg-ds__k', text: '签号'}), h('span', {class: 'mg-ds__big', text: d.serialLabel}), h('span', {class: 'mg-ds__sm', text: '你是第几位'})) : null), hr(),
      h('div', {class: 'mg-ds__grid'}, h('div', {}, h('span', {class: 'mg-ds__k', text: '留签人'}), h('span', {class: 'mg-ds__v', text: d.signer || '这一站的发起人'})), h('div', {}, h('span', {class: 'mg-ds__k', text: '留于'}), h('span', {class: 'mg-ds__v', text: d.leftAt || '这一站开场'}))),
      pblock, hr(), h('span', {class: 'mg-ds__k', text: '留给你的一句'}), h('div', {class: 'mg-ds__poemw'}, scr, lock), hr(),
      h('div', {class: 'mg-ds__bars', 'aria-hidden': 'true'}, bars.map(b => h('i', {style: {width: b.w / 2 + 'px', marginRight: b.g / 2 + 'px'}}))));
    const paper = h('div', {class: 'mg-ds__paper'}, slip), wrap = h('div', {class: 'mg-ds__wrap'}, paper), cta = h('div', {class: 'mg-ds__cta'});
    const desk = tone(h('div', {class: 'mg-ds'},
      h('div', {class: 'mg-ds__nav'}, h('b', {text: '今日城市签'}), h('span', {text: d.dateLabel || ''})),
      h('div', {class: 'mg-ds__printer', 'aria-hidden': 'true'}, ['tl', 'tr', 'bl', 'br'].map(k => h('i', {class: 'mg-ds__screw mg-ds__screw--' + k})), h('i', {class: 'mg-ds__slot'}), stub),
      wrap, h('div', {class: 'mg-ds__hint'}, hint, alt), cta));
    box.append(desk);

    const save = sbtn('保存到相册', () => { if (saving || !claimed) return; saving = true; save.disabled = true; save.textContent = '生成中…';
      const ready = !hasPhoto ? Promise.resolve(null) : new Promise(res => { if (photo.complete) return res(photo.naturalWidth ? photo : null); photo.addEventListener('load', () => res(photo), {once: true}); photo.addEventListener('error', () => res(null), {once: true}); });
      ready.then(img => { saving = false; save.disabled = false; save.textContent = '保存到相册'; const cs = getComputedStyle(desk), paperC = rgbOf(cs.color), inkC = rgbOf(cs.backgroundColor); let cv = null;
        try { cv = drawSignPoster(Object.assign({}, d, {timeLabel, bars}), {desk: mixc(inkC, inkC, 0), paper: mixc(paperC, paperC, 0), ink: mixc(inkC, inkC, 0), ink2: mixc(inkC, paperC, .32), faint: mixc(inkC, paperC, .42), rule: mixc(paperC, inkC, .2), poemBg: mixc(paperC, inkC, .06)}, img); } catch (e) { cv = null; }
        if (!cv) return toast('签卡生成失败，再试一次'); cv.className = 'mg-poster__cv'; cv.setAttribute('role', 'img'); cv.setAttribute('aria-label', '今日城市签的签图');
        popup('签图', (panel, close) => panel.append(cv, h('div', {class: 'mg-demo', text: '演示：小程序里这张签图会直接存进相册'}), sbtn('收起', close, 'w')), 'mg-poster'); }); }, 'w');
    /* the line must be revealed before the slip can be kept; once kept, the picture can be saved */
    function sync(hintText) { if (hintText != null) hint.textContent = hintText; alt.hidden = !(printed && !printing && !torn);
      cta.replaceChildren(); if (!torn) return; if (claimed) cta.append(save); else if (unlocked) cta.append(sbtn('收下这张签', accept, 'pri w')); }
    function accept() { if (claimed || !unlocked) return; vibrate(20); claimed = true; sync(''); api.ok(d.okText || '', '今日城市签' + (d.serialLabel ? ' · ' + d.serialLabel : ''), true); }
    const setT = (y, rot) => { paper.style.transform = `translateY(${y.toFixed(1)}px) rotate(${rot.toFixed(1)}deg)`; };
    function landed() { torn = true; paper.style.transform = ''; paper.classList.remove('is-drag'); paper.classList.add('is-printed', 'is-torn'); wrap.classList.add('is-torn'); stub.hidden = false; lock.remove(); sync(unlocked ? '' : HINT.scratch); }
    /* torn: the slip drops a little further with a flick, then settles in the hand */
    function tear(fromY) { vibrate(20); tok++; paper.classList.remove('is-drag'); setT(Math.min(fromY + 54, MAX_Y + 34), -6); setTimeout(landed, 280); }
    /* not far enough: it is still attached, so it springs back into the slot */
    function back(y, rot) { const my = ++tok; if (rm() || typeof spring2 !== 'function') { paper.style.transform = ''; paper.classList.remove('is-drag'); return; }
      spring2({x: y, y: rot}, {x: 0, y: 0}, 260, 17, q => { if (my === tok) setT(q.x, q.y); }).then(() => { if (my === tok) { paper.style.transform = ''; paper.classList.remove('is-drag'); } }); }
    paper.addEventListener('pointerdown', e => { if (torn || !printed || printing || drag) return; tok++; drag = {x0: e.clientX, y0: e.clientY, dy: 0, y: 0, rot: 0, id: e.pointerId, k: fitOf(paper)}; try { paper.setPointerCapture(e.pointerId); } catch (x) {} paper.classList.add('is-drag'); });
    paper.addEventListener('pointermove', e => { const dd = drag; if (!dd || e.pointerId !== dd.id) return; dd.dy = Math.max(0, (e.clientY - dd.y0) / dd.k);   /* still attached to the machine: the hand moves 1, the paper moves 0.7, and it skews with the grip */
      dd.rot = clamp((e.clientX - dd.x0) / dd.k / 40 + dd.dy * .03, -ROT_MAX, ROT_MAX); dd.y = Math.min(MAX_Y, dd.dy * DRAG_DAMP); setT(dd.y, dd.rot); });
    const dragEnd = e => { const dd = drag; if (!dd || (e.pointerId != null && e.pointerId !== dd.id)) return; drag = null; if (dd.dy >= TEAR_PX) return tear(dd.y); back(dd.y, dd.rot); };
    paper.addEventListener('pointerup', dragEnd); paper.addEventListener('pointercancel', dragEnd);
    /* Reduce Motion: no feed animation and no pull — it is simply a torn-off slip */
    if (rm()) landed();
    else { hint.textContent = HINT.print; setTimeout(() => { printing = printed = true; paper.classList.add('is-printing', 'is-printed'); setTimeout(() => { printing = false; paper.classList.remove('is-printing'); if (!torn) sync(HINT.pull); }, PRINT_MS); }, 40); }
  };

  /* ================= 时间轴对照 · compare ================= */
  KIT_LABEL.compare = '时间轴对照'; KIT_GROUPS[1][1].push('compare');
  DEMO.compare = () => ({title: '阿婆和唱片店老板各讲了一遍昨晚的事，把两边对不上的条目标出来', tries: 3, answer: ['l2', 'r2'],
    left: {label: '阿婆的说法', items: [{id: 'l1', time: '19:00', text: '收摊，把竹匾搬回灶披间'}, {id: 'l2', time: '21:00', text: '看见唱片店里还亮着灯'}, {id: 'l3', time: '21:40', text: '听见有人跑过弄堂口'}]},
    right: {label: '唱片店老板的说法', items: [{id: 'r1', time: '19:00', text: '阿婆收摊，隔着门打了招呼'}, {id: 'r2', time: '21:00', text: '我早已熄灯，锁门走了'}, {id: 'r3', time: '21:40', text: '末班电车进站，街上很吵'}]}});
  KIT.compare = function (box, d, api) {
    const sides = [['left', d.left], ['right', d.right]].map(([key, s]) => ({key, label: (s && s.label) || '', rows: ((s && s.items) || []).map((it, i) => ({id: it.id || key + i, time: it.time || '', text: it.text || '', marked: false}))}));
    const all = sides.reduce((a, s) => a.concat(s.rows), []), want = (d.answer || []).slice().sort().join('|'); let verdict = '', attempts = 0, finished = false; const max = d.tries || 0;
    const root = h('div', {class: 'mg-cp'}), fb = h('div', {class: 'mg-fb', 'aria-live': 'polite', hidden: true}), foot = h('div', {class: 'acts'});
    /* only the overall verdict comes back, so a miss marks no row red; a pass turns the marked rows green */
    const paint = () => { all.forEach(r => { r.el.className = 'mg-cp__row' + (r.marked ? (verdict === 'ok' ? ' is-right' : ' is-pick') : ''); r.el.setAttribute('aria-checked', r.marked ? 'true' : 'false'); });
      fb.hidden = !verdict; fb.className = 'mg-fb ' + (verdict === 'ok' ? 'is-ok' : 'is-no'); fb.textContent = verdict === 'ok' ? '全标对了' : finished ? '次数用完了，这次不扣生命' : '还没标对，再对照一遍';
      go.disabled = !all.some(r => r.marked); root.classList.toggle('is-lock', verdict === 'ok' || finished); };
    sides.forEach(s => { if (s.label) root.append(h('div', {class: 'mg-cp__side', text: s.label}));
      root.append(h('div', {class: 'mg-cp__list'}, s.rows.map(r => (r.el = h('button', {class: 'mg-cp__row', role: 'checkbox', 'aria-checked': 'false', 'aria-label': r.time + ' ' + r.text, onclick: () => { if (verdict === 'ok' || finished) return; vibrate(8); r.marked = !r.marked; verdict = ''; paint(); }}, h('b', {text: r.time}), h('span', {text: r.text})))))); });
    const go = sbtn('就标这些', () => { const marked = all.filter(r => r.marked).map(r => r.id); if (!marked.length || verdict === 'ok' || finished) return; vibrate(20); attempts++;
      if (marked.slice().sort().join('|') === want) { verdict = 'ok'; paint(); foot.remove(); api.ok('', '时间轴对照 · 全标对了', true); return; }
      verdict = 'no'; finished = max > 0 && attempts >= max; paint(); d.onBad && d.onBad(); badQuiet(box, api);
      if (finished) foot.replaceChildren(sbtn('继续', () => api.done('时间轴对照 · 未通过'), 'pri w')); }, 'pri w', true);
    go.setAttribute('aria-label', '提交标出的条目'); foot.append(go); root.append(fb); box.append(root, foot); paint();
  };

  /* ================= 作品命名 · diyname ================= */
  KIT_LABEL.diyname = '作品命名'; KIT_GROUPS[2][1].push('diyname');
  DEMO.diyname = () => ({title: '给刚拍下的这扇老门起个名字', eyebrow: '你的作品', photo: 2, suggestions: ['梧桐来信', '弄堂三点钟', '永嘉路的风'], maxLength: 16, cta: '提交作品'});
  KIT.diyname = function (box, d, api) {
    kicker(box, d.eyebrow || '你的作品'); const tt = box.querySelector('.gk__t'), title = tt ? tt.textContent : (d.title || ''); if (tt) tt.remove();   /* in the original the title sits beside the photo */
    const inp = h('input', {class: 'mg-dn__in', placeholder: '给它起个名字', maxlength: d.maxLength || 16, enterkeyhint: 'done', 'aria-label': '作品名字'});
    const go = sbtn(d.cta || '提交作品', () => { const v = inp.value.trim(); if (!v || inp.disabled) return; vibrate(15); inp.disabled = true; chips.classList.add('is-lock'); foot.remove(); api.ok('这件作品有名字了：「' + v + '」', '作品命名 · ' + v, true); }, 'pri w', true);
    const sync = () => { go.disabled = !inp.value.trim(); };
    inp.addEventListener('input', sync); inp.addEventListener('keydown', e => { if (e.key === 'Enter') go.click(); });
    const chips = h('div', {class: 'mg-dn__chips'}, (d.suggestions || []).map(n => h('button', {class: 'mg-dn__chip', 'aria-label': '用备选名 ' + n, text: '「' + n + '」', onclick: () => { if (inp.disabled) return; inp.value = n; sync(); }})));
    const foot = h('div', {class: 'acts'}, go);
    box.append(h('div', {class: 'mg-dn'}, h('div', {class: 'mg-dn__top'}, h('div', {class: 'mg-dn__shot'}, d.photo != null ? h('img', {src: PIC(d.photo), alt: '你刚拍下的作品', onerror: e => e.currentTarget.remove()}) : null), h('div', {class: 'mg-dn__title', text: title})),
      d.photo != null ? h('div', {class: 'mg-demo mg-demo--l', text: '演示：这里放你上一步拍下的那张照片'}) : null,
      inp, (d.suggestions || []).length ? h('div', {class: 'mg-dn__sub', text: '猫向导递来几个备选：'}) : null, chips), foot);
  };

  /* ================= 沉默点单 · silentorder ================= */
  KIT_LABEL.silentorder = '沉默点单'; KIT_GROUPS[3][1].push('silentorder');
  DEMO.silentorder = () => ({title: '一个字都不许说，点到一杯桂花拿铁', eyebrow: '沉默点单 · 店员见证制', rule: '只能用手势和表情。店员猜中你要的那一杯，就请 TA 扫下面的见证码。', code: 'YJL-0218'});
  /* a stand-in for the witness code the server issues: the look of a QR code, seeded by the demo code — not scannable */
  function fakeQR(code) { let s = 7; for (const ch of String(code || '')) s = (s * 31 + ch.charCodeAt(0)) >>> 0; const r = rng(s), N = 25, corner = (x, y, n) => (x < n && y < n) || (x >= N - n && y < n) || (x < n && y >= N - n); let p = '';
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { let on;
      if (corner(x, y, 7)) { const fx = x < 7 ? x : x - (N - 7), fy = y < 7 ? y : y - (N - 7), m = Math.max(Math.abs(fx - 3), Math.abs(fy - 3)); on = m !== 2; }
      else if (corner(x, y, 8)) on = false; else on = r() < .48;
      if (on) p += `M${x} ${y}h1v1h-1z`; }
    const el = h('span', {class: 'mg-so__code', role: 'img', 'aria-label': '见证码，请店员扫描'}); el.innerHTML = `<svg viewBox="0 0 ${N} ${N}" shape-rendering="crispEdges"><path d="${p}" fill="currentColor"/></svg>`; return el; }
  KIT.silentorder = function (box, d, api) {
    kicker(box, d.eyebrow || '沉默点单 · 店员见证制'); let t0 = Date.now() - (d.elapsedSeconds > 0 ? Math.floor(d.elapsedSeconds) : 0) * 1000, timer = 0, ended = false;
    const fmt = s => pad2(Math.floor(s / 60)) + ':' + pad2(s % 60), elapsed = () => Math.max(0, Math.floor((Date.now() - t0) / 1000));
    const clock = h('span', {text: '已表演 ' + fmt(elapsed())}), qr = tone(h('div', {class: 'mg-so__qr'}, fakeQR(d.code)));
    const stop = () => { clearInterval(timer); timer = 0; };
    /* the clock only keeps the performer company — it counts up from wall time and judges nothing */
    timer = setInterval(() => { if (!box.isConnected) return stop(); clock.textContent = '已表演 ' + fmt(elapsed()); }, 1000);
    const foot = h('div', {class: 'mg-so__foot'}, h('div', {class: 'mg-so__timer'}, ico('clock'), clock),
      h('button', {class: 'mg-so__giveup', 'aria-label': '认输说话，结束本次沉默点单', onclick: () => { if (ended) return; ended = true; const s = elapsed(); stop(); vibrate(20); qr.classList.add('is-off'); demo.remove();
        foot.replaceWith(h('div', {class: 'mg-so__over', text: '你开口了，这一轮沉默点单到此为止 · 已表演 ' + fmt(s)}), h('div', {class: 'acts'}, sbtn('继续', () => api.done('沉默点单 · 认输说话'), 'pri w'))); }}, h('span', {text: '认输说话'}), ico('arrow')));
    const demo = h('div', {class: 'mg-so__demo'}, h('div', {class: 'mg-demo', text: '演示：这不是能扫的码。真机上由店员用微信扫码见证，这里用下面的按钮代替'}),
      sbtn('演示 · 店员扫到了', () => { if (ended) return; ended = true; const s = elapsed(); stop(); demo.remove(); foot.querySelector('.mg-so__giveup').remove(); api.ok('店员猜中了，见证完成 · 表演了 ' + fmt(s), '沉默点单 · ' + fmt(s), true); }, 'w'));
    box.append(h('div', {class: 'mg-so'}, d.rule ? h('div', {class: 'mg-so__desc', text: d.rule}) : null, qr, h('div', {class: 'mg-so__cap', text: '见证码 · 店员猜中后扫这里'}), foot, demo));
  };

  /* ================= 跨日慢任务 · slowtask ================= */
  KIT_LABEL.slowtask = '跨日慢任务'; KIT_GROUPS[2][1].push('slowtask');
  DEMO.slowtask = () => ({title: '在窗台上放一片梧桐叶，过一夜再来看它', eyebrow: '慢一点 · 跨日任务', startHint: '现在开个头，剩下的交给时间。', startLabel: '就这么定了',
    waitHint: '叶子要过一夜才会卷边，不用守着它。', waitCta: '明天再来', unlockLabel: '看看留下了什么', unlockText: '叶子卷了边，叶脉比昨天清楚。旁边还多了一片——看来不止你一个人来过。', days: 1});
  KIT.slowtask = function (box, d, api) {
    kicker(box, d.eyebrow || '慢一点 · 跨日任务'); let started = !!d.started, claimed = !!d.claimed, daysLeft = d.daysLeft != null ? d.daysLeft : (d.days || 1);
    const body = h('div', {class: 'mg-sl'}), foot = h('div', {class: 'acts mg-sl__acts'}); box.append(body, foot);
    /* three states — not started / waiting / ready — then the find, which is scratched open rather than simply shown */
    function paint() { body.replaceChildren(); foot.replaceChildren(); foot.hidden = false;
      if (!started) { body.append(h('div', {class: 'mg-sl__intro', text: d.startHint || '现在开个头，剩下的交给时间。'})); foot.append(sbtn(d.startLabel || '就这么定了', () => { started = true; paint(); }, 'pri w')); }
      else if (!claimed && daysLeft > 0) { body.append(h('div', {class: 'mg-sl__wait'}, h('div', {class: 'mg-sl__moon'}, ico('clock')), h('div', {class: 'mg-sl__days', text: '还有 ' + daysLeft + ' 天'}), d.waitHint ? h('div', {class: 'mg-sl__hint', text: d.waitHint}) : null));
        foot.append(sbtn(d.waitCta || '明天再来', null, 'w', true)); body.append(h('button', {class: 'mg-demo mg-demo--btn', text: '演示：点这里，直接过一天', onclick: () => { daysLeft = Math.max(0, daysLeft - 1); paint(); }})); }
      else if (!claimed) { body.append(h('div', {class: 'mg-sl__ready', text: '已经准备好了，领取后揭示今天的发现。'})); foot.append(sbtn(d.unlockLabel || '看看留下了什么', () => { vibrate(20); claimed = true; paint(); }, 'pri w')); }
      else { foot.hidden = true; body.append(h('div', {class: 'mg-sl__done'}, scratch(h('div', {class: 'mg-sl__unlock', text: d.unlockText || ''}), {label: '今日进度', threshold: .4, onReveal: () => api.ok('', '跨日慢任务 · 已揭示', true)}))); } }
    paint();
  };
})();
