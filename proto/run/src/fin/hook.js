/* 把上面几屏接进这一局。【finale 组长】圣诞颂歌不走这里 */
{ const _fin = finale; finale = function () { if (!S || S.g.xmas || FIN.off) return _fin.apply(this, arguments); return FIN.out(); };
  const _br = showBrief; showBrief = function () { if (!S || S.g.xmas || FIN.off) return _br.apply(this, arguments); WALLET.show({trip: FIN.trip()}); };
  const _ps = playStop; playStop = function (s, cb) { return _ps(s, function () { const d = new Date(); s.at = s.at || String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); return cb && cb.apply(this, arguments); }); }; }
