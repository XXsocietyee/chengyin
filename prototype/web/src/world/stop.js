/* ===== Stops: a bottom sheet rises once when the story reaches a stop; afterwards a card stays in the flow ===== */
function sheet(build, opt) {
  const o = opt || {};
  const w = h('div', {class: 'shw'}); const s = h('div', {class: 'sh' + (o.cls ? ' ' + o.cls : '')}); const body = h('div', {class: 'sh__b'});
  s.append(h('div', {class: 'sh__g'}), body); w.append(s); ph().insertBefore(w, $('.sb', ph()));
  let closed = false;
  const api = {
    close() { if (closed) return; closed = true; w.classList.remove('on'); w.classList.add('out'); setTimeout(() => w.remove(), 380); o.onClose && o.onClose(); },
    view(fn) { const old = body.firstChild; const hh = s.offsetHeight; const v = h('div', {class: 'sh__v'}); v.close = api.close; v.view = api.view; fn(v); body.innerHTML = ''; body.append(v);
      if (old) { const nh = s.offsetHeight; s.style.height = hh + 'px'; void s.offsetHeight; s.style.height = nh + 'px'; setTimeout(() => s.style.height = '', 460); } },
  };
  w.addEventListener('click', e => { if (e.target === w && !o.modal) api.close(); });
  api.view(build); setTimeout(() => w.classList.add('on'), 30);
  return api;
}
const shTop = (k, v, x) => h('div', {class: 'sh__top'}, h('div', {class: 'sh__k', text: k}), x === false ? null : h('button', {class: 'sh__x', 'aria-label': '关闭', onclick: () => v.close()}, icon('close')));
const okMark = () => { const d = h('div', {class: 'okm'}); d.innerHTML = '<svg viewBox="0 0 56 56"><circle cx="28" cy="28" r="26"/><path d="M17 29l7 7 15-16"/></svg>'; return d; };
const sbtn = (t, on, cls, dis) => { const b = h('button', {class: 'sbtn2 ' + (cls || ''), onclick: on, text: t}); if (dis) b.disabled = true; return b; };

/* the stop, inline in the story: map strip (bottom blurred into the text) + where to go; tap = open the sheet */
function nextCard(st) {
  const L = () => cityLayout(S.g);
  const map = flatCanvas(330, 150, (ctx, W, H) => { if (!S) return; const l = L(); const here = st.i === S.si; const p = here ? playerPos(l, S._readP || 0) : l.stopPts[st.i]; const vw = legView(l, st.i, st.i + 1, W, H + 60, 200); vw.y += 18;
    drawFlat(ctx, W, H, l, S.mapKind, vw, {leg: [here ? lerp(routeDist(l, st.i), routeDist(l, st.i + 1), clamp(S._readP || 0, 0, .96)) : routeDist(l, st.i), routeDist(l, st.i + 1)], next: st.i + 1, player: here ? p : null}); });
  const pb = h('div', {class: 'nx__pb'}); [1, 2, 4, 8].forEach((b, i) => pb.append(h('i', {style: {backdropFilter: `blur(${b}px)`, webkitBackdropFilter: `blur(${b}px)`, maskImage: `linear-gradient(transparent ${i * 25}%,#000 ${i * 25 + 25}%)`, webkitMaskImage: `linear-gradient(transparent ${i * 25}%,#000 ${i * 25 + 25}%)`}})));
  const el = h('div', {class: 'nx', 'data-i': st.i, role: 'button', tabindex: '0'},
    h('div', {class: 'nx__map', onclick: e => { e.stopPropagation(); mapPopup(); }}, map, pb, h('span', {class: 'nx__open'}, icon('map'), '地图')),
    h('div', {class: 'nx__b'}, h('div', {class: 'nx__k'}), h('div', {class: 'nx__t', text: st.n.name}), h('div', {class: 'nx__a'}), h('div', {class: 'nx__r'})));
  /* tap = you are here, start this stop right in the story; directions are a separate, explicit link */
  el.addEventListener('click', () => { if (st.done) return toast(st.n.name + ' · ' + (st.result || '已完成')); if (el.classList.contains('playing')) return; openStop(st, null, true); });
  el._st = st; el._paint = () => paintCard(el, st); el._paint(); return el;
}
function paintCard(el, st) {
  el.classList.toggle('done', !!st.done);
  el.querySelector('.nx__k').textContent = st.done ? '第 ' + (st.i + 1) + ' 站 · 已完成' : '下一站 · 第 ' + (st.i + 1) + ' 站 · 步行约 ' + st.min + ' 分钟';
  el.querySelector('.nx__a').textContent = st.done ? '' : st.n.addr;
  const r = el.querySelector('.nx__r'); r.innerHTML = '';
  if (st.done) r.append(h('i', {class: 'nx__ok', text: '✓'}), st.result || '已完成');
  else r.append(h('span', {class: 'nx__go', text: '到了，开始'}), h('button', {class: 'nx__how', text: '怎么走', onclick: e => { e.stopPropagation(); openStop(st); }}));
}

/* the sheet for one stop: arrive → challenge → done */
function openStop(st, after, arrived) {
  if (st.done || S._sheetOpen) return; S._sheetOpen = true;
  const cb = () => { S._sheetOpen = false; S.resolve && S.resolve(st); after && after(); };
  const k = st.n.kit;
  sheet(v => {
    if (arrived) return challenge(v, st, cb);
    v.append(shTop('第 ' + (st.i + 1) + ' 站 · 就在前方', v), h('h2', {text: st.n.name}), h('div', {class: 'sub', text: st.n.addr}));
    if (st.n.story) v.append(h('p', {text: st.n.story.split('\n\n')[0]}));
    const alt = h('div', {class: 'sh__alt'});
    if (P.app) alt.append(h('button', {class: 'lnk', text: '锁屏走过去', onclick: () => { v.close(); lockWalk(st, () => openStop(st, after, true)); }}), h('button', {class: 'lnk', text: 'AR 箭头', onclick: () => arTurn(st)}));
    else alt.append(h('button', {class: 'lnk', text: '腾讯地图导航', onclick: () => mpHandoff(st)}), h('button', {class: 'lnk', text: '到达时提醒我', onclick: () => { v.close(); mpSubscribe(st, () => openStop(st, after, true)); }}));
    alt.append(h('button', {class: 'lnk', text: '扫码到达', onclick: () => { v.close(); toast('（演示）扫到了这一站的二维码'); setTimeout(() => openStop(st, after, true), 400); }}));
    v.append(alt, h('div', {class: 'acts'}, sbtn('还在路上', () => v.close(), 'sec'), sbtn('我到了', () => v.view(x => challenge(x, st, cb)), 'pri')));
  }, {onClose: () => { S._sheetOpen = false; }});
}
function arrive(st, after) { openStop(st, after, true); }
function challenge(v, st, cb) { const t = st.n.kit.type; (t === 'qa' ? qaView : t === 'photo' ? photoView : branchView)(v, st, cb); }
function hintLink(st, box) { const hs = st.n.hints || []; if (!hs.length) return null; return h('button', {class: 'lnk', text: '要个提示', onclick: e => { const lv = st.hintLv = Math.min((st.hintLv || 0) + 1, hs.length); S.hints++; box.innerHTML = ''; box.append(h('div', {class: 'hint', text: '提示 ' + lv + '/' + hs.length + '　' + hs[lv - 1].text})); if (lv >= hs.length) e.target.remove(); }}); }
function optionList(opts, onPick) { const list = h('div', {class: 'opts'}); opts.forEach((o, i) => list.append(h('button', {class: 'opt', onclick: () => { [...list.children].forEach((c, j) => c.classList.toggle('sel', j === i)); onPick(i); }}, h('i'), o.t))); return list; }
function qaView(v, st, cb) {
  const k = st.n.kit; let pick = -1; const hb = h('div'), fb = h('div');
  v.append(shTop('问题 · ' + st.n.name, v), h('h2', {text: k.title}), k.lead ? h('div', {class: 'sub', text: k.lead}) : null);
  if (k.audio) { const a = new Audio(k.audio); const b = h('button', {class: 'aud', onclick: () => { if (a.paused) { a.play(); b.textContent = 'Ⅱ 暂停'; } else { a.pause(); b.textContent = '▶ 继续听'; } }, text: '▶ 听一段'}); v.append(b); }
  const go = sbtn('确认', null, 'pri w', true);
  const list = optionList(k.options, i => { pick = i; go.disabled = false; fb.innerHTML = ''; });
  go.onclick = () => { const o = k.options[pick], r = list.children[pick];
    if (o.ok) { r.classList.add('yes'); burstFrom(r); vibrate([15, 40, 25]); chime(true); if (!st.hintLv) S.right++; S.trace++; setTimeout(() => doneView(v, st, cb, '答对 · ' + o.t, o.fb), 450); }
    else { S.wrong++; r.classList.remove('sel'); r.classList.add('shake', 'no'); vibrate(60); chime(false); fb.innerHTML = ''; fb.append(h('div', {class: 'fb', text: o.fb})); go.disabled = true; pick = -1; } };
  v.append(list, fb, hb, h('div', {class: 'acts col'}, go, hintLink(st, hb)));
}
function photoView(v, st, cb) {
  const k = st.n.kit; let url = null;
  v.append(shTop('打卡 · ' + (k.cardTitle || st.n.name), v), h('h2', {text: k.title || st.n.name}), h('div', {class: 'sub', text: k.note || k.req || ''}));
  const inp = h('input', {type: 'file', accept: 'image/*', hidden: true});
  const box = h('button', {class: 'shot', onclick: () => inp.click()}, h('div', {}, icon('pin'), h('div', {text: '拍一张，或从相册选'})));
  const go = sbtn('提交', () => { S.photos.push({src: url, name: st.n.name}); S.trace++; doneView(v, st, cb, '已打卡', '照片收进了证据卡。'); }, 'pri', true);
  inp.addEventListener('change', () => { const f = inp.files && inp.files[0]; if (!f) return; url = URL.createObjectURL(f); box.innerHTML = ''; box.append(h('img', {src: url, alt: '你拍的照片'})); go.disabled = false; });
  v.append(box, inp, h('div', {class: 'acts'}, sbtn('跳过拍照', () => { S.trace++; doneView(v, st, cb, '已到达', '这次没拍也没关系，路线照常继续。'); }, 'sec'), go));
}
function branchView(v, st, cb) {
  const k = st.n.kit;
  const step = (sid, first) => { const x = k.steps[sid]; const draw = w => {
    w.append(shTop('选择 · ' + st.n.name, w, false), h('h2', {text: x.title}), h('p', {text: x.body}));
    if (x.end) { const e = S.g.chapters.find(c => c.end && c.name === x.title); if (e) S.ending = e; S.choices.push(x.label || x.title); w.append(h('div', {class: 'acts'}, sbtn('就这样', () => doneView(w, st, cb, '选择 · ' + (x.label || x.title.replace(/^结局 · /, '')), null), 'pri w'))); return; }
    let pick = -1; const go = sbtn('确认', () => step(x.opts[pick].next), 'pri w', true);
    w.append(optionList(x.opts, i => { pick = i; go.disabled = false; }), h('div', {class: 'acts'}, go)); };
    first ? draw(v) : v.view(draw); };
  step(k.start, true);
}
function doneView(v, st, cb, result, fb) {
  st.done = true; st.result = result; S.si = Math.max(S.si, st.i + 1);
  v.view(w => { w.append(shTop('第 ' + (st.i + 1) + ' 站 · 完成', w, false), okMark(), h('h2', {text: st.n.name}), st.n.pass ? h('p', {text: st.n.pass}) : null, fb ? h('div', {class: 'sub', text: fb}) : null);
    const n = S.next(); if (n && n.ci === st.ci) w.append(h('div', {class: 'sub', text: '下一站：' + n.n.name + ' · 步行约 ' + n.min + ' 分钟'}));
    w.append(h('div', {class: 'acts'}, sbtn('继续阅读', () => { w.close(); cb(); }, 'pri w'))); });
}

/* combine the perspectives (sheet): tap the clues in time order, then answer the case */
function combineKit(after) {
  const pv = S.pov; const picked = [];
  sheet(v => {
    v.append(shTop('合案 · ' + pv.title, v), h('h2', {text: pv.ask}), h('div', {class: 'sub', text: '按时间先后，依次点三条线索'}));
    const box = h('div', {class: 'clues'}); const clues = pv.order.map(id => S.clues.find(c => c.id === id) || Object.assign({}, pv.povs.find(p => p.clue.id === id).clue, {av: pv.povs.find(p => p.clue.id === id).av})).sort(() => .5 - Math.random());
    clues.forEach(c => box.append(h('button', {class: 'clue2', onclick: e => { const b = e.currentTarget; if (picked.includes(c)) return; picked.push(c); b.classList.add('on'); b.dataset.n = picked.length; chime(true);
      if (picked.length === clues.length) { if (picked.every((p, i) => p.id === pv.order[i])) setTimeout(() => v.view(ask), 500); else { vibrate(80); chime(false); toast('时间对不上，再排一次'); setTimeout(() => { picked.length = 0; box.querySelectorAll('.clue2').forEach(x => { x.classList.remove('on'); delete x.dataset.n; }); }, 600); } } }}, h('i', {text: c.av}), h('span', {text: c.time}), h('b', {text: c.t}))));
    v.append(box);
  });
  function ask(w) {
    let pick = -1; const fb = h('div');
    w.append(shTop('合案', w), h('h2', {text: pv.q.title}), h('div', {class: 'sub', text: pv.deduce}));
    const go = sbtn('确认', null, 'pri w', true); const list = optionList(pv.q.options, i => { pick = i; go.disabled = false; fb.innerHTML = ''; });
    go.onclick = () => { const o = pv.q.options[pick], r = list.children[pick]; if (o.ok) { r.classList.add('yes'); burstFrom(r); chime(true); S.caseDone = true; S.trace++; S.right++; if (S.world) S.world.trace(S.trace, S.traceMax); setTimeout(() => w.view(x => { x.append(shTop('破案', x, false), okMark(), h('h2', {text: pv.title}), h('p', {text: o.fb}), h('div', {class: 'acts'}, sbtn('继续阅读', () => { x.close(); after && after(); }, 'pri w'))); }), 450); }
      else { r.classList.add('shake', 'no'); chime(false); fb.innerHTML = ''; fb.append(h('div', {class: 'fb', text: o.fb})); go.disabled = true; } };
    w.append(list, fb, h('div', {class: 'acts'}, go));
  }
}

/* sound */
let AC = null;
function chime(ok, pan) {
  try { AC = AC || new (window.AudioContext || window.webkitAudioContext)(); const t = AC.currentTime; const notes = ok ? [523.25, 659.25, 783.99] : [311.13, 233.08];
    notes.forEach((f, i) => { const o = AC.createOscillator(), g = AC.createGain(), p = AC.createStereoPanner ? AC.createStereoPanner() : null; o.type = 'sine'; o.frequency.value = f; g.gain.setValueAtTime(0, t + i * .09); g.gain.linearRampToValueAtTime(.1, t + i * .09 + .02); g.gain.exponentialRampToValueAtTime(.001, t + i * .09 + .6);
      if (p) { p.pan.value = pan || 0; o.connect(g).connect(p).connect(AC.destination); } else o.connect(g).connect(AC.destination); o.start(t + i * .09); o.stop(t + i * .09 + .7); }); } catch (e) {}
}

/* backpack + tools (the mini-program's own entries) */
function openBag() {
  sheet(v => {
    const items = [...S.photos.map(p => ({src: p.src, t: p.name})), ...S.clues.map(c => ({t: c.t.slice(0, 10)}))];
    v.append(shTop('背包', v), h('h2', {text: '随身物品'}), h('div', {class: 'cap2'}, h('span', {text: items.length + ' 件'}), h('span', {text: '已用 ' + items.length + ' / 6 格'})));
    const g = h('div', {class: 'grid'}); for (let i = 0; i < 6; i++) { const it = items[i]; g.append(it ? (it.src ? h('div', {class: 'slot'}, h('img', {src: it.src, alt: it.t})) : h('div', {class: 'slot item', text: it.t})) : h('div', {class: 'slot'})); }
    v.append(g, h('div', {class: 'sh__h', text: '待领取'}), h('div', {class: 'sub', text: S.si ? '第 ' + S.si + ' 站的城印 · 已自动收进奖励' : '完成站点后，奖励会先放在这里'}),
      h('div', {class: 'sh__h', text: '我留下的话'}), h('div', {class: 'sub', text: S.notes.length ? S.notes.map(n => '“' + n + '”').join('  ') : '到站后可以给后来的人留一句'}),
      h('div', {class: 'acts'}, sbtn('好的', () => v.close(), 'pri w')));
  });
}
function openTools() {
  const n = S.next(), doneN = S.stops.filter(x => x.done).length;
  const rows = [['人物表', '这条线上的人', cast], ['提示', n ? n.n.name : '没有进行中的站', hintsList], ['本局线索', S.stops.filter(s => s.done).length + S.clues.length + ' 条', cluesList], ['证据卡', S.photos.length + ' 张', evidence],
    ['各站奖励', doneN + ' / ' + S.stops.length, rewards], ['背包与任务', '', openBag], ['我的游玩记录', '', record], ['设置', '动态效果 · 字号 · 语音', settings], ['回到主题列表', '', leaveConfirm]];
  sheet(v => { v.append(shTop('游玩工具', v), h('h2', {text: S.g.name})); const l = h('div', {class: 'list'});
    rows.forEach(([t, d, fn]) => l.append(h('button', {class: 'row', onclick: () => { v.close(); setTimeout(fn, 220); }}, h('div', {class: 'row__b'}, h('b', {text: t}), d ? h('small', {text: d}) : null), icon('chev'))));
    v.append(l); });
}
function listSheet(k, t, rows, empty) { sheet(v => { v.append(shTop(k, v), h('h2', {text: t})); const l = h('div', {class: 'list'}); rows.forEach(r => l.append(r)); v.append(rows.length ? l : h('div', {class: 'sub', text: empty}), h('div', {class: 'acts'}, sbtn('好的', () => v.close(), 'pri w'))); }); }
const lrow = (a, t, d, r) => h('div', {class: 'row'}, h('i', {class: 'row__i', text: a}), h('div', {class: 'row__b'}, h('b', {text: t}), d ? h('small', {text: d}) : null), r ? h('span', {class: 'row__r', text: r}) : null);
function cast() { const rows = [lrow(S.ex.char.av, S.ex.char.n, S.ex.char.d)]; if (S.pov) S.pov.povs.forEach(p => rows.push(lrow(p.av, p.name, p.role))); listSheet('人物表', '这条线上的人', rows, ''); }
function hintsList() { const s = S.next(); if (!s) return toast('没有进行中的站'); listSheet('提示 · ' + s.n.name, s.hintLv ? '已看过的提示' : '这一站还没用提示', (s.n.hints || []).slice(0, s.hintLv || 0).map((x, i) => lrow(String(i + 1), x.text)), '到站答题时，可以在题目下面要提示，一次一条。'); }
function cluesList() { listSheet('本局线索', '你已经知道的', [...S.stops.filter(s => s.done).map(s => lrow(String(s.i + 1), s.result, s.n.name)), ...S.clues.map(c => lrow(c.av, c.t, c.who + ' · ' + c.time))], '完成站点后，答案和选择会记在这里。'); }
function evidence() { sheet(v => { v.append(shTop('证据卡', v), h('h2', {text: S.photos.length + ' 张'})); const g = h('div', {class: 'grid'}); S.photos.forEach(p => g.append(h('div', {class: 'slot'}, h('img', {src: p.src, alt: p.name})))); v.append(S.photos.length ? g : h('div', {class: 'sub', text: '打卡站拍的照片会变成证据卡。'}), h('div', {class: 'acts'}, sbtn('好的', () => v.close(), 'pri w'))); }); }
function rewards() { listSheet('各站奖励', '每站完成，得一枚城印', S.stops.map(s => lrow(s.done ? '✓' : String(s.i + 1), s.n.name, null, s.done ? '已得' : '未到')), ''); }
function record() { const m = Math.max(1, Math.round((Date.now() - S.t0) / 60000)); listSheet('我的游玩记录', S.g.name, [lrow('时', '已玩 ' + m + ' 分钟'), lrow('站', '完成 ' + S.stops.filter(x => x.done).length + ' / ' + S.stops.length + ' 站'), lrow('答', '一次答对 ' + S.right + ' 题 · 答错 ' + S.wrong + ' 次'), lrow('照', '拍照 ' + S.photos.length + ' 张')], ''); }
function settings() {
  sheet(v => { v.append(shTop('设置', v), h('h2', {text: '游玩设置'}));
    const tog = (t, d, get, set) => { const b = h('button', {class: 'row'}, h('div', {class: 'row__b'}, h('b', {text: t}), h('small', {text: d})), h('i', {class: 'tg' + (get() ? ' on' : '')})); b.onclick = () => { set(!get()); b.querySelector('.tg').classList.toggle('on', get()); }; return b; };
    const l = h('div', {class: 'list'}, tog('动态效果', '章节开场与背景动画', () => !ph().classList.contains('reduced'), x => ph().classList.toggle('reduced', !x)), tog('大字号', '阅读文字放大一档', () => ph().classList.contains('big'), x => ph().classList.toggle('big', x)), tog('角色语音', S.ex.char.n + ' 开口说话', () => S.voice, x => { S.voice = x; }), tog('背景音乐', '主题配乐', () => !!S.bgm, x => { S.bgm = x; toast(x ? '（演示）配乐已开' : '配乐已关'); }));
    v.append(l, h('div', {class: 'acts'}, sbtn('好的', () => v.close(), 'pri w'))); });
}

/* ===== spring physics: one shared spring (F = -k·x - c·v) for sheets ===== */
function spring(from, to, o, onStep) {
  const k = (o && o.k) || 260, c = (o && o.c) || 24; let x = from, v = (o && o.v) || 0, last = performance.now(), on = true;
  return new Promise(res => { const step = now => { if (!on) return res(); const dt = Math.min(.032, (now - last) / 1000); last = now; const a = -k * (x - to) - c * v; v += a * dt; x += v * dt; onStep(x);
    if (Math.abs(x - to) < .3 && Math.abs(v) < 2) { onStep(to); return res(); } requestAnimationFrame(step); }; requestAnimationFrame(step); });
}
const _sheet = sheet;
sheet = function (build, opt) {
  const api = _sheet(build, opt);
  const w = [...document.querySelectorAll('.shw')].pop(), s = w.querySelector('.sh');
  /* open on the spring instead of a CSS curve */
  s.style.transition = 'none'; s.style.transform = 'translateY(110%)';
  requestAnimationFrame(() => { const H = s.offsetHeight + 20; spring(H, 0, {k: 220, c: 22}, y => s.style.transform = `translateY(${y}px)`); });
  let y0 = null, dy = 0, hist = [];
  s.addEventListener('pointerdown', e => { if (e.target.closest('button,input,.opt,.mapv,canvas,.shot,.clue2')) return; const b = s.querySelector('.sh__b'); if (b.scrollTop > 0 && !e.target.closest('.sh__g,.sh__top')) return; y0 = e.clientY; dy = 0; hist = [{y: e.clientY, t: performance.now()}]; s.setPointerCapture && s.setPointerCapture(e.pointerId); });
  s.addEventListener('pointermove', e => { if (y0 == null) return; const k = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--fit')) || 1; const raw = (e.clientY - y0) / k;
    dy = raw > 0 ? raw : -Math.pow(-raw, .7); s.style.transform = `translateY(${dy}px)`; w.style.background = `rgba(0,0,0,${.45 * clamp(1 - dy / 400, 0, 1)})`; hist.push({y: e.clientY, t: performance.now()}); if (hist.length > 5) hist.shift(); });
  const up = () => { if (y0 == null) return; y0 = null; const a = hist[0], b = hist[hist.length - 1], v = (b.y - a.y) / Math.max(1, b.t - a.t) * 1000;
    if (dy > 140 || v > 700) { const H = s.offsetHeight + 40; w.style.transition = 'background .3s'; w.style.background = 'rgba(0,0,0,0)'; spring(dy, H, {k: 160, c: 20, v}, y => s.style.transform = `translateY(${y}px)`).then(() => api.close()); }
    else { w.style.background = ''; spring(dy, 0, {k: 300, c: 22, v}, y => s.style.transform = `translateY(${y}px)`); } };
  s.addEventListener('pointerup', up); s.addEventListener('pointercancel', up);
  const close0 = api.close; let leaving = false;
  api.close = () => { if (leaving) return; leaving = true; const m = /translateY\(([-\d.]+)px\)/.exec(s.style.transform); const from = m ? +m[1] : 0; w.style.transition = 'background .3s'; w.style.background = 'rgba(0,0,0,0)';
    spring(from, s.offsetHeight + 40, {k: 200, c: 24}, y => s.style.transform = `translateY(${y}px)`); close0(); };
  return api;
};
