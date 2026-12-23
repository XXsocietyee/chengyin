/* 每一站的小票都用那一站自己的图；没有图就是整字版（站名排满一张）。
   STPIC.of(st) → 图的地址或 ''。顺序：玩家拍的 → 站点图（字段 imgUrl，跟小程序 utils/station-image.js 同一套认法）→ 这一章只有它一站时用章首图。
   路线封面不用：会让好几站一模一样。
   FIN_STAMP(st, T) → 元素，交给 T.stampOf */
const STPIC = (() => {
  const list = v => { if (Array.isArray(v)) return v.flatMap(q => typeof q === 'string' ? cut(q) : []); if (typeof v !== 'string') return []; const t = v.trim(); if (t[0] === '[') { try { return list(JSON.parse(t)); } catch (e) { return cut(t.replace(/[[\]"']/g, '')); } } return cut(t); };
  const cut = t => t.split(/[,;]/).map(s => s.trim()).filter(s => s && s !== 'null' && s !== 'undefined' && !/^media-asset:/i.test(s)), dead = new Set(), first = (...a) => { for (const v of a) for (const s of list(v)) if (!dead.has(s)) return s; return ''; };
  const of = st => { const p = (S.photos || []).find(q => q.name === st.n.name), one = S.stops.filter(q => q.ci === st.ci).length === 1, ch = S.route[st.ci] || {}, mine = p && p.src && !dead.has(p.src) ? p.src : ''; return mine || first(st.n.img, st.n.imgUrl) || (one ? first(ch.img, ch.imgArr, ch.cover) : ''); };
  /* 进地图之前先试一遍：打不开的图当没有 */
  const check = () => Promise.all(S.stops.map(async st => { for (let i = 0; i < 4; i++) { const u = of(st); if (!u) return; const ok = await new Promise(r => { const m = new Image(), t = setTimeout(() => r(false), 2500), z = v => { clearTimeout(t); r(v); }; m.onload = () => z(true); m.onerror = () => z(false); m.src = u; }); if (ok) return; dead.add(u); } }));
  /* 整字版：w×h 里挑一个让字最大的排法。纸本竖排，从右往左；别的横排 */
  const made = new Map(), TINT = {paper: ['#7d2a1e', '#22405c', '#3d5236', '#8a5a1c', '#4b2f4e'], stardust: ['#141a3c', '#1d1640', '#0e2a40'], survival: ['#39443a', '#4a4334', '#2f3d47'], cyber: ['#12161c', '#0f2a2e', '#25182e']};
  function word(st, look, w = 60, hh = 70, round) { const cs = getComputedStyle(ph()), acc = cs.getPropertyValue('--acc').trim() || '#fff', key = [look, S.pal, st.n.name, st.i, w, hh].join('|'); if (made.has(key)) return made.get(key);
    const q = 5, c = h('canvas', {width: w * q, height: hh * q}), x = c.getContext('2d'), t = [...st.n.name.replace(/[\s·，。、！？「」《》（）()]/g, '')].slice(0, 12), n = t.length, set = TINT[look] || TINT.paper, paper = look === 'paper', ink = paper ? '#f4ead2' : look === 'survival' ? '#e9e4d3' : look === 'cyber' ? acc : '#eef1ff'; x.scale(q, q); x.fillStyle = set[st.i % set.length]; x.fillRect(0, 0, w, hh);
    const g = x.createRadialGradient(w * .3, hh * .2, 0, w * .5, hh * .5, Math.max(w, hh) * .8); g.addColorStop(0, 'rgba(255,255,255,.16)'); g.addColorStop(1, 'rgba(0,0,0,.26)'); x.fillStyle = g; x.fillRect(0, 0, w, hh);
    const r = rng(FIN.hash(st.n.name)); for (let i = 0; i < 260; i++) { x.fillStyle = r() < .5 ? 'rgba(255,255,255,.05)' : 'rgba(0,0,0,.07)'; x.fillRect(r() * w, r() * hh, .4 + r() * 1.2, .35); }
    if (look === 'stardust') for (let i = 0; i < 40; i++) { x.fillStyle = `rgba(255,255,255,${(.2 + r() * .6).toFixed(2)})`; x.beginPath(); x.arc(r() * w, r() * hh, .15 + r() * .4, 0, 7); x.fill(); }
    x.strokeStyle = ink; x.globalAlpha = .55; x.lineWidth = .7; if (!round) x.strokeRect(2.6, 2.6, w - 5.2, hh - 5.2); x.globalAlpha = 1;
    const p = round ? w * .17 : 6, W = w - p * 2, H = hh - p * 2; let b = null; for (let a = 1; a <= n; a++) { const o = Math.ceil(n / a), z = paper ? Math.min(W / a / 1.1, H / o / 1.06) : Math.min(W / o / 1.06, H / a / 1.14); if (!b || z > b.z) b = {a, o, z}; } b.z = Math.min(b.z, Math.min(W, H) * .62);
    x.fillStyle = ink; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = `${paper ? 700 : 800} ${b.z}px ${paper ? '"Songti SC","STSong",serif' : look === 'stardust' ? '"Songti SC",serif' : '"PingFang SC",sans-serif'}`;
    t.forEach((s, i) => { const a = Math.floor(i / b.o), o = i % b.o, m = a === b.a - 1 ? n - a * b.o : b.o; if (paper) x.fillText(s, w / 2 + ((b.a - 1) / 2 - a) * b.z * 1.1, hh / 2 + (o - (b.o - 1) / 2) * b.z * 1.06); else x.fillText(s, w / 2 + (o - (m - 1) / 2) * b.z * 1.06, hh / 2 + (a - (b.a - 1) / 2) * b.z * 1.14); });
    const u = c.toDataURL('image/jpeg', .9); made.set(key, u); return u; }
  return {of, check, word};
})();
function FIN_STAMP(st, T) {
  const lk = T.look, src = STPIC.of(st), img = (w, hh, round) => h('img', {class: 'fs-p', src: src || STPIC.word(st, lk, w, hh, round), alt: ''}), done = (el, what) => { el.classList.add('fs', 'fs-' + lk); if (!src) el.classList.add('fs-w'); if (what) el.setAttribute('aria-label', what + '：' + st.n.name); return el; };
  if (lk === 'survival') return done(h('div', {role: 'img'}, h('div', {class: 'fs-b'}, h('div', {class: 'fs-f'}, img(66, src ? 52 : 74)), src ? h('b', {text: st.n.name.slice(0, 12)}) : null)), '站牌');
  const el = stampEl(st, true);
  if (lk === 'paper') el.querySelector('.stamp__pic').replaceChildren(img(60, 64)); else if (lk === 'stardust') el.querySelector('.tok__pic').replaceChildren(img(60, 60, true)); else { el.querySelector('.tkt__c .tkt__band span').textContent = src ? st.n.name.slice(0, 12) : S.g.city; el.querySelector('.tkt__body').replaceWith(img(94, 49)); }
  return done(el);
}
