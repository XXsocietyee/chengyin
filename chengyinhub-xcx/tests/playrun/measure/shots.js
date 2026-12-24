/* 每处一张最长的那句，左标准、右微信最大字。node shots.js [地方,…]   PET_PROTO=<site 目录>；图放 docs/shots/guide/fit。不是真机。
   掷骰那屏骰子要 webgl，先走 run-duel/test/shots.js 拍好两张，再用 node shots.js join <左> <右> <名字> 拼 */
'use strict';
const { PET, CUR, document } = globalThis;
const fs = require('fs'), path = require('path'), { chromium } = require('playwright'), { html, serve, SPOTS, mount } = require('./page.js'), { A40, A80 } = require('./corpus.js'), { SCENES } = require('../bubble/shots.js');
const OUT = process.env.OUT || path.join(__dirname, '../../../../docs/shots/guide/fit'), LOOKS = ['stardust', 'paper', 'survival', 'cyber'];
const LIST = {
  '故事角落-最长台词': ['故事角落', '快到了，我三只眼睛都看见了。', 'stardust'], '故事角落-作者40字': ['故事角落', A40, 'paper'], '故事角落-作者80字第一句': ['故事角落', A80, 'cyber'],
  做题答对: ['做题答对', '绕了一圈，找着了。', 'paper'], 做题答错: ['做题答错', '只剩一颗心了，慢慢来。', 'survival'], 只剩一颗心: ['只剩一颗心', '只剩一颗心了，慢慢来。', 'paper'], 做题能点: ['做题能点', '我闻到一条线索', 'stardust'], 继续上面: ['继续上面', '绕了一大圈，又绕了一小圈，总算找着了。', 'cyber'],
  提示条: { tip: 1, look: 'paper' }, 宠物模式: { scene: '宠物模式', look: 'stardust', say: '给信得过的人打个电话，或者拨 12356，有人会听你说。' }, 小游戏: { scene: '小游戏', look: 'paper', say: '还没到呢，往前走。' }, 恢复球: { scene: '恢复球', look: 'survival', all: 1 }, 聊天框: { scene: '聊天框', look: 'cyber' }
};
async function join(b, files, name) { const p = await b.newPage({ viewport: { width: 390 * 2 + 12, height: 867 }, deviceScaleFactor: 2 }), u = f => 'data:image/png;base64,' + (Buffer.isBuffer(f) ? f : fs.readFileSync(f)).toString('base64'); await p.setContent(`<style>body{margin:0;display:flex;gap:12px;background:#fff}img{width:390px;height:867px}</style>${files.map(f => `<img src="${u(f)}">`).join('')}`); await p.waitForTimeout(100); await p.screenshot({ path: path.join(OUT, name + '.jpg'), type: 'jpeg', quality: 80 }); await p.close(); }
(async () => {
  fs.mkdirSync(OUT, { recursive: true }); const b = await chromium.launch(); if (process.argv[2] === 'join') { await join(b, process.argv.slice(3, 5), process.argv[5]); return b.close(); }
  const s = await serve(html()), todo = process.argv[2] ? process.argv[2].split(',') : Object.keys(LIST), run = async () => { for (let k; (k = todo.shift());) {
    const q = LIST[k], two = []; for (const big of [1, 1.3]) { const p = await b.newPage({ viewport: { width: 400, height: 900 }, deviceScaleFactor: 2 }); p.on('pageerror', e => console.log(k, e.message)); await p.goto(`http://127.0.0.1:${s.address().port}/mini`);
      if (Array.isArray(q)) { const S = SPOTS[q[0]], [m, a] = S.call(q[1]); await mount(p, q[0], q[2], 390, 867, big); await p.evaluate(async ([m, a, go]) => { PET.call(m, ...a); await PET.go(go); }, [m, a, S.go || 600]); }
      else if (q.tip) await p.evaluate(async ([look, v]) => { window.BIG = 16 * v; PET.mount('pages/playrun/components/q-shell/index', { show: false, look, pal: 'default' }, { w: 390, h: 867, bg: PET.bg(look, 'default') }); const s = window.CUR.self; s.setData({ on: true, dice: true, f: { tipTop: 120 } }); s._tip(true); await PET.go(600); }, [q.look, big]);
      else { const S = require('../bubble/shots.js'), run2 = q.all ? { run: require('../../../pages/playrun/components/run-ball/demo.js').RUN.all } : {}; await p.evaluate(v => { window.BIG = 16 * v; }, big); const old = SCENES[q.scene]; SCENES[q.scene] = { ...old, p: { ...old.p, ...run2 }, ...(q.say && { call: ['speak', [[q.say], { ms: 9000 }]] }) }; await S.mount(p, q.look, 'default', q.scene, 390, 867); SCENES[q.scene] = old; }
      await p.evaluate(() => Promise.all([...document.images].map(i => i.complete || new Promise(r => { i.onload = i.onerror = r; })))); two.push(await p.locator('#phone').screenshot()); await p.close(); }
    await join(b, two, k); console.log(k); } };
  await Promise.all([run(), run()]); await b.close(); s.close();
})().catch(e => { console.error(e); process.exit(1); });
