/* 把上面几屏接进这一局。【finale 组长】圣诞颂歌不走这里 */
{ const _fin = finale; finale = function () { if (!S || S.g.xmas || FIN.off) return _fin.apply(this, arguments); return FIN.out(); };
  const _br = showBrief; showBrief = function () { if (!S || S.g.xmas || FIN.off) return _br.apply(this, arguments); WALLET.show({trip: FIN.trip()}); };
  const _ps = playStop; playStop = function (s, cb) { return _ps(s, function () { const d = new Date(); s.at = s.at || String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); return cb && cb.apply(this, arguments); }); }; }

/* sample-pics 每一站用自己的样例图；取图的顺序在 stamp.js */
{ const D = 'assets/sample/', g = GAMES.find(x => x.name === '最后一件失物');
  if (g) { Object.values(g.nodes).forEach(n => { n.imgUrl = `${D}s${n.num}.jpg`; }); g.cover = g.card = 'assets/dream/cover.jpg'; /* 进来、出去是同一张票 */ ['shelf', 'note', 'reel'].forEach((k, i) => { if (g.chapters[i]) g.chapters[i].img = `${D}${k}.jpg`; }); }
  const _sp = stampPic; stampPic = function (st) { return !S || S.g.xmas ? _sp(st) : STPIC.of(st) || STPIC.word(st, S.fam); }; }
/* 状态栏和胶囊跟着 light-sb 走，不让自动补对比度插手：它看不见画布底色，会把浅底上的字也改成白 */
{ const free = () => ['.sb', '.cap'].forEach(q => { const e = ph() && ph().querySelector(':scope > ' + q); if (!e || 'noink' in e.dataset) return; e.dataset.noink = ''; e.querySelectorAll('[data-ink]').forEach(x => { x.style.removeProperty('color'); delete x.dataset.ink; }); });
  const _sl = setLook; setLook = function () { const r = _sl.apply(this, arguments); free(); return r; }; }
