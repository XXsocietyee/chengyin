// 每一段分开量：处理器一帧几毫秒、几次绘制、几个三角形、传几张图、显存。显卡那一半在这台机器上是软件渲染，只拿来比哪一段重、改前改后差几倍
//   compare.js 里带 {"solo":1,"cost":"js"|"draw"|"stops"}
const med = (a, p = .5) => { a = a.slice().sort((x, y) => x - y); return a.length ? a[Math.min(a.length - 1, Math.floor(a.length * p))] : 0; };
module.exports = async (m, o, T) => {
  const P = { 飞进来: ['pass', 0, T.pass.open[0]], 掀开连翻: ['pass', T.pass.open[0], T.pass.rest[0]], 照片落: ['pass', T.pass.rest[0], T.pass.ms], 停着等盖章: ['pass', T.pass.ms, T.pass.ms + 900], 盖章: ['press', 0, T.press.ms], 再翻三张: ['tally', 0, T.tally.turn[1]], 清点: ['tally', T.tally.turn[1], T.tally.ms], 停着等回票夹: ['tally', T.tally.ms, T.tally.ms + 900], 合上: ['home', 0, T.home.go[0]], 退走: ['home', T.home.go[0], T.home.gone] };
  const slow = o.slow || 4;
  if (o.cost === 'js') {
    // 处理器：真的一帧一帧往下走，画完等显卡空了再走下一帧，只算 scene() 自己花的。再压慢几倍，当作中端手机
    const c = await m.context().newCDPSession(m);
    for (const k of [1, slow]) { await c.send('Emulation.setCPUThrottlingRate', { rate: k }); for (const [n, [s, a, b]] of Object.entries(P)) { const L = await m.evaluate(([s, a, b]) => { const L = []; for (let t = a; t < b; t += 50) L.push(miniFrame(s, t, 0).js); return L; }, [s, a, b]); console.log(`${k} 倍慢`, n, '中位', med(L).toFixed(2), '最慢 5%', med(L, .95).toFixed(2), '帧', L.length); } }
    return;
  }
  const R = {};
  for (const [n, [s, a, b]] of Object.entries(P)) { if (o.only && !o.only.includes(n)) continue; const L = await m.evaluate(([s, a, b, q]) => { const L = []; for (let t = a; t < b; t += q) L.push(miniFrame(s, t, 0)); return L; }, [s, a, b, o.step || 130]); R[n] = { 绘制: med(L.map((q) => q.calls)) + '，最多 ' + Math.max(...L.map((q) => q.calls)), 三角形: Math.round(med(L.map((q) => q.tris))) + '，最多 ' + Math.max(...L.map((q) => Math.round(q.tris))), 传图: Math.max(...L.map((q) => q.ups)), 显存MB: +(L[0].memory / 1048576).toFixed(1), 软件渲染整帧: Math.round(med(L.map((q) => q.all))) + '，最慢 5% ' + Math.round(med(L.map((q) => q.all), .95)) }; }
  console.log(JSON.stringify(R, null, 1).replace(/\n\s{2,}/g, ' '));
};
