'use strict';
// 只连接总控单独打开的空白模拟场次。用页面自己的路由和组件，截图仅落在临时目录。
// node tests/automator/playkit-d18-23-line36.js <9637 的本地 WebSocket 端点>
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { isIPv4 } = require('node:net');
const { setTimeout: wait } = require('node:timers/promises');

const looks = ['stardust', 'paper', 'survival', 'cyber'];
const photo = '/images/cards/default-cover.png';
const routes = [
  ['scan', '扫码', 'timeout'],
  ['profile', '角色建档', 'empty'],
  ['note', '留言', 'empty'],
  ['photocheck', '拍照', 'retry'],
  ['objectcard', '拍物成卡', 'retry'],
  ['album', '相册', 'rejected'],
];

function fixture(index, state) {
  const [name, title] = routes[index];
  const won = state === 'complete';
  const kit = { type: name, title, preview: true };
  if (won) kit.outcomeRules = { pass: { reply: title } };
  if (state === 'retry' || state === 'timeout') kit.outcomeRules = { fail: { reply: title } };
  switch (name) {
    case 'scan':
      return { ...kit, kind: '文字', scanned: won };
    case 'profile': {
      const questions = Array.from({ length: 3 }, (_, i) => ({ key: String(i), label: String(i + 1) }));
      const answers = won ? Object.fromEntries(questions.map(q => [q.key, q.label])) : {};
      return { ...kit, questions, answers, done: won };
    }
    case 'note':
      return { ...kit, presets: looks.map((_, i) => String(i + 1)), maxLength: 60, done: won, mine: won ? title : '' };
    case 'photocheck':
      return { ...kit, maxTries: 2, tries: state === 'open' ? 0 : 1, passed: won, lastUrl: state === 'open' ? '' : photo };
    case 'objectcard':
      return { ...kit, type: 'photocheck', mode: 'CARD', passed: won, card: won ? { title, sourceUrl: photo } : null };
    case 'album':
      return { ...kit, images: [{ url: photo }, { url: photo }], completionEnabled: state === 'rejected',
        uploadFailure: state === 'rejected' ? state : '' };
  }
}

async function capture(mp, page, dir, look, index, state) {
  const [name] = routes[index];
  const kit = fixture(index, state);
  const stem = 'D' + (18 + index) + '-' + look + '-' + state;
  await page.setData({ lookClass: 'look--' + look, playKit: { show: true, kit } });
  await wait(700);
  const host = await page.$('#playKit');
  const child = await host.$('cy-playkit-' + name);
  assert.ok(child, stem);
  const stage = await child.$('#cy-play-stage');
  assert.ok(stage, stem);
  if (name !== 'scan') assert.equal(await child.data('fullPlay'), true, stem);
  // 不点击扫码、快门或上传。只走无输入、回看、翻页以及无回执超时路径。
  if (state === 'empty') {
    assert.equal(await child.data('ready'), false, stem);
    await child.callMethod('onSubmit');
  }
  if (state === 'timeout') {
    await child.callMethod('_sweep', await mp.evaluate(() => {
      const page = getCurrentPages().slice(-1)[0];
      return page.selectComponent('#playKit').selectComponent('cy-playkit-scan')._scanEpoch;
    }));
    await wait(1550);
  }
  if (name === 'objectcard' && state === 'retry') {
    await child.setData({ phase: 'retry', shot: photo });
  }
  if (name === 'album' && state === 'complete') {
    await child.callMethod('onNext');
    await wait(650);
  }
  const verdict = state === 'complete' ? 'win' : ['retry', 'timeout'].includes(state) ? 'fail' : '';
  assert.equal((await stage.data('verdict')) || '', verdict, stem);
  if (verdict) {
    await wait(1720);
    assert.equal(await stage.data('palShown'), true, stem);
    assert.equal(await stage.data('palKind'), verdict, stem);
  }
  assert.equal((await mp.currentPage()).path, page.path);
  await mp.screenshot({ path: path.join(dir, stem + '.png') });
  await page.setData({ playKit: { show: false, kit: null } });
  await wait(150);
}

async function main() {
  const endpoint = new URL(process.argv[2]);
  assert.equal(endpoint.protocol, 'ws:');
  assert.equal(endpoint.port, '9637');
  assert.ok(isIPv4(endpoint.hostname) && endpoint.hostname.split('.')[0] === '127');
  assert.ok(!endpoint.username && !endpoint.password && !endpoint.search);
  const automator = require(process.env.AUTOMATOR_PATH || 'miniprogram-automator');
  const mp = await automator.connect({ wsEndpoint: endpoint.href });
  try {
    assert.equal(await mp.evaluate(() => wx.getDeviceInfo().platform), 'devtools');
    const page = await mp.currentPage();
    assert.equal(page.path, 'pages/play/index');
    assert.equal(await page.data('isMock'), true);
    assert.ok(!await page.data('carol') && !await page.data('playKit.kit') && !await page.data('playKit.show'));
    const original = { playKit: await page.data('playKit'), lookClass: await page.data('lookClass') };
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'd18-23-'));
    console.log(dir);
    try {
      for (const look of looks) {
        for (const [index, route] of routes.entries()) {
          for (const state of ['open', 'complete', route[2]]) {
            await capture(mp, page, dir, look, index, state);
          }
        }
      }
    } finally {
      await page.setData(original);
    }
  } finally {
    await mp.disconnect();
  }
}
if (require.main === module) main().catch(() => { console.error('模拟器、路由或组件状态不符，停止截图'); process.exitCode = 1; });
