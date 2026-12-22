// r17 L23 / c7-P2-2:英文基础设施报错不进玩家界面(客户端按基础设施特征拦截;白名单在服务端 UserSafeMessage.forPlayer)。
const test = require('node:test');
const assert = require('node:assert/strict');
const { safeUserMessage } = require('../../utils/transport/safe-user-message.js');

test('英文基础设施报错一律换兜底', () => {
  for (const raw of ['Unable to connect to Redis', 'Redis command timed out', 'No value present',
    'Cannot parse null string: null', 'Required request body is missing']) {
    assert.equal(safeUserMessage(raw, '操作失败'), '操作失败', raw);
  }
});

test('中文业务句、机器码、纯数字照常放行', () => {
  assert.equal(safeUserMessage('活动已结束', 'x'), '活动已结束');
  assert.equal(safeUserMessage('请先完成本站 D20 检定', 'x'), '请先完成本站 D20 检定');
  assert.equal(safeUserMessage('RATE_LIMITED', 'x'), 'RATE_LIMITED');
  assert.equal(safeUserMessage('13800000000', 'x'), 'x', '单独手机号仍按原规则消毒(成功体另行放行)');
});
