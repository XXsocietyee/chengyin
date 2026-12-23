/* 把上面几屏接进这一局。【finale 组长】圣诞颂歌不走这里 */
{ const _fin = finale; finale = function () { if (!S || S.g.xmas || FIN.off) return _fin.apply(this, arguments); return FIN.out(); };
  const _br = showBrief; showBrief = function () { if (!S || S.g.xmas || FIN.off) return _br.apply(this, arguments); WALLET.show({trip: FIN.trip()}); };
  const _ps = playStop; playStop = function (s, cb) { return _ps(s, function () { const d = new Date(); s.at = s.at || String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); return cb && cb.apply(this, arguments); }); }; }

/* sample-pics 每一站用自己的图：玩家拍的 → 站点图 → 这一章只有它一站时用章首图 → 主题配色加站名 */
{ const D = 'assets/sample/', g = GAMES.find(x => x.name === '最后一件失物');
  if (g) { Object.values(g.nodes).forEach(n => { n.img = `${D}s${n.num}.jpg`; }); g.cover = g.card = D + 'shelf.jpg'; ['shelf', 'note', 'reel'].forEach((k, i) => { if (g.chapters[i]) g.chapters[i].img = `${D}${k}.jpg`; }); }
  const made = new Map(), tile = st => { const cs = getComputedStyle(ph()), v = k => cs.getPropertyValue(k).trim() || '#888', key = [S.fam, S.pal, st.n.name].join('|'); if (made.has(key)) return made.get(key);
    const c = h('canvas', {width: 360, height: 440}), x = c.getContext('2d'), a = x.createLinearGradient(0, 0, 360, 440), r = rng(FIN.hash(st.n.name)); a.addColorStop(0, v('--acc')); a.addColorStop(1, v('--bg')); x.fillStyle = a; x.fillRect(0, 0, 360, 440);
    for (let i = 0; i < 1400; i++) { x.fillStyle = r() < .5 ? 'rgba(255,255,255,.05)' : 'rgba(0,0,0,.06)'; x.fillRect(r() * 360, r() * 440, 1 + r() * 3, 1); }
    const t = [...st.n.name].slice(0, 8), per = t.length > 4 ? Math.ceil(t.length / 2) : t.length, z = Math.min(96, 380 / per); x.fillStyle = v('--ink'); x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = `600 ${z}px "Songti SC",serif`; const cols = Math.ceil(t.length / per); t.forEach((q, i) => x.fillText(q, 180 + ((cols - 1) / 2 - Math.floor(i / per)) * z * 1.2, 220 + (i % per - (per - 1) / 2) * z * 1.08));
    const u = c.toDataURL('image/jpeg', .85); made.set(key, u); return u; };
  const _sp = stampPic; stampPic = function (st) { if (!S || S.g.xmas) return _sp(st); const p = (S.photos || []).find(q => q.name === st.n.name); if (p && p.src) return p.src; if (st.n.img) return st.n.img; const one = S.stops.filter(q => q.ci === st.ci).length === 1, ch = S.route[st.ci]; return one && ch && ch.img ? ch.img : tile(st); }; }
/* 状态栏和胶囊跟着 light-sb 走，不让自动补对比度插手：它看不见画布底色，会把浅底上的字也改成白 */
{ const free = () => ['.sb', '.cap'].forEach(q => { const e = ph() && ph().querySelector(':scope > ' + q); if (!e || 'noink' in e.dataset) return; e.dataset.noink = ''; e.querySelectorAll('[data-ink]').forEach(x => { x.style.removeProperty('color'); delete x.dataset.ink; }); });
  const _sl = setLook; setLook = function () { const r = _sl.apply(this, arguments); free(); return r; }; }
