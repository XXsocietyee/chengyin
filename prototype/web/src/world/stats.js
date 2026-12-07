/* ===== Player stats, items and the backpack (after the mini-program: pages/play theme-gameplay / theme-backpack).
   Stats: 生命值 HP, 体力 stamina, 幸运值 luck, 行动次数 actions. A strip at the top shows the first three; tapping it
   opens the full character card. Wrong answers cost HP; each stop walked costs stamina; a first-try answer earns luck
   and an item. Items live in the backpack (6 slots) and can be used (they change a stat) or discarded. ===== */
const ITEMS = {
  cake: {n: '桂花糕', g: '糕', fx: '体力 +2', stat: 'sta', d: 2, c: '#E9B86A', tip: '弄堂口阿婆给的，还是热的。'},
  tea: {n: '凉茶', g: '茶', fx: '体力 +3', stat: 'sta', d: 3, c: '#7FB58A', tip: '走累了喝一口。'},
  charm: {n: '护身符', g: '符', fx: '幸运值 +1', stat: 'luck', d: 1, c: '#D0705F', tip: '不知道灵不灵，带着总归安心。'},
  plaster: {n: '创可贴', g: '贴', fx: '生命值 +1', stat: 'hp', d: 1, c: '#E6DFCF', tip: '磕到碰到的时候用。'},
  ticket: {n: '旧车票', g: '票', fx: '纪念品，不能使用', stat: null, c: '#9AA7C7', tip: '一张过期很久的车票，背面有人写了字。'},
};
const STAT_META = {hp: {n: '生命值', max: 'hpMax'}, sta: {n: '体力', max: 'staMax'}, luck: {n: '幸运值', max: 'luckMax'}};
function ST() { if (!S.stat) S.stat = {hp: 5, hpMax: 5, sta: 10, staMax: 10, luck: 3, luckMax: 5, act: 0, items: [], pending: [], cap: 6, log: []}; return S.stat; }
const stUsed = () => ST().items.length;
const STAT_IC = {hp: '<svg viewBox="0 0 24 24"><path d="M12 20.5s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.6a4.3 4.3 0 0 1 7.5 2.7c0 5.6-7.5 10.2-7.5 10.2z"/></svg>', sta: '<svg viewBox="0 0 24 24"><path d="M13.5 2.5 5 13.5h5.5L9.5 21.5 19 10h-6z"/></svg>', luck: '<svg viewBox="0 0 24 24"><path d="M12 3l2.4 5.6 6.1.6-4.6 4 1.4 6-5.3-3.2L6.7 19.2l1.4-6-4.6-4 6.1-.6z"/></svg>'};
function statAdd(k, d, why) { const s = ST(), m = s[STAT_META[k].max], v0 = s[k]; s[k] = clamp(s[k] + d, 0, m); const real = s[k] - v0; if (!real) return 0;
  s.log.unshift((why || STAT_META[k].n) + ' ' + (real > 0 ? '+' : '') + real); s.log.length = Math.min(s.log.length, 12); paintStats(k, real);
  if (k === 'hp' && s.hp === 0) setTimeout(hpZero, 900); return real; }
function paintStats(flashKey, delta) { document.querySelectorAll('.stats').forEach(el => { const s = ST(); el.querySelectorAll('.stats__c').forEach(c => { const k = c.dataset.k, m = s[STAT_META[k].max]; c.querySelector('b').textContent = String(s[k]); c.style.setProperty('--p', (s[k] / m).toFixed(3)); c.classList.toggle('low', s[k] / m <= .25);
      c.setAttribute('aria-label', STAT_META[k].n + ' ' + s[k] + '，共 ' + m);
      if (k === flashKey) { c.classList.remove('up', 'down'); void c.offsetWidth; c.classList.add(delta > 0 ? 'up' : 'down'); const f = h('em', {class: 'stats__f ' + (delta > 0 ? 'up' : 'down'), text: (delta > 0 ? '+' : '') + delta}); c.append(f); setTimeout(() => f.remove(), 1100);
        if (typeof SPR !== 'undefined' && !(typeof RM !== 'undefined' && RM.matches)) { SPR.set(c, {x: delta > 0 ? 1.18 : .86, y: delta > 0 ? 1.18 : .9, vx: 0, vy: 0}); springTo(c, 1, 1, 260, 10); } } }); }); }
function statsStrip() { const s = ST(); const el = h('button', {class: 'stats', 'aria-label': '我的状态，点开看全部', onclick: e => { e.stopPropagation(); LAST_PRESS = el.getBoundingClientRect(); charCard(); }},
    ...['hp', 'sta', 'luck'].map(k => { const c = h('span', {class: 'stats__c stats__c--' + k, 'data-k': k}); c.innerHTML = STAT_IC[k] + '<b></b><i></i><small>' + STAT_META[k].n + '</small>'; return c; })); setTimeout(() => paintStats(), 0); return el; }
function hpZero() { if (ST().hp > 0 || document.querySelector('.popw')) return; pop({k: '生命值归零', t: '先歇一歇', b: '在原地站一会儿，喘口气再走。休息会恢复 2 点生命值，消耗 1 点体力。背包里有创可贴也可以用。', x: false, acts: [['原地休息', true]]}).then(() => { statAdd('hp', 2, '原地休息'); statAdd('sta', -1, '原地休息'); }); }

/* items */
function itemGive(id, from) { const s = ST(), it = {id, from: from || ''}; if (stUsed() < s.cap) { s.items.push(it); rewardCard(id, true); } else { s.pending.push(it); rewardCard(id, false); } document.querySelectorAll('.cb__n').forEach(n => { n.textContent = String(stUsed() + S.clues.length + S.photos.length); }); }
function rewardCard(id, loaded) { const I = ITEMS[id]; if (typeof islandNotify === 'function' && islandNotify({title: '获得 ' + I.n, sub: loaded ? I.fx + ' · 已装进背包' : '背包满了，先放在待领取', tile: I.g, color: I.c})) return; const c = h('div', {class: 'rwd', role: 'status'}, itemTile(id), h('div', {}, h('b', {text: '获得 ' + I.n}), h('span', {text: loaded ? I.fx + ' · 已装进背包' : '背包满了，先放在待领取'}))); ph().append(c); requestAnimationFrame(() => c.classList.add('on')); setTimeout(() => { c.classList.remove('on'); setTimeout(() => c.remove(), 500); }, 2600); }
function itemTile(id) { const I = ITEMS[id]; const t = h('span', {class: 'itile', text: I.g}); t.style.setProperty('--c', I.c); return t; }
function itemUse(idx) { const s = ST(), it = s.items[idx], I = it && ITEMS[it.id]; if (!I || !I.stat) return false; const got = statAdd(I.stat, I.d, '使用' + I.n); if (!got) { toast(STAT_META[I.stat].n + '已经是满的'); return false; } s.items.splice(idx, 1); vibrate(12); chime(true, 0); return true; }

/* the full character card: grows out of the strip */
function charCard() { const s = ST(), name = (S.ex && S.ex.you) || '行路人';
  const row = k => { const m = s[STAT_META[k].max]; const r = h('div', {class: 'cc__row cc__row--' + k}); r.innerHTML = '<span class="cc__ic">' + STAT_IC[k] + '</span><span class="cc__n">' + STAT_META[k].n + '</span><span class="cc__bar"><i style="width:' + (s[k] / m * 100).toFixed(0) + '%"></i></span><b>' + s[k] + '<small> / ' + m + '</small></b>'; return r; };
  const firstTry = S.right || 0, done = S.stops.filter(x => x.done).length;
  /* radar: five readings of how you are walking this line */
  const ax = [['生命', s.hp / s.hpMax], ['体力', s.sta / s.staMax], ['幸运', s.luck / s.luckMax], ['眼力', done ? clamp(firstTry / Math.max(1, done), .15, 1) : .4], ['脚程', clamp(done / Math.max(1, S.stops.length) + .15, .15, 1)]];
  const pt = (i, r) => { const a = -Math.PI / 2 + i * Math.PI * 2 / 5; return (50 + Math.cos(a) * r * 38).toFixed(1) + ',' + (50 + Math.sin(a) * r * 38).toFixed(1); };
  const radar = h('div', {class: 'cc__radar'}); radar.innerHTML = '<svg viewBox="0 0 100 100" aria-hidden="true">' + [1, .66, .33].map(r => '<polygon class="g" points="' + ax.map((_, i) => pt(i, r)).join(' ') + '"/>').join('') + '<polygon class="v" points="' + ax.map((a, i) => pt(i, a[1])).join(' ') + '"/>' + ax.map((a, i) => { const p = pt(i, 1.22).split(','); return '<text x="' + p[0] + '" y="' + (+p[1] + 2.5) + '">' + a[0] + '</text>'; }).join('') + '</svg>';
  pop({k: '我的状态', t: name, extra: h('div', {class: 'cc'}, radar, row('hp'), row('sta'), row('luck'),
      h('div', {class: 'cc__facts'}, h('div', {}, h('b', {text: String(s.act)}), '行动次数'), h('div', {}, h('b', {text: done + '/' + S.stops.length}), '走过的站'), h('div', {}, h('b', {text: String(firstTry)}), '一次答对')),
      h('div', {class: 'cc__log'}, s.log.length ? s.log.slice(0, 4).map(l => h('span', {text: l})) : h('span', {text: '答错会掉生命值，每走一站耗 1 点体力，一次答对涨幸运。'}))),
    acts: [['打开背包', 'bag', 'ghost'], ['好的', true]]}).then(v => { if (v === 'bag') openBag(); });
}

/* backpack: 物品 / 线索 / 任务 */
openBag = function (tab0) {
  sheet(v => { let tab = typeof tab0 === 'string' ? tab0 : 'items'; const body = h('div', {class: 'bag2'});
    const ind = h('i', {class: 'bag2__ind', 'aria-hidden': 'true'}); const tabs = h('div', {class: 'bag2__tabs', role: 'tablist', 'data-noink': ''}, ind, ...[['items', '物品'], ['clues', '线索'], ['tasks', '任务']].map(([k, t]) => h('button', {class: 'bag2__tab', role: 'tab', 'data-k': k, text: t, onclick: () => { tab = k; paint(); }})));
    /* switching tabs changes the sheet's height smoothly; the selection slides between tabs */
    let lastIdx = 0; const paint = () => { const i = ['items', 'clues', 'tasks'].indexOf(tab); body.dataset.dir = i >= lastIdx ? 'r' : 'l'; lastIdx = i; morphH(body, fill); };
    const fill = () => { const s = ST(); body.innerHTML = ''; tabs.querySelectorAll('.bag2__tab').forEach(b => { const on = b.dataset.k === tab; b.classList.toggle('on', on); b.setAttribute('aria-selected', String(on)); }); ind.style.transform = 'translateX(calc(' + ['items', 'clues', 'tasks'].indexOf(tab) + ' * (100% + 6px)))';
      if (tab === 'items') {
        const pips = h('div', {class: 'bag2__cap'}, h('span', {text: '已用 ' + stUsed() + ' / ' + s.cap + ' 格'}), h('div', {class: 'bag2__pips'}, ...Array.from({length: s.cap}, (_, i) => h('i', {class: i < stUsed() ? 'on' : ''}))));
        const grid = h('div', {class: 'bag2__grid'}); for (let i = 0; i < s.cap; i++) { const it = s.items[i]; grid.append(it ? h('button', {class: 'bag2__slot has', 'aria-label': ITEMS[it.id].n, onclick: () => detail(i)}, itemTile(it.id), h('span', {text: ITEMS[it.id].n})) : h('div', {class: 'bag2__slot'})); }
        body.append(pips, grid);
        if (s.pending.length) body.append(h('div', {class: 'sh__h', text: '待领取'}), ...s.pending.map((it, i) => h('div', {class: 'bag2__row'}, itemTile(it.id), h('div', {}, h('b', {text: ITEMS[it.id].n}), h('span', {text: ITEMS[it.id].fx})), sbtn('装进背包', () => { if (stUsed() >= s.cap) return toast('背包满了，先用掉或丢掉一件'); s.items.push(s.pending.splice(i, 1)[0]); paint(); }, ''))));
        if (!stUsed() && !s.pending.length) body.append(h('div', {class: 'bag2__empty'}, h('b', {text: '背包还是空的'}), h('span', {text: '一次答对的站会送你一件东西：吃的能回体力，护身符涨幸运。'})));
      } else if (tab === 'clues') {
        const cl = [...S.photos.map(p => ({src: p.src, t: p.name || '照片'})), ...S.clues.map(c => ({t: c.t}))];
        body.append(cl.length ? h('div', {class: 'bag2__clues'}, ...cl.map(c => h('div', {class: 'bag2__clue'}, c.src ? h('img', {src: c.src, alt: ''}) : null, h('span', {text: c.t})))) : h('div', {class: 'bag2__empty'}, h('b', {text: '还没有线索'}), h('span', {text: '拍下的照片和站点给的线索会收在这里。'})));
      } else {
        body.append(...S.stops.filter(x => x.ci === S.ci).map(x => h('div', {class: 'bag2__task' + (x.done ? ' done' : x === S.next() ? ' now' : '')}, h('i', {text: x.done ? '✓' : String(x.i + 1)}), h('div', {}, h('b', {text: x.n.name}), h('span', {text: x.done ? (x.result || '已完成') : x === S.next() ? '正在前往' : '还没到'})))));
        if (s.hp === 0) body.append(h('div', {class: 'bag2__row'}, h('div', {}, h('b', {text: '归零挑战'}), h('span', {text: '生命值为 0，先休息一下'})), sbtn('休息', () => { v.close(); hpZero(); }, '')));
      } };
    const detail = i => morphH(body, () => { const s = ST(), it = s.items[i], I = ITEMS[it.id]; body.innerHTML = '';
      body.append(h('div', {class: 'bag2__det'}, itemTile(it.id), h('b', {text: I.n}), h('span', {text: I.tip}), h('div', {class: 'bag2__kv'}, h('div', {}, '效果', h('b', {text: I.fx})), h('div', {}, '占格', h('b', {text: '1'})), h('div', {}, '来自', h('b', {text: it.from || '路上'})))),
        h('div', {class: 'acts'}, sbtn('丢弃', () => { s.items.splice(i, 1); toast('丢掉了 ' + I.n); paint(); }, ''), sbtn(I.stat ? '使用' : '收着', () => { if (I.stat) itemUse(i); paint(); }, 'pri')), h('button', {class: 'lnk bag2__back', text: '返回背包', onclick: paint})); });
    v.append(shTop('背包', v), statsStrip(), tabs, body); paint();
  });
};

/* wiring: the strip in every chapter; HP on wrong answers; stamina, luck and items on finished stops */
const _openChapterStats = openChapter;
openChapter = function () { _openChapterStats.apply(this, arguments); if (SCR && SCR.querySelector('.rd')) ST(); };
const _gameApiStats = gameApi;
gameApi = function (box, onDone, closeFn) { const api = _gameApiStats(box, onDone, closeFn), bad0 = api.bad; api.bad = (...a) => { if (S && !/填|输入|先|选一|至少|请/.test(String(a[0] || ''))) { ST().act++; statAdd('hp', -1, '答错'); } bad0(...a); }; return api; };
const REWARD_ORDER = ['cake', 'charm', 'ticket', 'plaster', 'tea'];
const _playStopStats = playStop;
playStop = function (st, cb) { const wrong0 = S.wrong; _playStopStats(st, () => { const s = ST(); s.act++; statAdd('sta', -1, '走到' + st.n.name.slice(0, 6));
    const clean = S.wrong === wrong0 && !st._missed; if (clean && st.n.kit.type !== 'branch') { statAdd('luck', 1, '一次答对'); setTimeout(() => itemGive(REWARD_ORDER[st.i % REWARD_ORDER.length], st.n.name.slice(0, 8)), 700); }
    cb && cb(); }); };

/* change an element's content and let its height travel from the old size to the new one */
function morphH(el, fn) { const h0 = el.offsetHeight; el.style.height = ''; fn(); const h1 = el.offsetHeight; if (!h0 || h0 === h1 || (typeof RM !== 'undefined' && RM.matches)) return;
  el.style.height = h0 + 'px'; el.style.overflow = 'hidden'; el.classList.remove('morph'); void el.offsetHeight; el.classList.add('morph'); el.style.height = h1 + 'px';
  clearTimeout(el._mt); el._mt = setTimeout(() => { el.style.height = ''; el.style.overflow = ''; el.classList.remove('morph'); }, 560); }
