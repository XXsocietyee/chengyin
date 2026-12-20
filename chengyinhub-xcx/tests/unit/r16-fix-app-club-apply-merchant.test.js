const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const js = fs.readFileSync(path.join(__dirname, '../../pages/club/apply/index.js'), 'utf8');

function helper(name) {
  const start = js.indexOf('function ' + name + '(');
  let depth = 0, i = js.indexOf('{', start);
  for (; i < js.length; i++) { if (js[i] === '{') depth++; else if (js[i] === '}' && --depth === 0) break; }
  return new Function(js.slice(start, i + 1) + '; return ' + name + ';')();
}

test('r16 B22/B24:被驳回的入驻申请不算商户,不挡成为主理人;待审/激活中/停用仍算', () => {
  const merchantRowOf = helper('merchantRowOf');
  assert.equal(merchantRowOf({ code: 200, data: { active: false, applicationState: 'REJECTED', rejectReason: '执照模糊' } }), null);
  assert.equal(merchantRowOf({ code: 200, data: { active: false, applicationState: 'NONE' } }), null);
  for (const state of ['PENDING', 'ACTIVATING', 'DISABLED']) assert.deepEqual(merchantRowOf({ code: 200, data: { active: false, applicationState: state } }), { active: false });
  assert.deepEqual(merchantRowOf({ code: 200, data: { active: true } }), { active: true });
});

test('r16 B22:服务端以商户身份拒绝成为主理人时换成「已是商家」说明态,不给无效的重试', () => {
  const isMerchantConflict = helper('isMerchantConflict');
  assert.equal(isMerchantConflict({ code: 409, msg: '您已注册为商户，一个账户不能同时是商户与俱乐部主理人' }), true);
  assert.equal(isMerchantConflict({ code: 500, msg: '提交没有完成' }), false);
  assert.match(js, /else if \(isMerchantConflict\(res\)\) \{[\s\S]{0,200}bootstrapState: 'merchant', merchantActive: false/);
});
