'use strict';
// 真的故事页（pages/play）和真的护照在浏览器里跑，截三处：走到一半、走完、从票夹重开；圣诞颂歌截同样几处，两份代码逐点比。借 artifacts-enter/all/看 的验收台。
//   node page.js 类 外观 输出目录      类：城市 没拍 自由 老场次 掷骰 颂歌；第四个参数只拍哪一处     XCX=别处的 chengyinhub-xcx 就跑那一份
// 云端浏览器画的，不是真机。站名、字、图都是编的
const fs = require('fs'), os = require('os'), path = require('path'), Module = require('module'), { execFileSync } = require('child_process');
const ROOT = path.resolve(__dirname, '../..'), SEE = path.join(ROOT, 'artifacts-enter/all/看'), COVERS = path.join(ROOT, 'assets/covers/official-20-chapters');
process.env.ENTER_XCX = path.resolve(process.env.XCX || path.join(ROOT, 'chengyinhub-xcx'));
const load = Module._extensions['.js'], swap = (s, a, b) => { if (!s.includes(a)) throw new Error('验收台里没有：' + a); return s.replace(a, b); };
Module._extensions['.js'] = (m, f) => {
  // 夹在 view 里头的 <template> 小运行时不认：抄一份 index.wxml，把它们挪到最外面，字一个不改
  if (f === path.join(SEE, 'build.js')) return m._compile([['(pages\\/playrun\\/|', '(subpackagePass\\/run-passport\\/|pages\\/playkit\\/components\\/carol-end\\/|pages\\/playkit\\/components\\/xmas-finale\\/|pages\\/playrun\\/|'], ["'pages/play': ['index.js', 'index.json']", "'pages/play': ['index.js', 'index.json', 'index.wxml']"],
    ["  // 小运行时：抄一份再补\n", "  { const T = [], w = fs.readFileSync(path.join(X, 'pages/play/index.wxml'), 'utf8').replace(/<template name=[\\s\\S]*?<\\/template>/g, (t) => { T.push(t); return ''; }); fs.writeFileSync(path.join(dir, 'pages/play/index.wxml'), w + T.join('')); }\n"]].reduce((q, [x, y]) => swap(q, x, y), fs.readFileSync(f, 'utf8')), f);
  if (f === path.join(SEE, 'lib.js')) return m._compile(swap(swap(fs.readFileSync(f, 'utf8'), 'return { code: 200, data: d }', 'if (o.body) o.body(d); return { code: 200, data: d }'), "    return { code: 200, data: null }\n  })", "    return (o.serve && o.serve(r)) || { code: 200, data: null }\n  })"), f);
  // 底上 subpackagePass/run 的骰子副本少一份 shadow.js（不是这次带来的，见 说明.md），看图时从原件借
  if (f.endsWith('dice-shot/bundle.js')) return m._compile(swap(fs.readFileSync(f, 'utf8'), '  if (!hit) throw', "  if (!hit && id === './shadow') return resolveFile(from.replace('subpackagePass/run/', 'pages/playrun/'), id);\n  if (!hit) throw"), f);
  return load(m, f);
};
const [, , kind = '城市', look = 'star', OUT = '/tmp/every', ONLY = ''] = process.argv;
// 素材：封面三张，宠物不用
const art = fs.mkdtempSync(path.join(os.tmpdir(), 'every-')); fs.mkdirSync(path.join(art, 'assets/sample'), { recursive: true }); ['s1', 's2', 's5'].forEach((n, i) => fs.copyFileSync(path.join(COVERS, ['9914712', '9914313', '9913612'][i] + '.jpg'), path.join(art, 'assets/sample', n + '.jpg')));
process.env.ENTER_ART = art; if (!process.env.ENTER_SCENE) delete process.env.ENTER_SCENE;
const { open } = require(path.join(SEE, 'lib.js'));
const NAMES = ['旧书店', '失物招领处', '老邮局', '钟楼', '河边长椅', '唱片行', '末班车站', '照相馆'], T0 = Date.UTC(2026, 11, 23, 5, 10);
const REPORT = { completionKind: 'LEGITIMATE_COMPLETION', startedAt: '2026-12-23 13:10:00', completedAt: '2026-12-23 15:40:00', nodes: [], rewards: { nodes: [{ nodeId: 9001, status: 'claimed', reward: '到店券:一杯热茶' }, { nodeId: 9002, status: 'pending', claimableAt: 1, reward: '老板留的一张明信片' }] } };
const RUN = { enabled: true, phase: 'STORY', stat: { hp: 4, sta: 9, luck: 1 }, start: { n: 15, ok: true }, echo: [] }; // 掷骰：开局掷过、分好点，在路上
const ALL = +(process.env.STOPS || 8); let n = 8;
const body = (d) => {
  while (d.nodes.length < ALL) { const i = d.nodes.length, id = 9001 + i; d.nodes.push({ ...d.nodes[i % 8], nodeId: id, sortId: i + 1 }); d.chapters[3].blocks.push({ type: 'node', nodeId: id }); }
  if (ALL < 8) { const on = new Set(d.nodes.splice(ALL).map((q) => q.nodeId)); d.chapters.forEach((c) => { c.blocks = c.blocks.filter((b) => !on.has(b.nodeId)); }); }
  d.nodes.forEach((q, i) => { Object.assign(q, { name: NAMES[i % 8], done: i < n, doneAt: i < n && kind !== '老场次' ? T0 + i * 102e4 : null }); if (kind !== '老场次') Object.assign(q, { latitude: 31.2 + i / 500, longitude: 121.4 + i / 700, imgUrl: `/img/cover${i % 3 + 1}.jpg`, picUrl: i < n && i % 3 === 0 && kind !== '没拍' ? `/img/cover${i % 3 + 1}.jpg` : '' }); d.routeState.nodeStates[q.nodeId] = i < n ? 'COMPLETED' : 'PLAYABLE'; });
  const next = d.nodes[n]; Object.assign(d.routeState, { status: next ? 'ACTIVE' : 'COMPLETED', version: n + 1, currentNodeId: next ? next.nodeId : null, recommendedNodeId: next ? next.nodeId : null });
  if (kind === '颂歌') d.topicId = 9920001; if (kind === '自由') { d.mode = 2; d.topicName = '样例街区'; } if (kind !== '老场次') d.topicCover = '/img/cover3.jpg';
};
const serve = (r) => (r.url === '/api/play/player-journey/report' && kind !== '老场次' ? { code: 200, data: REPORT } : r.url === '/api/play/journey/ending' && kind !== '老场次' ? { code: 200, data: { title: '灯还亮着', summary: '伞还了回去，雨也停了。' } } : null);
const visit = async (done, name, act) => {
  if (ONLY && ONLY !== name) return;
  n = done; const T = await open({ w: +(process.env.W || 390), h: +(process.env.H || 844), look, body, serve, carol: kind === '颂歌' ? 9920001 : 0, dice: kind === '掷骰', topic: kind === '颂歌' ? 9920001 : 1 });
  try {
    await T.go(`/pages/play/index?topicId=${T.o.topic}&registrationId=101&entry=ticket`); await T.run(2500);
    await act(T); await T.shot(path.join(OUT, `${kind}-${look}-${name}.png`));
    const e = T.errors.concat((await T.report()).errors); console.log(kind, look, name, JSON.stringify(await T.page('({pass: d.pass && d.pass.on, showFinish: d.showFinish, chapterFull: d.chapterFull, done: d.doneCount + "/" + d.total, finale: !!(d.xmasFinale && d.xmasFinale.show)})')), e.length ? '报错 ' + e.slice(0, 2).join(' / ').slice(0, 400) : '');
  } finally { await T.close(); }
};
const BOOK = "d.pass && d.pass.on && p.selectComponent('#passBook') && p.selectComponent('#passBook').data.ready";
const quiet = async (T) => { // 照玩家的走法：出发页点开始，路线地图、章节门点过去，到正文
  await T.page("(p.data.storyIntro.show && p.startStoryIntro(), 1)"); await T.run(2500);
  for (let i = 0; i < 6 && !(await T.page("d.chapterFull && !d.chapterGate.show && !d.routeFly.show && d.chapterParas.length")); i += 1) { await T.page("(d.routeFly.show && p.onRouteFlyGo(), d.chapterGate.show && p.continueChapterGate(), !d.chapterFull && !d.storyIntro.show && p.openChapterFull(), 1)"); await T.run(2000); }
  await T.run(1500);
};
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  if (kind === '颂歌') { await visit(3, '走到一半', quiet); await visit(3, '点了顶上那颗', async (T) => { await quiet(T); await T.page('(p.onPassPill && p.onPassPill(), 1)'); await T.run(1500); }); await visit(8, '走完', (T) => T.run(3000));
    await visit(8, '完成页', async (T) => { await T.page('(p._lifeEndingShown = true, p._lifeEndingShownScope = JSON.stringify([p._boundPlayOwner(), p._sessionKey(), String((p._routeState || {}).sessionId || "")]), p._chapterTrailRead = {701: 1, 702: 1, 703: 1, 704: 1}, p.openFinish(), 1)'); await T.until('d.showFinish', '完成页'); await T.run(3000); });
    await visit(8, '票夹', async (T) => { await T.go('/subpackageMember/signup/index'); await T.run(3500); }); return; }
  if (kind !== '老场次') await visit(3, '走到一半', async (T) => { if (kind !== '自由') await quiet(T); if (kind === '掷骰') await T.page("(p.setData({ 'dice.scene': 'story' }), p._runPanels = { run: a }, 1)", RUN); await T.page('(p.onPassPill(), 1)'); await T.until(BOOK, '护照'); await T.run(1200); });
  if (kind === '城市') await visit(3, '走到一半-往后翻', async (T) => { await quiet(T); await T.page('(p.onPassPill(), 1)'); await T.until(BOOK, '护照'); await T.run(600); await T.pg.evaluate(() => window.SHOT.live.step({ drag: [195, 560, 195, 300], ms: 260 })); await T.run(2500); });
  if (kind === '城市') await visit(3, '走到一半-合上', async (T) => { await quiet(T); await T.page("(p.setData({ chapterGameAnchor: 'chapter-block-2' }), 1)"); await T.run(1200); await T.shot(path.join(OUT, `${kind}-${look}-走到一半-打开前.png`)); await T.page('(p.onPassPill(), 1)'); await T.until(BOOK, '护照'); await T.run(600); await T.page("(p.onPass({ type: 'back' }), 1)"); await T.until('!(d.pass && d.pass.on)', '合上回故事', 6000); await T.run(300); });
  if (kind === '掷骰') return;
  if (kind !== '老场次') await visit(8, '走完', async (T) => { await T.page("(p._passClose(), p._passWalking = true, p._chapterTrailRead = {701: 1, 702: 1, 703: 1, 704: 1}, p._passFinish(), 1)"); await T.until(BOOK, '护照'); await T.run(4500); });
  if (kind === '城市') await visit(8, '回到路线', async (T) => { await T.until(BOOK, '护照'); await T.run(600); await T.page("(p.onPass({ type: 'act', detail: { type: 'route' } }), 1)"); await T.until('d.showFinish', '完成面板'); await T.run(3000); });
  // 翻到路线卡那一面（卡要现画，画不出来就没有这一面，用封面顶一张）
  if (kind === '城市') await visit(ALL, '路线卡那面', async (T) => { await T.until(BOOK, '护照'); await T.run(9000); if (!(await T.page("!!(d.pass.data.trips[0].card)"))) await T.page("(p.setData({ 'pass.data.trips': [Object.assign({}, d.pass.data.trips[0], { card: { url: '/img/cover2.jpg', title: '最后一件失物' } })] }), 1)"); await T.run(2500); for (let i = 0; i < 16 && !(await T.page("p.selectComponent('#passBook').data.pair")); i += 1) { await T.pg.evaluate(([x, h]) => window.SHOT.live.step({ drag: [x, h * .66, x, h * .36], ms: 260 }), [T.o.w / 2, T.o.h]); await T.run(2500); } });
  await visit(8, '从票夹重开', async (T) => { await T.until(BOOK, '护照'); await T.run(1200); });
})().catch((e) => { console.error('不过', kind, look, e.message.slice(0, 700)); process.exit(1); });
