'use strict';
/* 1.06 真机自报(只在体验版 / 开发版开,正式版完全不挂):业主手机上「点了没反应 / 很久才响应」我们在模拟器复现不了。
 * 每 15 秒把这一段的读数作为一条 client_perf 埋点送回服务端:
 *   - 逻辑线程卡顿:每 250ms 一拍,记最大延迟和超过 200ms 的次数(点按排队就是它)
 *   - setData:次数、总耗时、最慢的几个 key 和耗时
 *   - 此刻开着的层(弹窗 / 半屏 / 玩法 / 相机)、页面段数、机型、报错
 * 不收集任何文字内容、位置、账号信息(埋点通道本身也会去掉敏感字段)。 */
const analytics = require('../../../utils/analytics.js');

const TICK_MS = 250;
const FLUSH_MS = 15000;

function envVersion() {
  try { return wx.getAccountInfoSync().miniProgram.envVersion || 'release'; } catch (e) { return 'release'; }
}

function attach(page) {
  if (!page || page._perfProbe) return;
  const env = envVersion();
  if (env === 'release') return;
  const st = page._perfProbe = { lagMax: 0, lag200: 0, sdN: 0, sdMs: 0, keys: {}, errs: [], t0: Date.now(), seq: 0 };
  let last = Date.now();
  st.tick = setInterval(() => {
    const now = Date.now();
    const lag = now - last - TICK_MS;
    last = now;
    if (lag > st.lagMax) st.lagMax = lag;
    if (lag > 200) st.lag200 += 1;
  }, TICK_MS);
  st.flush = setInterval(() => flush(page, env), FLUSH_MS);
  if (typeof wx.onError === 'function') {
    st.onErr = (msg) => { if (st.errs.length < 5) st.errs.push(String(msg || '').slice(0, 160)); };
    wx.onError(st.onErr);
  }
  let model = '';
  try { const d = wx.getDeviceInfo ? wx.getDeviceInfo() : wx.getSystemInfoSync(); model = (d.platform || '') + ' ' + (d.model || ''); } catch (e) { model = ''; }
  st.model = model.slice(0, 40);
}

/** setData 包装里调:记一次耗时(ms)和这次写到的顶层 key */
function record(page, patch, ms) {
  const st = page && page._perfProbe;
  if (!st) return;
  st.sdN += 1;
  st.sdMs += ms;
  Object.keys(patch || {}).forEach((k) => {
    const top = k.split(/[.[]/)[0];
    const r = st.keys[top] || (st.keys[top] = { n: 0, ms: 0, max: 0 });
    r.n += 1; r.ms += ms; if (ms > r.max) r.max = ms;
  });
}

function layers(d) {
  const on = (x) => !!(x && x.show);
  const out = [];
  if (on(d.chapterGate)) out.push('gate');
  if (on(d.sheet)) out.push('sheet');
  if (on(d.leavePop)) out.push('leave');
  if (on(d.chapterPick)) out.push('pick');
  if (on(d.mapPopup)) out.push('map');
  if (d.sessionToolsOpen) out.push('tools');
  if (d.themeBackpackOpen) out.push('bag');
  if (on(d.playKit)) out.push('kit' + (d.playKit.cam ? 'Cam' : ''));
  if (d.carolTreesShow) out.push('trees');
  if (on(d.medal)) out.push('medal');
  if (d.showFinish) out.push('finish');
  if (d.carolWaiting) out.push('wait');
  return out.join('+') || '-';
}

function flush(page, env) {
  const st = page && page._perfProbe;
  if (!st || page._playDisposed) return;
  const d = page.data || {};
  const top = Object.keys(st.keys).map((k) => [k, st.keys[k]]).sort((a, b) => b[1].ms - a[1].ms).slice(0, 8)
    .map(([k, r]) => k + ':' + r.n + 'x' + Math.round(r.ms) + 'ms(max' + Math.round(r.max) + ')').join(' ');
  // 1221 审查 E4:analytics.track 只收 payload.properties(平铺的读数全被丢,库里是 {});单个字符串超过 64 字也会被丢,先截断。
  const cut = (s) => String(s || '').slice(0, 64);
  const properties = {
    env, dev: cut(st.model), seq: ++st.seq, win: Math.round((Date.now() - st.t0) / 1000),
    lagMax: st.lagMax, lag200: st.lag200, sdN: st.sdN, sdMs: Math.round(st.sdMs), top: cut(top),
    lay: cut(layers(d)), paras: (d.chapterParas || []).length, plim: d.paraLimit || 0, kit: d.kitReady ? 1 : 0,
    errs: cut(st.errs.join(' | ')),
  };
  const payload = { bizType: 'play_perf', bizId: d.topicId ? Number(d.topicId) : null, properties };
  try { analytics.track('client_perf', payload); } catch (e) { /* 送不出去就算了 */ }
  st.lagMax = 0; st.lag200 = 0; st.sdN = 0; st.sdMs = 0; st.keys = {}; st.errs = []; st.t0 = Date.now();
}

function detach(page) {
  const st = page && page._perfProbe;
  if (!st) return;
  clearInterval(st.tick); clearInterval(st.flush);
  if (st.onErr && typeof wx.offError === 'function') wx.offError(st.onErr);
  try { flush(page, envVersion()); } catch (e) { /* 离页最后一包 */ }
  page._perfProbe = null;
}

module.exports = { attach, record, detach, layers, _flush: flush };
