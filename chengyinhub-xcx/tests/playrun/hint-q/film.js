#!/usr/bin/env node
'use strict';
// 每一步的示范拍三格（没动、演到一半、演完），改前改后并排：node tests/playrun/hint-q/film.js --before 改以前那一份 chengyinhub-xcx --out ../docs/dice-audit/hint-q [--only 名字] [--look 外观]
// 上排改前、下排改后，每排三格，走的是同一只手、同样多的毫秒：停手那一刻、改后演到一半的那一刻、演完以后。
const fs = require('fs'), path = require('path'), L = require('./look.js'), { bundle } = require('../../../scripts/dice-shot/bundle.js');
const HANDS = bundle(path.join(__dirname, 'hands.js'), 'HANDS');
// 名字 → [场景, hands.js 里的题, 哪一步, 中间那格抓在演到几成]
const ROWS = { 选择点过一下: ['pick4', 'choice', '点过一下', 0.25], 多选选好没提交: ['multi4', 'multi', '选好了没提交'], 选图圈到一半: ['image4', 'image', '圈到一半松手'], 选字刚打开: ['spell2', 'spell', '刚打开'], 选字填满没擦: ['spell2', 'spell', '填满没擦'], 选字擦了一点: ['spell2', 'spell', '擦了一点停手'], 排序挪过没捋: ['order3', 'order', '挪过一条没捋'], 连线点起没放: ['match2', 'match', '点起一条没放'], 分类划到一半: ['sort4', 'sorting', '划到一半松手', 0.25], 分类分好没到底: ['sort4', 'sorting', '每条都分好了，线还没到底', 0.55], 分类没撕: ['sort4', 'sorting', '划到底了没撕'], 剧情描到一半: ['story2', 'story', '描到一半松手', 0.5] };
const step = async (p, ms) => { await p.evaluate((n) => { window.FAST = true; const S = window.SHOT; return S.to(S.t + n); }, ms); };
// 截一格：把停着的画布也重画一遍
async function shot(p) { await L.paint(p); await p.waitForTimeout(250); return p.screenshot({ type: 'png' }); }
async function hand(p, kind, say) {
  await p.addScriptTag({ content: HANDS });
  await p.evaluate(async ([k, s]) => {
    window.FAST = true; const S = window.SHOT, P = S.live; P.go = (ms) => S.to(S.t + ms);
    const t = (q) => ({ identifier: 1, clientX: q[0], clientY: q[1], pageX: q[0], pageY: q[1] }), ev = (q, up) => ({ touches: up ? [] : [t(q)], changedTouches: [t(q)], timeStamp: S.t, currentTarget: { dataset: {} } });
    P.down = (q) => { P.kid().onDown(ev(q)); P.s.onTouch(ev(q)); }; P.move = (q) => P.kid()[k === 'order' ? 'onDrag' : 'onMove'](ev(q)); P.up = (q) => P.kid().onUp(ev(q, true));
    await HANDS.STEPS.find((x) => x[0] === k && x[1] === s)[2](P); window.PLAYING = () => HANDS.playing(P, k);
  }, [kind, say]);
}
async function three(b, root, name, look, w, h, at) {
  const [scene, kind, say, mid = 0.45] = ROWS[name], p = await L.page(b, root, scene, look, w, h), out = [];
  if (say !== '刚打开') await step(p, 4600); await hand(p, kind, say);
  if (say !== '刚打开') await step(p, 700); out.push(await shot(p));
  if (!at) { at = [0, 0]; let t = 0; while (say !== '刚打开' && t < 2000 && (await p.evaluate(() => window.PLAYING()))) { await step(p, 60); t += 60; }   // 松手以后正在退回去的不算
    for (; t < 6000 && !(await p.evaluate(() => window.PLAYING())); t += 60) await step(p, 60); let n = 0; for (; n < 6000 && (await p.evaluate(() => window.PLAYING())); n += 60) await step(p, 60); await p.close(); return [t, n]; }
  await step(p, at[0] + at[1] * mid); out.push(await shot(p)); await step(p, at[1] * (1 - mid) + 500); out.push(await shot(p)); await p.close(); return out;
}
(async () => {
  const b = await L.launch(), only = L.arg('--only', Object.keys(ROWS).join()).split(','), looks = L.arg('--look', Object.keys(L.LOOKS).join()).split(','), jobs = [], [w, h] = L.arg('--size', '390x844').split('x').map(Number); fs.mkdirSync(L.OUT, { recursive: true }); L.html(L.WAS); L.html(L.HERE);
  only.forEach((name) => looks.forEach((look) => jobs.push(async () => {
    const at = await three(b, L.HERE, name, look, w, h); console.log(name, L.LOOKS[look], `停手 ${((at[0] + 700) / 1000).toFixed(1)} 秒开始，演 ${(at[1] / 1000).toFixed(1)} 秒`);
    const c = []; for (const [root, say] of [[L.WAS, '改前'], [L.HERE, '改后']]) (await three(b, root, name, look, w, h, at)).forEach((x, i) => c.push([`${say} · ${L.LOOKS[look]} · ${['没动', '演到一半', '演完'][i]}`, x]));
    await L.sheet(b, `示范-${name}-${L.LOOKS[look]}`, c, 300, 3);
  })));
  try { await L.pool(jobs, 3); } finally { await b.close(); }
  console.log(L.errs.length ? `报错：\n${[...new Set(L.errs)].join('\n')}` : '没有报错');
})().catch((e) => { console.error(e); process.exit(1); });
