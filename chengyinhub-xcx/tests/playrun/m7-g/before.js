'use strict';
// 没开掷骰时，改到的每个函数、每张模板的全部结果。before.json 是改之前（feat/dice-run b32203802）跑出来的指纹。
// 对不上时：两边各跑 node before.js --full 文件名，再比两个文件。
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { page, sheet, reward, pageTree, tick, clone, store, modals, overlays } = require('./rig.js');

const NODES = [
  { nodeId: 1, name: '1 · 没有签的那一件', done: true, picUrl: 'https://example.com/a.jpg', usedHints: ['看带子的头'], puzzleScore: 80, vm: 1, doneAt: 1766480000000 },
  { nodeId: 2, name: '洇开的两个字', done: true, vm: 3, puzzleScore: 100, doneAt: 1766480600000 },
  { nodeId: 3, name: '断成四截的带子', done: false, usedHints: ['先找接口'] },
];
const layer = (level, type, more) => ({ level, type, usable: true, unlocked: false, free: false, costPoints: 10, ...more });
const HELP = { enabled: true, runId: '9000001', nodeId: '3', remainingFreeUses: 1, hintReady: { ready: false, wrong: 2 }, direction: { available: true } };
const LADDERS = {
  收费: [layer(1, 'TEXT'), layer(2, 'IMAGE'), layer(3, 'ANSWER', { costPoints: 40 }), layer(4, 'SKIP')],
  免费: [layer(1, 'TEXT', { free: true, freeReason: 'ARRIVAL' }), layer(2, 'TEXT', { costUnit: 'LUCK', costPoints: 1 })],
  看过: [layer(1, 'TEXT', { unlocked: true }), layer(2, 'ANSWER', { locked: true, lockText: '先试一次' })],
};
const CARD = { attributes: [{ stateKey: 'hp', label: '生命值', value: 4, max: 5, percent: 80 }, { stateKey: 'sta', label: '体力', value: 6, max: 10, percent: 60 }, { stateKey: 'luck', label: '幸运值', value: 1, max: 5, percent: 20 }], rpg: null };
const RECEIPT = { scoreState: 'SCORED', baseScore: 100, helpDeduction: 20, netScore: 80, pointsCharged: 10, levels: [{ level: 1, type: 'TEXT', free: false, pointsCharged: 10 }] };

async function all() {
  const real = [Math.random, Date.now];
  Math.random = () => 0.42; Date.now = () => 1766481000000;
  const out = {};
  const host = { nodes: NODES, topicName: '最后一件失物', journeyRewards: { rows: [{ nodeId: 2, state: '已领' }] }, finishAchievements: [{ name: '第一次走完' }], chapterCards: [{ ending: true, title: '结局 · 等到开门' }], companionInfo: { name: '看店的人' }, themeBag: { hpEnabled: true, hp: 3, hpMax: 5, actions: 4 }, screen: 'story', topicCover: 'https://example.com/c.jpg' };
  for (const look of ['look--stardust', 'look--paper', 'look--survival', 'look--cyber', '']) {
    for (const kind of ['record', 'rewards', 'hints', 'recap', 'settings', 'share']) {
      const p = Object.assign(page(host), { _right: 2, _wrongN: 1, _topicMeta: { totalMileage: '0.66', city: '上海', totalTime: 3600 }, _runElapsedSeconds: () => 600 });
      const c = sheet(p, kind, look);
      out[`面板 ${kind} ${look}`] = [c.sets, c.events, c.tree()];
    }
  }
  const r = reward(page(host), { g: '桂', t: '获得 桂花糕', s: '体力 +2 · 已装进背包' });
  out.获得 = [clone(r.sets), r.tree()];   // 当场拷一份：30 毫秒后的计时器还会往里加
  for (const [name, layers] of Object.entries(LADDERS)) {
    Object.keys(store).forEach((k) => delete store[k]);
    const p = page({ ...host, game: { nodeId: 3 } }, (url) => {
      if (url.endsWith('/use')) return { code: 200, data: { level: 1, type: 'TEXT', content: '先找接口', chargedPoints: 10, balanceAfter: 90 } };
      if (url.endsWith('/receipt')) return { code: 200, data: RECEIPT };
      if (url.endsWith('/skip')) return { code: 200, data: { skipped: true, helpReceipt: RECEIPT } };
      return { code: 200, data: { ...HELP, layers: clone(layers) } };
    });
    const shot = [];
    const look = () => shot.push(pageTree(p, 'play-help.wxml'));
    Object.assign(p.data, { clueDrawer: { show: false }, evidence: { show: false } });
    await p.loadHelpLadder(); await p.openHelpPanel(); await tick(); look();
    p.tapHelpRow({ currentTarget: { dataset: { level: 1 } } }); look(); await tick(); await tick(); look();
    await p.toggleHelpReceipt(); look();
    p.tapHelpSkip(); await tick(); look(); p.closeHelpPanel(); look();
    out[`提示 ${name}`] = [p.calls, p.sets, shot, clone(modals.splice(0))];
  }
  for (const card of [CARD, { attributes: CARD.attributes, rpg: { facets: [{ label: '夜行者' }], aspects: [], clocks: [], momentum: null } }]) {
    const p = page({ ...host, doneCount: 2, total: 3 });
    p.data.hudChar = { state: 'ok', ava: '', attrs: [] }; p._hudCard = card;
    p.openCharOverlay();
    const t = pageTree(p, 'play-overlays.wxml');
    p.onCharAct({ detail: { value: 'ok' } });
    out[`状态 ${card.rpg ? '有特质' : '没特质'}`] = [p.calls, p.sets, t, overlays.charView(card, '雾', { done: 1, total: 3, right: 1 })];
  }
  [Math.random, Date.now] = real;
  return out;
}
const mark = (v) => { const s = JSON.stringify(v); return `${s.length}:${createHash('sha256').update(s).digest('hex').slice(0, 16)}`; };
const marks = async () => Object.fromEntries(Object.entries(await all()).map(([k, v]) => [k, mark(v)]));
module.exports = { all, marks, NODES, layer, HELP, RECEIPT, FILE: path.join(__dirname, 'before.json') };

if (require.main === module) {
  all().then((o) => {
    const full = process.argv.indexOf('--full');
    if (full > 0) fs.writeFileSync(process.argv[full + 1], JSON.stringify(o, null, 1));
    else process.stdout.write(`${JSON.stringify(Object.fromEntries(Object.entries(o).map(([k, v]) => [k, mark(v)])), null, 1)}\n`);
    process.exit(0);
  });
}
