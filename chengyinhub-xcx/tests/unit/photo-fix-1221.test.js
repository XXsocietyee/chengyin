'use strict';
// 业主 1221(review-1221/backend.md #2 / #6):照片待确认记录过期即作废(可用新钥匙重拍);拒绝照片识别不是「上传失败」,给「不拍照，继续」
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '../..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const pending = require('../../pages/play/utils/advanced-photo-pending.js');

function store() {
  const m = new Map();
  return { m, getStorageSync: (k) => (m.has(k) ? JSON.parse(JSON.stringify(m.get(k))) : ''), setStorageSync: (k, v) => m.set(k, JSON.parse(JSON.stringify(v))), removeStorageSync: (k) => m.delete(k) };
}
const ctx = { memberId: '7', activityId: '0', topicId: '9913001', nodeId: '9913021' };
const cmd = (key) => ({ sessionId: 51, version: 3, idempotencyKey: key, action: 'SUBMIT_PHOTO_CHECK', payload: { imageUrl: 'media-asset:701' } });

test('#2 待确认照片记录带时间;未过期照旧挡住别的照片,过期就作废、可以用新钥匙重拍', () => {
  const s = store(); const realNow = Date.now; let now = 1_800_000_000_000; Date.now = () => now;
  try {
    pending.save(s, ctx, cmd('k1'));
    assert.ok(pending.read(s, ctx), '刚存的记录还在');
    assert.throws(() => pending.save(s, ctx, cmd('k2')), /已有照片结果待确认/);
    now += pending.TTL_MS + 1;
    assert.strictEqual(pending.read(s, ctx), null, '过期作废');
    assert.strictEqual(s.m.size, 0, '索引与记录都清掉');
    assert.ok(pending.save(s, ctx, cmd('k2')), '新钥匙可以重拍');
  } finally { Date.now = realNow; }
});

test('#2 旧版本没记时间的待确认记录当作过期(以前卡住的手机能自己解开)', () => {
  const s = store();
  pending.save(s, ctx, cmd('k1'));
  const index = [...s.m.keys()].find((k) => !k.includes(':s'));
  const key = s.m.get(index); const v = s.m.get(key); delete v.savedAt; s.m.set(key, v);
  assert.strictEqual(pending.read(s, ctx), null);
  assert.strictEqual(pending.TTL_MS, 5 * 60 * 1000);
});

test('#6 拒绝单独同意带 CONSENT_DECLINED;页面把它报成 consent,不是「上传失败」', () => {
  assert.match(read('utils/compliance/separate-consent.js'), /const declined=new Error\('已拒绝，仅停止此功能'\);declined\.code='CONSENT_DECLINED';finish\(declined\);return;/);
  const js = read('pages/play/index.js');
  assert.match(js, /if \(owned && error && error\.code === 'CONSENT_DECLINED' && kitNow && kitNow\.type === 'photocheck'\) this\._notifyPhotoFail\('consent'\);\n\s*else if \(owned\) fail\(error\.message\);/);
  assert.match(js, /const declined = error && error\.code === 'CONSENT_DECLINED'; if \(!declined\) cyToast\(error\.message\); this\._notifyPhotoFail\(declined \? 'consent' : 'submit'\);/);
  // _notifyPhotoFail 把 consent 原样带给拍照屏
  const m = js.match(/  _notifyPhotoFail\(kind\) \{[\s\S]*?\n  \},/)[0];
  const sets = []; const page = { _kit: () => ({ type: 'photocheck' }), setData: (o) => sets.push(o) };
  new Function('return {' + m + '}')()._notifyPhotoFail.call(page, 'consent');
  assert.strictEqual(sets[0]['playKit.kit.photoFailKind'], 'consent');
});

test('#6 拍照屏收到 consent:写清楚没同意、亮「不拍照，继续」(审核站也给),不当上传失败', () => {
  let def; global.Component = (d) => { def = d; }; global.Behavior = global.Behavior || ((b) => b);
  global.wx = global.wx || { getWindowInfo: () => ({ windowWidth: 390, windowHeight: 844 }) };
  delete require.cache[require.resolve('../../pages/playkit/components/playkit-photocheck/index.js')];
  require('../../pages/playkit/components/playkit-photocheck/index.js');
  const c = { data: Object.assign({}, def.data, { allowSkip: false, recordOnly: false }), setData(o) { Object.assign(this.data, o); }, triggerEvent(n) { this.fired = n; }, _clearSend() {} };
  Object.assign(c, def.methods); c._seenFailSeq = 0;
  def.observers['photoFailSeq, photoFailKind'].call(c, 1, 'consent');
  assert.strictEqual(c.data.skipOffer, true); assert.strictEqual(c.data.resubmit, false);
  assert.match(c.data.uploadFail, /没有同意照片识别/); assert.doesNotMatch(c.data.uploadFail, /上传失败/);
  c.onTextConfirm(); assert.strictEqual(c.fired, 'textconfirm', '审核站拒绝同意后也能不拍照继续');
  const wxml = read('pages/playkit/components/playkit-photocheck/index.wxml');
  assert.strictEqual((wxml.match(/\(allowSkip \|\| skipOffer\)/g) || []).length, 5);
  assert.doesNotMatch(wxml, /recordOnly && skipOffer/);
});
