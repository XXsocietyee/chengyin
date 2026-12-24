'use strict';
// 护照演的那几段，除了按钮，和改之前逐点比：同一个时刻，改前改后各画一格。BEFORE=改之前的仓库 node film.js cyber
const { execFileSync } = require('child_process');
const AT = [['pass', 0], ['pass', 700], ['pass', 1500], ['pass', 2000], ['pass', 3000], ['pass', 4600], ['pass', 5600], ['press', 300], ['press', 640], ['press', 1500], ['tally', 700], ['tally', 2400], ['tally', 3420], ['home', 500], ['home', 1600], ['home', 2300], ['home', 3000], ['home', 3760]];
if (process.env.ONE) (async () => {
  const k = await require('./ms.js').lab(), R = await k.page.evaluate(async ([l, at]) => { const x = await window.LAB.open(l), out = []; for (const [n, t] of at) { x.book.scene(n, t); const d = x.read(); let h = 5381, z = 0; for (let i = 0; i < d.length; i += 1) { h = (h * 33 ^ d[i]) >>> 0; z += d[i]; } out.push(`${h}-${z}`); } return out; }, [process.argv[2], AT]); console.log(JSON.stringify(R)); await k.end(); process.exit();
})(); else { const run = (ROOT) => JSON.parse(execFileSync(process.execPath, [__filename, process.argv[2]], { env: { ...process.env, ONE: 1, ROOT } })), a = run(process.env.BEFORE), b = run(require('path').join(__dirname, '..')), bad = AT.filter((_, i) => a[i] !== b[i]); console.log(process.argv[2], AT.length, '个时刻，不一样的', bad.length, bad.join(' ')); }
