/* ===== Stamps: the collectible of a finished stop, one kind per look (CSS: games.css for the postage stamp,
   popskin.css for the rest). When a stop is done it is issued in the middle of the screen, its "mark" lands (postmark /
   constellation drawn / enamel glint / ticket punched), and it flies into the backpack. The collection shows in the
   backpack and on the finish recap.
   纸本: perforated postage stamp (reference: postage stamps on inspora.design) · 星尘: glass star-chart medallion ·
   末世: enamel weather pin · 城市: metro ticket ===== */
const STAMP_KIND = {
  paper: {noun: '路上的邮票', unit: '枚', aria: '邮票'},
  stardust: {noun: '星图徽章', unit: '枚', aria: '星图徽章'},
  survival: {noun: '天气徽章', unit: '枚', aria: '天气徽章'},
  cyber: {noun: '一路的车票', unit: '张', aria: '车票'},
};
const stampFam = () => (S && STAMP_KIND[S.fam]) ? S.fam : 'paper';
const stampKind = () => STAMP_KIND[stampFam()];
const stampNo = st => 'No.' + String(st.i + 1).padStart(2, '0');
function stampPic(st) { const photo = (S.photos || []).find(p => p.name === st.n.name); return (photo && photo.src) || (S.route[st.ci] && S.route[st.ci].img) || S.g.cover; }
function stampEl(st, small) {
  const f = stampFam(), el = f === 'stardust' ? tokEl(st, small) : f === 'survival' ? pinEl(st, small) : f === 'cyber' ? tktEl(st, small) : postEl(st, small);
  if (small) el.classList.add('marked'); return el;
}
/* 纸本: the postage stamp */
function postEl(st, small) {
  return h('div', {class: 'stamp pstamp' + (small ? ' stamp--s' : ''), role: 'img', 'aria-label': '邮票：' + st.n.name},
    h('div', {class: 'stamp__in'}, h('div', {class: 'stamp__pic'}, h('img', {src: stampPic(st), alt: ''})), h('b', {text: st.n.name.slice(0, 12)}), h('div', {class: 'stamp__ft'}, h('span', {text: S.g.city}), h('span', {text: stampNo(st)}))));
}
function postmark() {
  const mark = h('i', {class: 'stamp__mark'});
  mark.innerHTML = '<svg viewBox="0 0 80 80" aria-hidden="true"><circle cx="40" cy="40" r="30" fill="none" stroke-width="2.4"/><circle cx="40" cy="40" r="22" fill="none" stroke-width="1"/><text x="40" y="37" text-anchor="middle">' + S.g.city + '</text><text x="40" y="49" text-anchor="middle" class="d">' + S.g.name.slice(0, 4) + '</text><path d="M72 30q8 4 16 0M72 40q8 4 16 0M72 50q8 4 16 0" fill="none" stroke-width="2"/></svg>';
  return mark;
}
/* 星尘: the stop's picture in a glass medallion, its own constellation drawn over it, the city on the rim */
let TOK_ID = 0;
function tokEl(st, small) {
  const r = rng(st.i * 977 + st.n.name.length * 131 + 7), n = 5 + (r() * 3 | 0), pts = [], a0 = r() * 6.28;
  for (let k = 0; k < n; k++) { const a = a0 + k / n * 5.6 + (r() - .5) * .5, rad = 10 + r() * 22; pts.push([50 + Math.cos(a) * rad, 50 + Math.sin(a) * rad * .92]); }
  const f = v => v.toFixed(1), d = 'M' + pts.map(p => f(p[0]) + ' ' + f(p[1])).join('L'), m = pts[(n / 2) | 0];
  const br = `M${f(m[0])} ${f(m[1])}L${f(50 + (r() - .5) * 12)} ${f(50 + (r() - .5) * 12)}`, id = 'tokr' + (++TOK_ID);
  const stars = pts.map((p, k) => `<circle class="tok__s" cx="${f(p[0])}" cy="${f(p[1])}" r="${f(k === 0 ? 2.1 : .9 + r() * 1)}" style="transition-delay:${(.25 + k * .1).toFixed(2)}s"/>`).join('');
  const dust = Array.from({length: 14}, () => { const a = r() * 6.28, rr = r() * 34; return `<circle cx="${f(50 + Math.cos(a) * rr)}" cy="${f(50 + Math.sin(a) * rr)}" r="${(.25 + r() * .35).toFixed(2)}" fill="rgba(255,255,255,${(.35 + r() * .4).toFixed(2)})"/>`; }).join('');
  const ring = (S.g.city + ' · ' + stampNo(st) + ' · 星 图 · ' + S.g.city + ' · ' + stampNo(st) + ' · 星 图 · ').replace(/[<&>]/g, '');
  const sky = h('div', {class: 'tok__sky'});
  sky.innerHTML = `<svg viewBox="0 0 100 100" aria-hidden="true"><defs><path id="${id}" d="M50 50m-43.5 0a43.5 43.5 0 1 1 87 0a43.5 43.5 0 1 1-87 0"/></defs>${dust}<path class="tok__l" pathLength="1" d="${d}"/><path class="tok__l" pathLength="1" d="${br}" style="transition-delay:.7s"/>${stars}<text class="tok__ring"><textPath href="#${id}">${ring}</textPath></text></svg>`;
  return h('div', {class: 'tok' + (small ? ' tok--s' : ''), role: 'img', 'aria-label': '星图徽章：' + st.n.name},
    h('div', {class: 'tok__disc'}, h('div', {class: 'tok__pic'}, h('img', {src: stampPic(st), alt: ''})), sky),
    h('b', {class: 'tok__n', text: st.n.name.slice(0, 12)}), small ? null : h('span', {class: 'tok__no', text: S.g.city + ' · ' + stampNo(st)}));
}
/* 末世: an enamel pin of this walk's weather — the sky's own gradient in the enamel, a silver rim, the stop on a ribbon */
const PIN_IC = {
  clear: '<g fill="#fff"><circle cx="24" cy="24" r="8.5"/></g><g stroke="#fff" stroke-width="3" stroke-linecap="round"><path d="M24 5v5M24 38v5M5 24h5M38 24h5M10.6 10.6l3.5 3.5M33.9 33.9l3.5 3.5M37.4 10.6l-3.5 3.5M14.1 33.9l-3.5 3.5"/></g>',
  snow: '<g stroke="#fff" stroke-width="2.8" stroke-linecap="round" fill="none"><path d="M24 6v36M8.4 15l31.2 18M8.4 33l31.2-18M19 9l5 4 5-4M19 39l5-4 5 4M9 21l6-1-2-6M39 27l-6 1 2 6M39 21l-6-1 2-6M9 27l6 1-2 6"/></g>',
  storm: '<path fill="#fff" d="M14 30h21a7 7 0 0 0 .7-14A10.5 10.5 0 0 0 15.6 18 6 6 0 0 0 14 30z"/><path fill="#FFD54A" d="M25 26l-6 10h5l-3 9 9-12h-5l3-7z"/>',
  rain: '<path fill="#fff" d="M14 28h21a7 7 0 0 0 .7-14A10.5 10.5 0 0 0 15.6 16 6 6 0 0 0 14 28z"/><g stroke="#fff" stroke-width="2.6" stroke-linecap="round"><path d="M17 33l-2 6M24 33l-2 6M31 33l-2 6"/></g>',
  fog: '<path fill="#fff" d="M14 24h21a7 7 0 0 0 .7-14A10.5 10.5 0 0 0 15.6 12 6 6 0 0 0 14 24z"/><g stroke="#fff" stroke-width="2.8" stroke-linecap="round"><path d="M9 30h30M13 36h24M17 42h16"/></g>',
};
const PIN_NAME = {clear: '晴', snow: '雪', storm: '雷暴', rain: '雨', fog: '雾'};
const PIN_SKY = {clear: ['#3E72B0', '#5A8DC6', '#7CAEE0'], snow: ['#AFC4DF', '#7D93AF', '#5C7390'], storm: ['#5D707D', '#3A4851', '#2E3A44'], rain: ['#7B8FA3', '#3E4D5C', '#2A3740'], fog: ['#D7D1C4', '#BDB9AE', '#8A8F8A']};
function pinEl(st, small) {
  const kind = (typeof WEATHER_OF !== 'undefined' && WEATHER_OF[S.pal]) || {yellow: 'clear', blue: 'snow', red: 'rain', white: 'fog'}[S.pal] || 'storm';
  const k = PIN_IC[kind] ? kind : 'storm', sky = (typeof WX !== 'undefined' && WX[k] && WX[k].sky) || PIN_SKY[k];
  const ic = h('div', {class: 'pin__ic'}); ic.innerHTML = '<svg viewBox="0 0 48 48" aria-hidden="true">' + PIN_IC[k] + '</svg>';
  return h('div', {class: 'pin pin--' + k + (small ? ' pin--s' : ''), role: 'img', 'aria-label': '天气徽章：' + PIN_NAME[k] + ' · ' + st.n.name},
    h('div', {class: 'pin__b'}, h('div', {class: 'pin__en', style: {'--s0': sky[0], '--s1': sky[1], '--s2': sky[2]}}, ic)),
    h('div', {class: 'pin__rb'}, h('b', {text: st.n.name.slice(0, 12)})),
    small ? null : h('span', {class: 'pin__no', text: PIN_NAME[k] + ' · ' + S.g.city + ' · ' + stampNo(st)}));
}
/* 城市: a metro ticket — the chapter is the line (its colour is the look's accent), the stop is the station */
function tktEl(st, small) {
  const line = st.ci + 1;
  return h('div', {class: 'tkt' + (small ? ' tkt--s' : ''), role: 'img', 'aria-label': '车票：' + line + '号线 · ' + st.n.name},
    h('div', {class: 'tkt__c'},
      h('div', {class: 'tkt__band'}, h('i', {class: 'tkt__ln', text: String(line)}), h('span', {text: line + '号线 · ' + S.g.city})),
      h('div', {class: 'tkt__body'}, h('small', {text: 'STATION ' + stampNo(st)}), h('b', {text: st.n.name.slice(0, 12)})),
      h('div', {class: 'tkt__mag'}),
      h('em', {class: 'tkt__ok', text: '已检 ✓'})));
}
function stampIssue(st) { if (S && S.g && S.g.xmas) return xmBadgeShow(st);   /* this theme: its own badge moment (audit B-05) */
  if (!S.stamps) S.stamps = []; if (S.stamps.includes(st.i)) return; S.stamps.push(st.i);
  const rm = typeof RM !== 'undefined' && RM.matches, kind = stampKind(); const w = h('div', {class: 'stampfx', role: 'status', 'aria-label': '获得一' + kind.unit + kind.noun}), s = stampEl(st);
  if (stampFam() === 'paper') s.append(postmark());
  w.append(s); ph().append(w);
  const done = () => { w.remove(); const n = document.querySelector('.cb__n'); if (n && typeof SPR !== 'undefined') { const b = n.parentElement; SPR.set(b, {x: 1.25, y: 1.25, vx: 0, vy: 0}); springTo(b, 1, 1, 260, 9); } };
  if (rm) { s.classList.add('marked'); return setTimeout(done, 1400); }
  /* it drops in on a spring, its mark lands, then it shrinks into the backpack button */
  s.style.opacity = '0'; spring2({x: 0, y: 0}, {x: 1, y: 1}, 240, 15, q => { s.style.opacity = String(Math.min(1, q.x * 2)); s.style.transform = `translateY(${((1 - q.y) * -60).toFixed(1)}px) rotate(${(-8 + q.x * 5).toFixed(2)}deg) scale(${(1.35 - .35 * q.x).toFixed(3)})`; });
  setTimeout(() => { s.classList.add('marked'); vibrate(18); }, 520);
  setTimeout(() => { const bag = document.querySelector('.cb[aria-label="背包"]'), r = s.getBoundingClientRect(), b = bag && bag.getBoundingClientRect(); const fit = ph().getBoundingClientRect().width / 390;
    const dx = b ? (b.left + b.width / 2 - (r.left + r.width / 2)) / fit : 0, dy = b ? (b.top + b.height / 2 - (r.top + r.height / 2)) / fit : -300;
    spring2({x: 0, y: 0}, {x: 1, y: 1}, 190, 22, q => { s.style.transform = `translate(${(dx * q.x).toFixed(1)}px,${(dy * q.y).toFixed(1)}px) rotate(${(-3 + q.x * 14).toFixed(2)}deg) scale(${(1 - .86 * q.x).toFixed(3)})`; s.style.opacity = String(1 - Math.max(0, q.x - .75) * 4); }).then(done); }, 1950);
}
const _playStopStamps = playStop;
playStop = function (st, cb) { _playStopStamps(st, () => { if (!st._skipped) setTimeout(() => stampIssue(st), 1300); cb && cb(); }); };
/* the collection, in the backpack */
const _openBagStamps = openBag;
openBag = function (a) { _openBagStamps(a); setTimeout(() => { const tabs = [...document.querySelectorAll('.sh .bag2__tabs')].pop(); if (!tabs || tabs.previousElementSibling && tabs.previousElementSibling.classList.contains('stamprow')) return; const got = (S.stamps || []).map(i => S.stops[i]), kind = stampKind();
    tabs.before(h('div', {class: 'stamprow'}, h('div', {class: 'stamprow__h'}, h('b', {text: kind.noun}), h('span', {text: got.length + ' / ' + S.stops.length + ' ' + kind.unit})), got.length ? h('div', {class: 'stamprow__l'}, ...got.map(st => stampEl(st, true))) : h('div', {class: 'stamprow__e', text: '每走完一站，会发一' + kind.unit + '这一站的' + kind.noun.replace(/^城印/, '') + '。'}))); }, 30); };
/* finish: the recap sheet — score, ending, what they think of you, achievements, stamps */
const _finaleStamps = finale;
finale = function () { _finaleStamps.apply(this, arguments); const scr = SCR, acts = scr && scr.querySelector('.fin__acts'); if (!acts) return;
  const b = h('button', {class: 's', text: '看这一趟的记录', onclick: () => recapSheet()}); acts.append(b); };
function recapSheet() { const s = typeof ST === 'function' ? ST() : null, done = S.stops.filter(x => x.done).length, total = S.score || 0, max = S.stops.length * 100, pct = max ? total / max : 0;
  const end = S.ending || S.g.chapters.find(c => c.end), who = (S.ex && S.ex.char && S.ex.char.n) || '同伴';
  const verdict = pct >= .9 ? '这条街你比我还熟，下回换你带我走。' : pct >= .7 ? '走得稳，看得细。有几处你停下来多看了一眼，我都记着。' : pct >= .4 ? '路是走完了，有些地方还可以再来一趟慢慢看。' : '不急，这条街不会跑，改天我们再走一遍。';
  const mins = Math.max(1, Math.round((Date.now() - S.t0) / 60000)), kind = stampKind();
  sheet(v => { v.append(shTop('这一趟', v), h('h2', {text: S.g.name}),
    h('div', {class: 'rc__score'}, h('b', {text: String(total)}), h('span', {text: '分 / ' + max}), h('i', {style: {'--p': pct.toFixed(3)}})),
    h('div', {class: 'rc__facts'}, h('div', {}, h('b', {text: done + '/' + S.stops.length}), '走过的站'), h('div', {}, h('b', {text: S.g.km}), '公里'), h('div', {}, h('b', {text: String(mins)}), '分钟'), h('div', {}, h('b', {text: String(S.right || 0)}), '一次答对')),
    h('div', {class: 'sh__h', text: '本局结局'}), h('div', {class: 'rc__end', text: end ? end.name.replace(/^结局 · /, '') : '走完了'}),
    h('div', {class: 'sh__h', text: '他们怎么看你'}), h('div', {class: 'rc__say'}, h('b', {text: who}), h('span', {text: verdict})),
    h('div', {class: 'sh__h', text: '成就'}), h('div', {class: 'rc__chips'}, ...[[S.right >= done && done ? '全程一次答对' : null], [(S.hints || 0) === 0 ? '没用一条提示' : '用了 ' + S.hints + ' 条提示'], [(S.eggs || 0) ? '找到 ' + S.eggs + ' 个彩蛋' : null], [s && s.hp === s.hpMax ? '生命值全满' : null], [(S.photos || []).length ? '拍了 ' + S.photos.length + ' 张' : null]].filter(x => x[0]).map(x => h('span', {text: x[0]}))),
    h('div', {class: 'sh__h', text: kind.noun + ' ' + (S.stamps || []).length + ' / ' + S.stops.length}), h('div', {class: 'stamprow__l'}, ...(S.stamps || []).map(i => stampEl(S.stops[i], true))),
    h('div', {class: 'acts'}, sbtn('好的', () => v.close(), 'pri w'))); }); }
