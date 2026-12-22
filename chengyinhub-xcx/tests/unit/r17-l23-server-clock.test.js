// r17 L23 / c7-P2-12:限时站倒计时按服务端时钟,不受手机钟快慢影响。
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const src = fs.readFileSync(path.join(__dirname, '../../pages/play/components/advanced-game/index.js'), 'utf8');

test('hydrate 记下 serverNow 与手机钟的偏移;老服务端没给就不动(偏移 0)', () => {
  assert.ok(src.includes('if (Number(state.serverNow) > 0) this._clockOffset = Number(state.serverNow) - Date.now();'));
});

test('倒计时与是否继续走表都按偏移后的「现在」算', () => {
  assert.ok(src.includes('const left = Math.max(0, Math.ceil((deadline - Date.now() - (this._clockOffset || 0)) / 1000));'));
  assert.ok(src.includes('if (deadline > Date.now() + (this._clockOffset || 0)) this._timer = setInterval(tick, 1000);'));
  assert.ok(!src.includes('(deadline - Date.now()) / 1000'));
  // 手机钟慢 30 秒:serverNow - local = +30s;截止在服务端 20 秒后 → 剩 20 秒(旧算法会显示 50 秒)
  const serverNow = 1_000_000, local = serverNow - 30_000, offset = serverNow - local, deadline = serverNow + 20_000;
  assert.equal(Math.max(0, Math.ceil((deadline - local - offset) / 1000)), 20);
});
