#!/usr/bin/env node
/* 真的 run-duel 组件截图：左 WebGL 那颗，右预先画好的这颗。
   node tools/run-die-film/shots.js --root <打了 duel-index.patch 的一份仓库> --pets <宠物图目录，按 宠物/动作@stage.webp> --out <目录> [--only stardust-default,paper-yellow]
   图先用 make.js 出到 out/。右边那颗是把浏览器的 WebGL 关掉，让它自己走「没有 WebGL」那条路换上的，不是硬塞的。 */
const fs = require('fs'), path = require('path'), arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i < 0 ? d : process.argv[i + 1]; };
const root = path.resolve(arg('root')), out = path.resolve(arg('out')), pets = arg('pets', ''), SHOT = path.join(root, 'chengyinhub-xcx/scripts/dice-shot'), DUEL = path.join(root, 'chengyinhub-xcx/pages/playrun/components/run-duel');
const {buildPage} = require(path.join(SHOT, 'page.js')), {SITE, launch, openPage} = require(path.join(SHOT, 'browser.js')), {PET_BASE} = require(path.join(DUEL, '../../skins/assets-manifest.js'));
const FILM = path.join(__dirname, 'out'), book = JSON.parse(fs.readFileSync(path.join(FILM, 'manifest.json'), 'utf8')), errs = [];
/* 一局一局走，走到哪拍到哪 */
const PLAYS = [
  {kind: 'first', dice: [15], plan: [['wait'], ['go', 900], ['shot', '1开局'], ['grab', 60, -130], ['shot', '2拿在手里'], ['up'], ['go', 640], ['shot', '3滚'], ['until', 'sum'], ['go', 260], ['shot', '4停'], ['until', 'done'], ['shot', '5赢']]},
  {kind: 'mid', dice: [4], deeds: [], clue: false, stat: {hp: 2, sta: 4, luck: 0}, plan: [['wait'], ['cast'], ['until', 'done'], ['shot', '6输']]},
  {kind: 'mid', dice: [20], plan: [['wait'], ['cast'], ['until', 'done'], ['shot', '7掷出20']]},
  {kind: 'mid', dice: [3], stat: {hp: 5, sta: 4, luck: 5}, plan: [['wait'], ['go', 900], ['shot', '8五颗幸运'], ['cast'], ['until', 'done'], ['shot', '9落在幸运面']]},
  {kind: 'mid', dice: [18], plan: [['wait'], ['cast'], ['until', 'done'], ['shot', '合计26']]},
  {kind: 'mid', dice: [17], roll: true, plan: [['wait'], ['go', 900], ['cast'], ['strip', 12]]},
  {kind: 'mid', dice: [13], lose: true, plan: [['wait'], ['go', 900], ['cast'], ['go', 500], ['shot', '换1还是WebGL'], ['lose'], ['go', 16], ['shot', '换2刚丢'], ['go', 120], ['shot', '换3换上了'], ['until', 'sum'], ['go', 300], ['shot', '换4停']]}
];
const html = buildPage(DUEL, true).html.replace('const stage = this._s = createStage(', 'const stage = this._s = Object.__stage = createStage(').replaceAll('icons: c.icons || {} }', 'icons: c.icons || {}, film: c.film }').replace(/module\.exports = \{ createServer, CASES[^\n]*/g, m => `${m} if (Object.__film) { scenes.film = one(Object.__film, {}); Object.__reply = reply; }`);
async function play(browser, set, side, q) {
  const [look, pal] = set.split('-'), {page, errors, close} = await openPage(browser, {w: 390, h: 844, scale: 1, mounts: {'/page.html': html, '/film': FILM}});
  try {
    if (side === 'film') await page.addInitScript(() => { const g = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (k, ...a) { return /webgl/.test(k) ? null : g.call(this, k, ...a); }; });
    await page.route(PET_BASE + '**', r => { const f = path.join(pets, new URL(r.request().url()).pathname.split('/').slice(-2).join('/')); return fs.existsSync(f) ? r.fulfill({contentType: 'image/webp', body: fs.readFileSync(f), headers: {'access-control-allow-origin': '*'}}) : r.abort(); });
    await page.goto(SITE + '/page.html'); const film = {manifest: book, base: SITE + '/film/' + set + '/'};
    await page.evaluate(async ([c, look, pal]) => { Object.__film = c; DEMO.scenes.film = DEMO.one(c, {}); await SHOT.open({scene: 'film', look, pal, pet: 'peng', w: 390, h: 844, force: ['pet']}); }, [{...q, plan: 0, film}, look, pal]);
    const go = ms => page.evaluate(n => SHOT.vt.adv(n, 16), ms), srv = () => page.evaluate(() => SHOT.live.step({server: (r, a) => Object.__reply(r, a)})), st = () => page.evaluate(() => Object.__stage && Object.__stage.flow.st);
    const shot = async name => { await page.evaluate(() => SHOT.live.ready()); await page.locator('#phone').screenshot({path: path.join(out, `${set}~${name}~${side}.png`)}); };
    const until = async s => { for (let i = 0; i < 300; i++) { if ([].concat(s).includes(await st())) return; await go(32); await page.evaluate(() => SHOT.live.ready()); } throw new Error('没走到 ' + s + '，停在 ' + await st()); };
    for (const [k, a, b] of q.plan) {
      if (k === 'wait') await until('wait'); else if (k === 'go') await go(a); else if (k === 'until') await until(a); else if (k === 'shot') await shot(a);
      else if (k === 'cast') { await page.evaluate(() => SHOT.live.step({call: ['onCast']})); await srv(); }
      else if (k === 'grab') await page.evaluate(async ([dx, dy]) => { const s = Object.__stage, p = s.die.at(); s.hand.down({x: p.x, y: p.y}); for (let i = 1; i <= 14; i++) { s.hand.move({x: p.x + dx * i / 14, y: p.y + dy * i / 14}); await SHOT.vt.adv(32); } }, [a, b]);
      else if (k === 'up') { await page.evaluate(() => Object.__stage.hand.up(false)); await srv(); }
      else if (k === 'lose') await page.evaluate(() => { const c = document.querySelector('#phone canvas.dz__cv') || [...document.querySelectorAll('#phone canvas')].pop(), g = c.getContext('webgl'); g.getExtension('WEBGL_lose_context').loseContext(); });
      else if (k === 'strip') for (let i = 0; i < a; i++) { await shot('连' + String(i).padStart(2, '0')); await go(192); }
    }
    const log = await page.evaluate(() => ({film: !!Object.__stage.scene.film, n: Object.__stage.flow.cur && Object.__stage.flow.cur.n, rep: SHOT.report().errors, peak: Object.__stage.scene.art && Object.__stage.scene.art.peak})); console.log(set, side, q.kind, q.dice[0], JSON.stringify(log)); errors.concat(log.rep).slice(0, 3).forEach(e => { errs.push(e); console.log('  报错', String(e).slice(0, 300)); });
  } catch (e) { errs.push(e); console.log(set, side, q.kind, q.dice[0], '坏了', e.message.slice(0, 400)); } finally { await close(); }
}
(async () => {
  fs.mkdirSync(out, {recursive: true}); const b = await launch(), jobs = []; const PICK = arg('sides', 'gl,film').split(','), sets = arg('only', 'stardust-default,paper-yellow').split(',');
  const few = arg('dice', '').split(',').filter(Boolean).map(Number), list = few.length ? PLAYS.filter(q => few.includes(q.dice[0])) : PLAYS;
  for (const s of sets) for (const side of PICK) for (const q of list) if (!(q.lose && side === 'film')) jobs.push([s, side, q]);
  const lane = async () => { for (let j = jobs.shift(); j; j = jobs.shift()) await play(b, ...j); }; await Promise.all([lane(), lane(), lane()]); await b.close(); process.exit(errs.length ? 1 : 0);
})();
