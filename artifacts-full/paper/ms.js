// 量时间，单独跑：开书多久（ROOT=<别的检出> 就量那一份）、备一个跨页多久、最长一格、从头翻到尾再翻回来每格发指令几毫秒、显存、半路走人和放掉以后还剩多少
const { launch } = require('./kit.js'), names = (process.argv[2] || '全有,全无,十二站').split(','), mid = (a) => a.slice().sort((x, y) => x - y)[a.length >> 1].toFixed(0);
(async () => {
  const k = await launch(), old = !!process.env.ROOT;
  for (const name of names) {
    const T = []; let p, info; for (let i = 0; i < 4; i += 1) { if (p) await p.context().close(); ({ p, info } = await k.open({ name })); if (i) T.push(info.all); }
    const l = Object.entries(info.laps).filter(([, v]) => v[1] > 40).map(([n, v]) => `${n}${v[1]}`).join(' '); console.log(`${name} 开书 ${mid(T)} 毫秒（三次 ${T.join('、')}），开完占 ${info.MB[0]} MB；一格过 40 的：${l}`); if (process.env.LAPS) console.log(JSON.stringify(info.laps)); if (old) continue;
    const r = await p.evaluate(async (n) => {
      const A = [], F = []; let top = 0, had = new Set(); const want = async (i) => { for (const j of [i, i - 1, i + 1]) if (j >= 0 && j < n && !had.has(j)) { const q = await fetchSheet(j); A.push(q); had.add(j); } for (const j of [...had]) if (j < i - 1 || j > i + 1) { book.drop(j); had.delete(j); } top = Math.max(top, had.size); };
      const turn = (s) => { for (let u = 0; u <= 20; u += 1) { const t = performance.now(); book.shot({ a: 7, low: s + 1, leaves: [...(s ? [{ i: s - 1, t: 172.4, k: 0, tw: 0, rest: true }] : []), { i: s, t: 172.4 * u / 20, k: .002, tw: .1 }], cast: [90, 45, .4], shade: [90, 45, .4], clock: 1e4 }); F.push(performance.now() - t); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4)); } };
      for (let s = 0; s <= n; s += 1) { await want(s); turn(s); } for (let s = n; s >= 0; s -= 1) { await want(s); turn(s); }
      F.sort((a, b) => a - b); const e = gl.getError(); const going = book.load(0).catch(() => 'x'); book.off(); await going; await new Promise((q) => setTimeout(q, 100)); return { A, F: [F[F.length >> 1], F[F.length - 1]], top, peak: M.peak / 1048576, left: M.now, e, e2: gl.getError() };
    }, info.n);
    if (r.A.length) console.log(`  备一个跨页（两面）中位 ${mid(r.A.map((q) => q[0]))} 毫秒，最慢 ${Math.max(...r.A.map((q) => q[0])).toFixed(0)}，最长一格 ${Math.max(...r.A.map((q) => q[1])).toFixed(0)}`); console.log(`  手翻一格发指令 中位 ${r.F[0].toFixed(2)} 最慢 ${r.F[1].toFixed(2)}；同时最多 ${r.top} 张；显存最高 ${r.peak.toFixed(1)} MB；备到一半放掉以后剩 ${r.left} 字节；错误码 ${r.e} ${r.e2}`);
  }
  // 备书备到一半人走了
  const { p } = await k.open({ name: '一站' }), gone = await p.evaluate(async () => { const L = []; for (const n of [3, 15, 30, 45]) { let c = 0; const b = M.now; try { await load(DIR + 'paper.js').open({ ...opened, alive: () => (c += 1) < n }); L.push('没停'); } catch (e) { L.push(M.now - b); } } return L; }); console.log('半路走人多占', gone.join(' '));
  const s = await k.open({ name: '全有', still: true }); await s.p.evaluate(() => { ['pass', 'press', 'tally', 'home'].forEach((n) => book.scene(n, 0)); if (gl.getError()) throw new Error('减弱动态报错'); });
  await k.close(); console.log(k.errs.length ? k.errs.join('\n') : '没有报错');
})().catch((e) => { console.error(e); process.exit(1); });
