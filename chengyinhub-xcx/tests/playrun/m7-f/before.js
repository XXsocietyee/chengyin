'use strict';
// 没开掷骰时的全部结果。before.json 是改之前（feat/dice-run 7937b388b）跑出来的长度和指纹，以后每次都要对得上。
// 对不上时：两边各跑 node before.js --full 文件名，再比两个文件。
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { kit, evidence, page, bagTree, bagOf, sheetOf, clone, answers, calls, toasts } = require('./rig.js');

const NODES = [
  { nodeId: 1, id: 1, name: '没有签的那一件', done: true, passText: '带子走到头，又自己倒了回去。', picUrl: 'https://example.com/a.jpg', chapterId: 701 },
  { nodeId: 2, id: 2, name: '洇开的两个字', done: true, passText: '', chapterId: 701 },
  { nodeId: 3, id: 3, name: '断成四截的带子', done: false, chapterId: 701 },
];
const VIEW = {
  sessionId: 's1', version: 3, status: 'ACTIVE', scope: 'PLAYER', inventoryEnabled: true, capacity: 6, used: 1, allowDiscard: true,
  hpEnabled: true, hp: 3, hpMax: 5, luckEnabled: true, luck: 1, luckMax: 5, stamina: 4, staminaMax: 10,
  contents: [{ id: 'cake', kind: 'ITEM', name: '桂花糕', stat: 'HP', delta: 1, quantity: 1 }, { id: 'note', kind: 'CLUE', name: '登记簿', content: '最后一行没有名字。' }],
  events: [{ id: 'e1', name: '船笛', content: '响了两声。' }],
  clues: [{ id: 'c1', name: '明信片', scope: 'PUBLIC', sources: [{ title: '簿子上的名字', blocks: [{ text: '我丢了一盘带子。', images: ['https://example.com/p.jpg'] }] }] }],
  pending: { 'quest:1': { itemId: 'tea', name: '凉茶', quantity: 1, slots: 1 } }, allowedActions: [{ operation: 'RECEIVE', contentId: 'quest:1' }],
};
const ZERO = { ...VIEW, hp: 0, awaitingChallenge: true, challenge: { nodeId: 1, progress: 1, goal: 2, restoreTo: 2 }, zeroHp: { phase: 'RECOVERING', policy: 'STEPS', progress: 10, required: 100, restoreTo: 2, allowedActions: ['ZERO_HP_STEPS'], episodeId: 1 } };
const VIEWS = { 空的: {}, 有东西: VIEW, 归零: ZERO, 不能领: { ...VIEW, allowedActions: [] } };
const still = (v) => JSON.parse(JSON.stringify(v, (k, x) => (k === 'k' && x > 1e12 ? 0 : x)));

async function all() {
  const out = {};
  Object.entries(VIEWS).forEach(([name, view]) => {
    out[`present ${name}`] = kit.present(clone(view), clone(NODES));
    const p = page({ nodes: clone(NODES), themeBackpackOpen: true });
    p._applyThemeView(clone(view));
    p._stopZeroHpTimer();
    out[`应用 ${name}`] = p.sets;
    ['items', 'clues', 'game'].forEach((tab) => {
      p.data.themeBackpackTab = tab;
      out[`画面 ${name} ${tab}`] = bagTree(p);
      out[`背包 ${name} ${tab}`] = bagOf(p).tree();
    });
  });
  const bag = kit.present(clone(VIEW), NODES);
  out.获得 = [kit.gainCard({ items: [], pendingRows: [] }, bag), kit.gainCard(bag, bag), kit.gainCard({}, bag), kit.gainCard({ items: bag.items }, { items: bag.items, pendingRows: bag.pendingRows })];
  out.线索 = evidence.clueRows(NODES, bag.clues);
  out.线索空 = evidence.clueRows([], []);
  out.证据 = [evidence.evidenceCards(NODES), evidence.evidenceRows(evidence.evidenceCards(NODES))];
  const q = page({ nodes: clone(NODES) });
  q.openEvidenceCards();
  q.closeEvidenceCards();
  out.证据卡 = q.sets;
  out.列表 = [sheetOf(out.线索).tree(), sheetOf([], '打卡站拍的照片会变成证据卡。').tree()];
  // 打开、使用、丢弃、领取：请求和写回的数据
  const r = page({ nodes: clone(NODES) });
  calls.length = 0; toasts.length = 0;
  r._applyThemeView(clone(VIEW));
  answers.push({ code: 200, data: clone(VIEW) });
  await r.openThemeBackpack();
  for (const [operation, id] of [['USE', 'cake'], ['DISCARD', 'cake'], ['RECEIVE', 'quest:1']]) {
    answers.push({ code: 200, data: { ...clone(VIEW), version: 4 } });
    await r.onThemeBagAction({ detail: { operation, id } });
    r.data.themeBag.version = 3;
  }
  answers.push({ code: 500, msg: '背包还没好' });
  await r.openThemeGameplay();
  out.操作 = [r.sets, calls.map(([u, m, d]) => [u, m, { ...d, actionId: d.actionId ? 'id' : undefined }]), toasts.slice()];
  return still(out);
}
const { bare } = require('../m7-look/same.js');   // 没有样子的传值先去掉，见那边
const sums = (v) => Object.fromEntries(Object.entries(v).map(([k, x]) => { const t = JSON.stringify(bare(x)); return [k, `${t.length} ${createHash('sha256').update(t).digest('hex').slice(0, 16)}`]; }));
module.exports = { all, sums, NODES, VIEW, ZERO };
if (require.main === module) all().then((v) => {
  const text = JSON.stringify(sums(v), null, 1);
  if (process.argv.includes('--full')) fs.writeFileSync(process.argv[process.argv.indexOf('--full') + 1], JSON.stringify(v));
  if (process.argv.includes('--write')) fs.writeFileSync(path.join(__dirname, 'before.json'), text + '\n');
  console.log(Object.keys(v).length, '份', text.length, '字节');
});
