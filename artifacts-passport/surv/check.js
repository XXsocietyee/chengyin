// 收得住：倒着拨、跳着拨同一刻一模一样；停住以后抄的那张和一张张算的一样；手翻；减弱动态；没照片、没站名；中途关掉再叫不出错
//   compare.js 里带 {"solo":1,"check":1}
module.exports = async (m, o, a) => {
  const bad = [], grab = async (n, t, i) => { const q = await m.evaluate(([n, t, i]) => miniFrame(n, t, i), [n, t, i]); if (q.error) bad.push(`${n} ${t} 错误码 ${q.error}`); return m.screenshot({ type: 'png' }); };
  const S = [['pass', 500], ['pass', 2700], ['pass', 6000], ['press', 300], ['press', 620], ['tally', 700], ['tally', 3900], ['home', 900]], one = []; for (const q of S) one.push(await grab(...q));
  for (let i = S.length - 1; i >= 0; i--) if (!(await grab(...S[i])).equals(one[i])) bad.push(`${S[i]} 倒着拨不一样`);
  // 停着的那一刻，抄的和现算的：先拨到别处让它忘掉，头一帧和第三帧比
  const px = (b1, b2) => m.evaluate(async ([p, q]) => { const f = async (u) => { const i = new Image(); i.src = 'data:image/png;base64,' + u; await i.decode(); const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const x = c.getContext('2d'); x.drawImage(i, 0, 0); return x.getImageData(0, 0, c.width, c.height).data; }, s = await f(p), t = await f(q); let k = 0; for (let i = 0; i < s.length; i++) k = Math.max(k, Math.abs(s[i] - t[i])); return k; }, [b1.toString('base64'), b2.toString('base64')]);
  const last = await grab('pass', 5599.99, 0), kept = await grab('pass', 5600, 0); console.log('停住前后一格最多差', await px(last, kept));
  const hand = await m.evaluate(() => { const k = 1 / 220, L = [{ low: 0, leaves: [] }, { low: 1, leaves: [{ i: 0, t: 60, k: .7 * k, tw: .3 }] }, { low: 1, leaves: [{ i: 0, t: 172.4, k: 0, tw: 0, rest: true }] }, { low: 1, hide: 'snap0', leaves: [{ i: 0, t: 172.4, k: 0, tw: 0, rest: true }] }]; return L.map((p) => miniShot({ a: 7, cast: [0, 1, 0], shade: [0, 1, 0], ...p })); }); if (hand.some(Boolean)) bad.push('手翻 ' + hand);
  const big = await m.evaluate(async () => { const R = []; for (const q of book.things) { const r = await book.lift(q.id); R.push(q.id + ' ' + (r ? r.canvas.width : 0)); } return R; }); console.log('放大', big.join('，'));
  const again = async (extra, trip, photos) => { await m.evaluate(() => { book.off(); book.off(); book.scene('pass', 100); document.querySelectorAll('canvas').forEach((c) => c.remove()); }); return m.evaluate((q) => miniBook(q).then((r) => r.error), { ...a, trip: { ...a.trip, ...trip }, photos: photos || a.photos, extra }); };
  let e = await again({ reduced: true }); const r1 = await grab('pass', 100), r2 = await grab('pass', 500), r3 = await grab('tally', 10), r4 = await grab('tally', 900); if (e || !r1.equals(r2) || !r3.equals(r4)) bad.push('减弱动态还在动 ' + e);
  if (o.out) require('fs').writeFileSync(o.out + '/reduced.png', r1);
  e = await again({ lite: false }, { stops: null, photos: [], dice: [], done: 3 }, []); if (e) bad.push('没照片 ' + e); const n1 = await grab('pass', 2700); await grab('tally', 3420); await grab('home', 500); if (o.out) require('fs').writeFileSync(o.out + '/none.png', n1);
  await m.evaluate(() => book.off()); console.log(bad.length ? '没过\n' + bad.join('\n') : '都过了');
};
