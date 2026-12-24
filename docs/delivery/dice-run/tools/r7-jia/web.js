/* 网页那边：把原型跳到一步，走假时间，截图，量数。 */
'use strict';
const fs = require('fs'), path = require('path');
const SHOT = process.env.DICE_SHOT, { SITE, launch, openPage } = require(path.join(SHOT, 'browser.js'));
const SEED = 'let sd=7;Math.random=()=>(sd=sd*48271%2147483647)/2147483647;', VT = `const ga=document.getAnimations.bind(document);document.getAnimations=()=>ga().filter(a=>a.timeline instanceof DocumentTimeline);${fs.readFileSync(path.join(SHOT, 'vtime.js'), 'utf8')};window.__vt=makeVTime(true);${SEED}`;
async function openWeb(browser, site, q) {
  const { page, errors, close } = await openPage(browser, { w: 1440, h: 1000, scale: q.scale || 1, mounts: { '/': site } });
  await page.addInitScript(VT); await page.goto(SITE + '/index.html'); await page.waitForFunction(() => window.RP && document.fonts.status === 'loaded', null, { polling: 50, timeout: 60000 });
  const go = (ms, f) => page.evaluate(([n, k]) => window.__vt.adv(n, k || (n > 600 ? 48 : 16)), [ms, f]);
  await page.evaluate(() => { while (GAMES.length < 5) GAMES.push(GAMES[0]); }); await go(64);
  if (q.W || q.H) await page.addStyleTag({ content: `#ph{width:${q.W || 390}px!important;height:${q.H || 844}px!important}` });
  await page.evaluate(q => {
    if (q.reduced) document.querySelector('#ph').classList.add('reduced');
    const D = DICE.open; DICE.open = o => { if (q.stat) Object.assign(ST(), q.stat); if (q.bonus) o.bonus = Array.from({ length: q.bonus }, () => ({ k: 'hp', n: 1 })); if (q.say) o.say = q.say; const r = D(o); window.__me = DICE.cur; r.then(() => { window.__gone = 1; }); return r; };
    RP.set(0, q.look, q.pal == null ? 'default' : q.pal); if (q.clue) RUN.R().clue = q.clue; if (q.lead) RUN.R().lead = q.lead; RP.go(q.kind || 'start', '');
  }, q);
  const me = { page, errors, close, go, phone: page.locator('#ph'),
    st: () => page.evaluate(() => { const m = window.__me; if (window.__gone) return 'gone'; if (document.querySelector('#ph .dz__pts')) return 'points'; if (document.querySelector('#ph .dz__paper.mine')) return 'read'; return m ? m.st : ''; }),
    async until(s, f = 48) { for (let i = 0; i < 900; i++) { if ([].concat(s).includes(await me.st())) return; await go(f, f); } throw new Error(`没走到 ${s}，停在 ${await me.st()}`); },
    cast: n => page.evaluate(n => { DICE.force = n; window.__me.cast(); }, n),
    ready: () => page.evaluate(async () => { await document.fonts.ready; await Promise.all([...document.querySelectorAll('#ph img')].map(i => i.decode().catch(() => {}))); await window.__vt.paint(); await window.__vt.paint(); }),
    async shot(f) { await me.ready(); await me.phone.screenshot(Object.assign({ path: f }, /jpg$/.test(f) ? { type: 'jpeg', quality: 90 } : {})); } };
  if ((q.kind || 'start') === 'mid') { await go(1100); await page.evaluate(() => document.querySelector('#ph .dz-dot').click()); }
  return me;
}
module.exports = { openWeb, launch };
/* 量一屏上所有的字：先照常拍，再把字全变透明拍一张 */
const TEXTS = { 时间: '.sb>span', 信号电量: '.sb__r', 返回: '.cb', 标题: '.tophd__t', 胶囊: '.cap', 大字: '.dz__lead', 气泡: '.pm__bub:not(.off)', 纸条: '.dz__paper', 按钮: '.dz__btn:not(.sr)', 点数: '.dz__nums b', 点数名: '.dz__nums span', 加几: '.dz__b b' };
async function ink(w, name, texts = TEXTS) {
  const fs = require('fs'); await w.ready();
  const list = await w.page.evaluate(t => { const p = document.querySelector('#ph').getBoundingClientRect(), o = []; for (const k in t) document.querySelectorAll('#ph ' + t[k]).forEach(e => { const r = e.getBoundingClientRect(), s = getComputedStyle(e); if (!r.width || s.visibility === 'hidden') return; for (let q = e; q && q.id !== 'ph'; q = q.parentElement) if (+getComputedStyle(q).opacity < .1) return; o.push({ k, t: e.textContent.slice(0, 14), size: parseFloat(s.fontSize), r: [r.left - p.left, r.top - p.top, r.width, r.height] }); }); return o; }, texts);
  fs.writeFileSync(name + '.json', JSON.stringify(list)); await w.phone.screenshot({ path: name + '-a.png' });
  const st = await w.page.addStyleTag({ content: Object.values(texts).map(s => `#ph ${s},#ph ${s} *`).join(',') + '{color:transparent!important;-webkit-text-fill-color:transparent!important;text-shadow:none!important;transition:none!important}' });
  await w.phone.screenshot({ path: name + '-b.png' }); await st.evaluate(e => e.remove());
}
Object.assign(module.exports, { ink, TEXTS });
