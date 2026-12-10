// 原型对齐(2026-12-07):把官方主题快照转成游玩页 applyPreviewData 要的形状,喂真内容进 DevTools 截图,
// 与 HTML 原型(web/mp.html)同状态对比。dev-only,不进包(scripts/_* 在 packOptions 外,.gitignore 单独放行本文件)。
//
// 用法:
//   node scripts/_shot_parity.js --dump <outDir>          只导出 5 个主题的 fixture JSON
//   NODE_PATH=chengyinhub-xcx/node_modules WX_AUTO_PORT=9451 OUT=<dir> node scripts/_shot_parity.js [themeName...]
//     → <OUT>/mp-<theme>-{gate0,gate1,gate2,read,read2,finale0,finale1,finale2}.png
// 图:把原型的 web/assets/covers|chapters/*.jpg 拷进 scripts/_fixtures/parity/(gitignore 覆盖,不进仓),
//     再在那个目录起 `python3 -m http.server 8765 --bind 127.0.0.1`(DevTools 详情里勾「不校验合法域名」)。
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..', '..');
const SNAP = path.join(ROOT, 'docs/handoff/official-20-topics-snapshot.json');
// scripts/ 在 packOptions.ignore 里,DevTools 不伺服它:起一个本地静态服务(python3 -m http.server 8765 于 _fixtures/parity)
const IMG = process.env.PARITY_IMG_BASE || 'http://127.0.0.1:8765/';
const HAS_IMG = fs.existsSync(path.join(__dirname, '_fixtures/parity'));

// 与原型 GAMES 同一组主题与外观(web/src/world/data.js 的 look,调色板键大写成小程序枚举);story.keep / mark = 原型 finale.js THEME_REWARD(通关页标题与纪念卡印记)
const THEMES = {
  一猫三主: { cityName: '上海', id: '9914601', look: { style: 'STARDUST', palette: 'DEFAULT', story: { year: 1930, guide: '白袜团长', keep: '收下白袜团长的小鱼干签', mark: '猫爪印', open: '喵。你也是来找我的？先说好，下午三点我要去永嘉路墙根晒太阳。', povs: ['周伯', '林眠', '小苏'] } }, city: [31.2096, 121.4505] },
  迟到情书: { cityName: '天津', id: '9913301', look: { style: 'PAPER', palette: 'YELLOW', story: { year: 1925, guide: '慢邮差老周', keep: '收下这封终于送到的信', mark: '邮戳', open: '这封信在我包里压了很久了。你帮我一起把它送到，好不好？' } }, city: [39.1196, 117.2017] },
  七封信: { cityName: '上海', id: '9913601', look: { style: 'PAPER', palette: 'BLUE', story: { year: 1937, guide: '海关大钟', keep: '收下第七张明信片', mark: '外滩', open: '当——。我在外滩数了快一百年的整点。七张明信片，你找到第几张了？' } }, city: [31.2165, 121.4365] },
  爷爷的画: { cityName: '杭州', id: '9914001', look: { style: 'SURVIVAL', palette: 'BLUE', climate: 'RAIN', times: ['NOON', 'DUSK', 'NIGHT'], story: { year: 1138, guide: '爷爷', keep: '收下爷爷那半幅画', mark: '画押', open: '你拿着我的画来啦？那半幅留白，我一直想等人帮我补上。' } }, city: [30.2590, 120.1480] },
  旧物罢工: { cityName: '上海', id: '9914301', look: { style: 'CYBER', palette: 'DEFAULT', story: { year: 1984, guide: '老电表', keep: '收下修好的怀表', mark: '维修单', open: '同志你好。本表已正式罢工，诉求清单贴在窗台上，请你过目。' } }, city: [31.2240, 121.4680] },
};

const img = (name) => (HAS_IMG && fs.existsSync(path.join(__dirname, '_fixtures/parity', name)) ? IMG + name : '');
/* r7c 站点卡:编辑器试玩里每站的玩法由服务端随节点下发成 previewKit(= 会话视图经 pickPlayKit 挑出的那一屏);
 * 官方快照没有,游玩页就只剩一张空的高级玩法壳(标题 · 进行中 · 继续故事)。这里用快照里本站的 adv 拼出服务端会给的
 * playKit 段,交给游玩页自己的 pickPlayKit —— 选项只给 id / 文案,**对错与反馈不进客户端**(判定只在服务端)。 */
function previewKitOf(n) {
  const a = n.adv || {}; const pk = {};
  if (a.qa && a.qa.enabled) pk.qa = Object.assign({}, a.qa, { options: (a.qa.options || []).map((o) => ({ id: o.id, label: o.label })) });
  if (a.photoCheck && a.photoCheck.enabled) pk.photoCheck = a.photoCheck;
  if (!Object.keys(pk).length) return null;
  const { pickPlayKit } = require('../pages/play/utils/playkit-view.js');
  return pickPlayKit({ sessionId: 'preview', version: 0, status: 'RUNNING', nodeId: n.id, present: 'inline', playKit: pk }, new Date());   // 官方主题都是故事流:玩法铺在正文里(原型 nextCard 下就地开玩)
}
const vmOf = (n) => { const a = n.adv || {}; if (a.photoCheck && a.photoCheck.enabled) return 2; if (n.optionJson || n.options) return 3; return n.questionAnswer || n.correctAnswer ? 1 : 0; };

function convert(name) {
  const meta = THEMES[name];
  const t = JSON.parse(fs.readFileSync(SNAP, 'utf8')).find((x) => x.name === name);
  if (!t) throw new Error('snapshot has no ' + name);
  const cover = img(t.id + '.jpg');
  const chapters = t.chapters.map((c, i) => {
    const end = /^结局/.test(c.name);
    const cimg = img(c.id + '.jpg') || cover;
    // media-asset: 引用在预览里取不到签名 URL:换成本章配图(原型同样只用章节图)
    const blocks = c.blocks.map((b) => (b.type === 'image' ? Object.assign({}, b, { url: cimg }) : b));
    return { id: c.id, chapterId: c.id, sortId: c.sortId, idxLabel: end ? '结局' : '第' + '一二三四五六七八九十'[i] + '章', name: c.name, description: c.description || '', imgArr: cimg, cover: cimg, blocks, ending: end };
  });
  const nodes = t.nodes.map((n, i) => {
    const [la, lo] = meta.city;
    return {
      nodeId: n.id, sortId: i + 1, chapterId: n.chapterId, name: n.name, address: n.address, description: n.description,
      storyText: n.storyText, gameTitle: n.tplTitle, question: n.questionName, answerReveal: n.answerReveal, hint: n.hint1, hint1: n.hint1 || '', hint2: n.hint2 || '',   // harness-r7:游玩页 normNode 读 hint1 / hint2(index.js:5443),只给 hint 时「看提示」永远不出
      photoRequireDesc: n.photoRequireDesc, validationMethod: vmOf(n), hasGame: true, advancedConfigJson: n.adv ? JSON.stringify(n.adv) : '',
      previewKit: previewKitOf(n), previewReadyForBase: false,
      latitude: la + Math.sin(i) * 0.002 + i * 0.0006, longitude: lo + Math.cos(i) * 0.002 + i * 0.0006,
      imgUrl: img(n.chapterId + '.jpg') || cover,
    };
  });
  return {
    topicId: t.id, topicName: t.name, topicDesc: t.subtitle, topicCover: cover, mode: 1, productType: 1, totalTime: t.totalTime, totalMileage: t.totalMileage, city: meta.cityName,
    look: meta.look, chapters: chapters.filter((c) => !c.ending), endings: chapters.filter((c) => c.ending), nodes,
    // 背包读数 = 原型 stats.js ST() 的开局状态(生命 5/5、体力 10/10、幸运 3/5、6 格);只在预览里经 applyPreviewData → _applyThemeView
    themeView: { sessionId: 'preview-' + t.id, scope: 'PERSONAL', inventoryEnabled: true, capacity: 6, used: 0, contents: [], hpEnabled: true, hp: 5, hpMax: 5, luckEnabled: true, luck: 3, luckMax: 5, stamina: 10, staminaMax: 10 },
  };
}

module.exports = { convert, THEMES };

async function shoot(names) {
  const automator = require('miniprogram-automator');
  require('miniprogram-automator/out/MiniProgram').default.prototype.checkVersion = async () => {};
  const { spawn } = require('child_process'); const net = require('net');
  const CLI = process.env.WX_CLI || '/Volumes/iOS_Dev_Drive/Applications/wechatwebdevtools.app/Contents/MacOS/cli';
  const port = Number(process.env.WX_AUTO_PORT || 9451); const OUT = process.env.OUT || path.join(ROOT, '.lane-logs/mp');
  fs.mkdirSync(OUT, { recursive: true });
  const free = (p) => new Promise((r) => { const s = net.createServer(); s.once('error', () => r(false)); s.once('listening', () => s.close(() => r(true))); s.listen(p, '127.0.0.1'); });
  if (await free(port)) spawn(CLI, ['auto', '--project', path.resolve(__dirname, '..'), '--auto-port', String(port), '--trust-project'], { stdio: 'ignore', detached: true }).unref();
  for (let i = 0; i < 120 && (await free(port)); i++) await new Promise((r) => setTimeout(r, 1000));
  const mp = await automator.connect({ wsEndpoint: `ws://127.0.0.1:${port}` });
  for (let i = 0; i < 60; i++) { try { await mp.pageStack(); await mp.currentPage(); break; } catch (e) { await new Promise((r) => setTimeout(r, 1000)); } }
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const shot = (tag) => mp.screenshot({ path: path.join(OUT, tag + '.png') });
  const only = (process.env.SHOTS || 'gate,read,finale').split(',');
  for (const name of names) {
    const d = convert(name); const key = 'mp-' + name;
    let ok = false;
    for (let k = 0; k < 4 && !ok; k++) {
      await mp.reLaunch('/pages/play/index?preview=1'); await wait(2500);
      ok = await mp.evaluate(() => { const p = getCurrentPages().slice(-1)[0]; return !!(p && p.applyPreviewData); });
      if (!ok) console.log('not on play yet:', (await mp.currentPage() || {}).path);
    }
    await mp.evaluate((dd) => { getCurrentPages().slice(-1)[0].applyPreviewData(dd); }, d);
    await wait(2000); await shot(key + '-intro');
    await mp.evaluate(() => { const p = getCurrentPages().slice(-1)[0]; if (p.data.storyIntro && p.data.storyIntro.show) p.startStoryIntro(); });
    if (only.includes('gate')) { await wait(500); await shot(key + '-gate0'); await wait(900); await shot(key + '-gate1'); await wait(1600); await shot(key + '-gate2'); }
    else await wait(3000);
    await mp.evaluate(() => { const p = getCurrentPages().slice(-1)[0]; if (p.data.chapterGate && p.data.chapterGate.show) p.continueChapterGate(); });
    if (only.includes('read')) { await wait(1800); await shot(key + '-read'); }
    if (only.includes('finale')) {
      await mp.evaluate(() => { const p = getCurrentPages().slice(-1)[0]; p.data.isPreview = false; p.data.allDone = true; p.setData({ showFinish: true }); p._openFinale(false); p.data.isPreview = true; });
      await wait(400); await shot(key + '-finale0'); await wait(1000); await shot(key + '-finale1'); await wait(2200); await shot(key + '-finale2');
    }
    console.log('shot', name);
  }
  await mp.disconnect();
}

if (require.main === module) {
  const args = process.argv.slice(2);
  if (args[0] === '--dump') {
    const dir = args[1] || '.'; fs.mkdirSync(dir, { recursive: true });
    Object.keys(THEMES).forEach((n) => fs.writeFileSync(path.join(dir, THEMES[n].id + '.json'), JSON.stringify(convert(n), null, 1)));
    console.log('dumped', Object.keys(THEMES).length, 'fixtures to', dir);
  } else {
    shoot(args.length ? args : Object.keys(THEMES)).then(() => process.exit(0), (e) => { console.error('FAIL', e.message); process.exit(1); });
  }
}
