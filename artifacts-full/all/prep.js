// 开书要多久，改前改后轮着各开几次取中位：node prep.js <改前的仓库根> <改后的仓库根> <样例名> [几次]。一次只开一本，免得互相抢
const { fork } = require('child_process'), { launch } = require('./kit.js'), [, , a, b, name, n = '4'] = process.argv;
if (process.send) (async () => { const k = await launch(); process.on('message', async (look) => { try { const { p, info } = await k.open({ look, name: process.env.NAME }); await p.close(); process.send(info); } catch (e) { process.send({ all: -1, laps: {}, MB: [0, 0], err: e.message }); } }); process.send('ok'); })();
else (async () => {
  const kids = await Promise.all([a, b].map((r) => new Promise((ok) => { const c = fork(__filename, [], { env: { ...process.env, ROOT: r, NAME: name } }); c.once('message', () => ok(c)); }))), ask = (c, look) => new Promise((ok) => { c.once('message', ok); c.send(look); }), mid = (L) => L.sort((x, y) => x - y)[L.length >> 1];
  for (const look of ['survival', 'paper', 'stardust', 'cyber']) { const R = [[], []]; for (let i = 0; i < +n; i += 1) for (const j of i % 2 ? [1, 0] : [0, 1]) R[j].push(await ask(kids[j], look)); console.log(look, name, ['改前', '改后'].map((w, j) => `${w} ${mid(R[j].map((q) => q.all))} 毫秒，一步最长 ${mid(R[j].map((q) => Math.max(0, ...Object.values(q.laps).map((l) => l[1]))))}，显存最高 ${mid(R[j].map((q) => q.MB[1]))}MB${R[j][0].err ? ' ' + R[j][0].err : ''}`).join('；')); }
  process.exit(0);
})();
