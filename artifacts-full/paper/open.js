// 开书多久，新旧轮着量，去掉头一次。node open.js <旧的检出>
const { spawnSync } = require('child_process'), mid = (a) => a.slice().sort((x, y) => x - y)[a.length >> 1];
if (process.argv[2] === 'one') { const { launch } = require('./kit.js'); (async () => { const k = await launch(), R = {}; for (const name of ['全有', '全无', '十二站']) { R[name] = []; for (let i = 0; i < 5; i += 1) { const { p, info } = await k.open({ name }); if (i) R[name].push(info.all); await p.context().close(); } } await k.close(); console.log(JSON.stringify(R)); })(); } else {
  const run = (ROOT) => JSON.parse(spawnSync('node', [__filename, 'one'], { env: { ...process.env, ...(ROOT && { ROOT }) } }).stdout), A = {}, B = {}, put = (o, r) => Object.entries(r).forEach(([k, v]) => { o[k] = (o[k] || []).concat(v); });
  for (let i = 0; i < 2; i += 1) { put(A, run(process.argv[2])); put(B, run()); } Object.keys(A).forEach((k) => console.log(`${k} 旧 ${mid(A[k])} 新 ${mid(B[k])} 毫秒（各 ${A[k].length} 次的中位）`)); }
