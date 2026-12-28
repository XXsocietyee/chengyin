'use strict';
// 第二十四批：第一章收尾屏(endOnly)关掉进入第二章时，直接以 chLead 落位展示第二章章名（不经 chWait/.is-set 空等 1.1–1.6 秒）。
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '../..');
const order = require(path.join(ROOT, 'pages/play/utils/play-order.js'));

function makePage({ dice = true, carol = false } = {}) {
  const calls = [];
  const p = {
    _playDisposed: false,
    _chEnterGen: 1,
    _lead: false,
    data: {
      dice: { on: dice },
      carol,
      chapterFull: true,
      chapterGate: { show: true, endOnly: true, bare: true, under: true },
      chapterParas: [],
      chEnter: '',
      chLead: false,
      chWait: false,
      chShift: 0,
      lookSheet: false,
    },
    _orderLeads() { return !this.data.carol && !!(this.data.dice && this.data.dice.on); },
    _orderDone() {},
    _enterLater(_ms, fn) { calls.push(['later', _ms]); if (fn) fn(); },
    _orderSpot(cb) { calls.push(['spot']); this._spotCb = cb; },
    setData(patch, cb) {
      calls.push(['set', Object.assign({}, patch)]);
      Object.assign(this.data, patch);
      if (cb) cb();
    },
  };
  p._orderEnter = order.methods._orderEnter.bind(p);
  return { p, calls };
}

test('endOnly 收尾屏退出进第二章：_orderEnter 直接走 chLead 立即露章名，不经过 chWait/.is-set', () => {
  const idx = fs.readFileSync(path.join(ROOT, 'pages/play/index.js'), 'utf8');
  assert.match(idx, /endOnly\) return this\._endGateOff\(\);/.source ? /endOnly\) return this\._endGateOff\(\);/ : /$^/);

  const wxss = fs.readFileSync(path.join(ROOT, 'pages/play/index.wxss'), 'utf8');
  assert.match(wxss, /\.chfull\.ch-cin\.ch-lead \.ch-li,\s*\.chfull\.ch-cin\.ch-lead \.chh\s*\{\s*opacity:\s*1;\s*transition:\s*none;\s*\}/);
  assert.match(wxss, /\.chfull\.is-bare \.chprior__h,\s*\.chfull\.is-bare \.chh\s*\{\s*opacity:\s*1;\s*transform:\s*none;\s*transition:\s*none;\s*\}/);

  // 模拟收尾屏关掉时设 _lead = true 后进入第二章
  const { p, calls } = makePage({ dice: true, carol: false });
  p._lead = true;
  const handled = p._orderEnter();
  assert.equal(handled, true);
  assert.equal(p.data.chWait, false, '不得进入 chWait/.is-set 隐藏章名');
  assert.equal(p.data.chLead, true, '必须走 chLead 直接露出第二章章名');
  assert.equal(p.data.chShift, 0, '章名不得位移');
  assert.ok(!calls.some((c) => c[0] === 'spot'), '不得等 _orderSpot');
  assert.equal(calls[0][1].chEnter, 'hold');
  assert.equal(calls[0][1].chLead, true);
});

test('重进（无 endOnly）仍保留 chWait + _orderSpot；圣诞颂歌不受影响', () => {
  const { p, calls } = makePage({ dice: true, carol: false });
  p._lead = false;
  assert.equal(p._orderEnter(), true);
  assert.equal(p.data.chWait, true);
  assert.ok(calls.some((c) => c[0] === 'spot'));

  const carol = makePage({ dice: false, carol: true });
  assert.equal(carol.p._orderEnter(), false);
});

test('收尾屏一开始淡，下一章就在底下铺好；等队长放行、没有章间骑行、圣诞颂歌的不铺', () => {
  const run = (o = {}) => {
    let went = 0
    const p = Object.assign({ _chapterEndThen() { went += 1; p.inTx = p._legInTx; p._chapterEndThen = null; p._chEnterPending = true; order.methods._orderCover.call(p, 0) }, _endLay: order.methods._endLay, _orderLeads: () => !o.carol, _leadHolds: () => !!o.held,
      data: { chRide: o.ride !== false, chapter: { id: 2 }, chapterGate: { show: true, endOnly: true } }, setData(x, cb) { Object.assign(this.data, x); if (cb) cb.call(this) } })
    order.methods.onGateBare.call(p); return { went, p }
  }
  const { went, p } = run()
  assert.equal(went, 1); assert.equal(p.inTx, true, '不再盖一层外观转场'); assert.equal(p._legInTx, false); assert.equal(p._endLaid, true); assert.equal(p.data.chEnter, 'hold')
  for (const o of [{ held: true }, { ride: false }, { carol: true }]) { const r = run(o); assert.equal(r.went, 0); assert.ok(!r.p._endLaid) }
})
