/**
 * kitsB 第六轮(FEEDBACK-games-r6):拍照类是盖在故事上的取景层(原型 .pvpop),拍照打卡与拍照审核同一屏。
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..', '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const kitCard = require('../../pages/play/utils/story-kit-card.js');

const cam = (over) => Object.assign({ type: 'photocheck', sessionId: 's1', present: 'inline' }, over);

test('拍照类:读到这一站自己打开取景层,流里留一张入口卡', () => {
  for (const [kit, label] of [[cam(), '拍照审核'], [cam({ mode: 'CARD' }), '拍物成卡'], [cam({ type: 'qa', mode: 'shot' }), '拍照打卡']]) {
    const st = kitCard.playKitState(null, kit, true, false, false);
    assert.equal(st.card, true, label);
    assert.equal(st.show, true, label);
    assert.equal(st.pop, false, label);
    assert.equal(st.cardLabel, label);
  }
});

test('拍照类:关掉后同一局的视图刷新不再自己弹开;开着的保持开着;换一局再开一次', () => {
  const open = kitCard.playKitState(null, cam(), true, false, false);
  assert.equal(kitCard.playKitState(open, cam(), true, false, false).show, true);
  const closed = Object.assign({}, open, { show: false });
  assert.equal(kitCard.playKitState(closed, cam(), true, false, false).show, false);
  assert.equal(kitCard.playKitState(closed, cam({ sessionId: 's2' }), true, false, false).show, true);
});

test('拍照类:已经过了的站不自己弹开;不是内嵌的照旧整屏、没有入口卡', () => {
  assert.equal(kitCard.playKitState(null, cam({ passed: true }), true, true, false).show, false);
  const full = kitCard.playKitState(null, cam({ present: 'fullscreen' }), false, false, false);
  assert.equal(full.show, true);
  assert.equal(full.card, false);
});

test('其余问答不受影响:选项 / 文字问答仍是真内嵌', () => {
  for (const mode of ['pick', 'type']) {
    const st = kitCard.playKitState(null, { type: 'qa', mode, sessionId: 's1' }, true, false, false);
    assert.equal(st.card, false);
    assert.equal(st.show, false);
  }
});

test('分发器:盖在故事上的拍照打卡用拍照审核那一屏,shoot / close 走原来的出口', () => {
  const wxml = read('pages/playkit/components/playkit/index.wxml');
  // camera-r7b:拍照没有内嵌版式,问答屏把拍照档整个让出来(内嵌也走取景层)
  assert.ok(wxml.includes("<cy-playkit-qa class=\"kit-piece\" art=\"{{art}}\" wx:elif=\"{{kit.type === 'qa' && kit.mode !== 'shot'}}\""), '问答屏把拍照档让出来');
  const i = wxml.indexOf("<cy-playkit-photocheck wx:elif=\"{{kit.type === 'qa'}}\"");
  assert.ok(i > wxml.indexOf("<cy-playkit-photocheck wx:elif=\"{{kit.type === 'photocheck'}}\""), '排在拍照审核自己那条后面(老契约按第一条取)');
  const tag = wxml.slice(i, wxml.indexOf('/>', i));
  assert.match(tag, /bind:shoot="onShoot" bind:close="onClose"/);
  assert.match(tag, /tries="\{\{kit\.attempts\}\}"/);
});

test('截图用例:拍照三种挂整屏,其余 kitsB 内嵌玩法不变', () => {
  const s = require('../../scripts/_shot_states.js');
  for (const k of ['qaShot', 'photoCheck', 'objectCard']) assert.equal(s.gameMount(s.kitFor(k)).inline, false, k);
  for (const k of ['steps', 'dice', 'coin', 'quiet', 'compass', 'shout', 'check', 'typeIn', 'scan']) assert.equal(s.gameMount(s.kitFor(k)).inline, true, k);
});
