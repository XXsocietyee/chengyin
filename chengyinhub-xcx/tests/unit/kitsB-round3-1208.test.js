/**
 * kitsB 第三轮(FEEDBACK-games-r4):内嵌玩法卡滚到位、骰子 / 硬币在卡里取卡的墨色。
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..', '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');

test('玩法块不带入场缩放:块内锚点量到的就是落定后的位置', () => {
  const wxml = read('pages/play/index.wxml');
  assert.match(wxml, /item\.kind === 'kit' \|\| item\.kind === 'journeyCheck' \? 'chfull__para--kit' : ''/);
  const wxss = read('pages/play/index.wxss');
  assert.match(wxss, /\.chfull \.chfull__para--kit\.st-line \{ transform: none; \}/);
  // 卡框顶 = 块顶 + 64rpx 上内边距;原型卡顶离屏顶 220px(390 宽 ≈ 423rpx),且必须在渐隐遮罩终点 377rpx 之下
  const m = wxss.match(/\.chfull\.is-proto \{ --chfull-kit-top: (\d+)rpx; \}/);
  assert.ok(m);
  const cardTop = Number(m[1]) + 64;
  assert.ok(cardTop > 377 && Math.abs(cardTop - 423) <= 12, 'card top ' + cardTop);
});

test('骰子 / 硬币画布:在卡里先取卡的墨色(原型 .gk 把 --ink / --bg / --acc 映射成 --gk-ink / --gk-on / --gk-hi)', () => {
  for (const [file, sel] of [['playkit-diceroll', '.dz__cv'], ['playkit-diceroll', '.d20__canvas'], ['playkit-coinflip', '.cf__cv']]) {
    const css = read('pages/playkit/components/' + file + '/index.wxss');
    const body = css.slice(css.indexOf(sel + ' {'), css.indexOf('}', css.indexOf(sel + ' {')));
    assert.match(body, /color: var\(--gk-ink, var\(--lk-ink/, file + ' ' + sel);
    assert.match(body, /border: 0 solid var\(--gk-on, var\(--lk-bg/, file + ' ' + sel);
    assert.match(body, /outline: 0 solid var\(--gk-hi, var\(--lk-a/, file + ' ' + sel);
  }
});

test('截图用例:计步拍「走够了」那一态,内嵌(与原型 modeOf 同)', () => {
  const s = require('../../scripts/_shot_states.js');
  const kit = s.kitFor('steps');
  assert.equal(kit.steps, kit.goal);
  const scan = s.kitFor('scan');
  assert.equal(scan.reply, '', '扫码开局没有回执');
  assert.ok(s.verdictPatch('scan', 'correct', scan).reply);
  for (const k of ['steps', 'dice', 'coin', 'quiet', 'compass', 'shout', 'check', 'typeIn', 'scan']) assert.equal(s.gameMount(s.kitFor(k)).inline, true, k);
  for (const k of ['react', 'shake', 'countdown', 'stopwatch']) assert.equal(s.gameMount(s.kitFor(k)).inline, false, k);
});
