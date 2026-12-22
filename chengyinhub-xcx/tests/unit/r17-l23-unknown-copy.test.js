// r17 L23 / c7-P2-1:结果未知文案不自相矛盾,出路是页内「核对一次」。
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { unknownCopy } = require('../../pages/play/utils/play-unknown-copy.js');

test('连接层通用句被丢掉,不再「请重试」+「勿重复提交」同句', () => {
  const arrive = unknownCopy('arrive', '网络异常，请重试');
  assert.strictEqual(arrive, '网络不稳，打卡结果确认中，先别重复打卡');
  assert.ok(!/请重试/.test(arrive));
  assert.ok(!/重新进入/.test(unknownCopy('game', '')));
});

test('服务端给的具体原因保留', () => {
  assert.strictEqual(unknownCopy('game', '照片还在识别'), '照片还在识别；提交结果确认中，先别重复提交');
});

test('play 页到达未知走「核对一次」弹窗,不再 toast「重新进入后查看」', () => {
  const src = fs.readFileSync(path.join(__dirname, '../../pages/play/index.js'), 'utf8');
  assert.ok(!src.includes('请重新进入后查看，暂请勿重复提交'));
  assert.ok(src.includes("this._arrivalUnknownPrompt(unknownCopy('arrive', message))"));
});

test('P2-9 提示解锁超时:不叫人「重试」,再点改为「核对一次」(不再问积分)', () => {
  const src = fs.readFileSync(path.join(__dirname, '../../pages/play/index.js'), 'utf8');
  const body = src.slice(src.indexOf('  unlockHint() {'), src.indexOf('  revealAnswer() {'));
  assert.ok(body.includes("(that._hintUnlockUnknown || (that._hintUnlockUnknown = {}))[g.nodeId] = true;"));
  assert.ok(body.includes("confirmText: recheck ? '核对一次' : '解锁'"));
  assert.ok(!body.includes("'网络异常，请重试'"));
});
