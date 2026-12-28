'use strict';

// 复用 kits.js 已连接的开发者工具实例，每次在真实操作后调用 capture(mp, 外观, 编号, 状态, 仓库外目录)。
// stardust / paper / survival / cyber 各跑普通、掷骰两组。每次从 open 开始，失败重试或换局再拍。
// D07 选卡、确认、等揭晓；D08 开始、撞够或限时到；D09 开始、校准、安静到点或超线。
// D10 回执连线或真实限时到；D11 撕、刮、收下，只拍完成；D12 点选、确认、等回执。
// 判定后用 score 拍成绩，win / fail 拍宠物入场后。只读当前屏，不改数据，不代填结果。
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const kits = { D07: 'predict', D08: 'ballshake', D09: 'quiethold', D10: 'bingo', D11: 'dailysign', D12: 'blindtaste' };

async function capture(mp, look, id, state, dir) {
  const root = fs.realpathSync(dir);
  const repo = path.resolve(__dirname, '../../..');
  assert(root !== repo && !root.startsWith(repo + path.sep), '截图仅留在仓库外');
  assert(Object.hasOwn(kits, id) && ['open', 'score', 'win', 'fail'].includes(state));
  assert(['stardust', 'paper', 'survival', 'cyber'].includes(look));
  const page = await mp.currentPage();
  const theme = /look--(paper|survival|cyber|stardust)/.exec(await page.data('lookClass'));
  assert.equal(theme && theme[1], look, '当前外观与请求不一致');
  const host = await page.$('#playKit');
  assert(host && await host.data('show') && !await host.data('inline') && !await host.data('carol'));
  const game = await host.$('cy-playkit-' + kits[id]);
  assert(game && await game.data('full') && await game.data('show'), '未打开对应整屏');
  const stage = await game.$('#cy-play-stage');
  assert(stage && await stage.data('show'));
  const verdict = await stage.data('verdict');
  if (state === 'open') {
    assert(!verdict && !await stage.data('resultAction'));
    const started = { D07: 'committed', D08: 'running', D09: 'running', D10: 'gres', D11: 'torn', D12: 'chosenKey' };
    assert(!await game.data(started[id]), '已开始或已完成');
  } else {
    assert(verdict === 'win' || (verdict === 'fail' && id !== 'D11'));
    if (state === 'score') assert(!await stage.data('palShown'), '成绩阶段已结束');
    else {
      assert.equal(verdict, state);
      assert.equal(await stage.data('palKind'), state);
      assert(await stage.data('palShown') && await stage.data('resultAction'), '宠物或操作未出现');
    }
  }
  const mode = await host.data('dice') ? 'dice' : 'normal';
  const file = [look, mode, id, state === 'score' ? state + '-' + verdict : state].join('-') + '.png';
  const output = path.join(root, file);
  assert(!fs.existsSync(output), '截图已存在');
  await mp.screenshot({ path: output });
}

module.exports = capture;
