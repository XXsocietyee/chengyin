'use strict';
// 调音台(mixer):玩家端分发、提交形状与组件状态机。示例内容与音频地址均为虚构占位。
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { pickPlayKit, serverAction, serverPayload } = require('../../pages/play/utils/playkit-view.js');
const config = require('../../pages/publish/utils/publish/advanced-game-config.js');

const ROOT = path.join(__dirname, '../..');
const DIR = path.join(ROOT, 'pages/playkit/components/playkit-mixer');

const TRACKS = [
  { id: 'drum', label: '鼓', muted: false },
  { id: 'gtr', label: '吉他', muted: false },
  { id: 'voc', label: '人声', muted: true },
];
const seg = {
  title: '谁把声音删掉了', tracks: TRACKS,
  audioBefore: 'https://example.invalid/mixer/before.mp3', audioAfter: 'https://example.invalid/mixer/after.mp3',
  captionBefore: '只有鼓和吉他', captionAfter: '人声回来了',
  maxTries: 2, attempts: 0, finished: false, passed: false, lastCorrect: false, lastTrackId: '',
};

/* ---------- 最小组件宿主:属性默认值 + setData + observers + 生命周期,stage 与音频可替身 ---------- */
function loadDef() {
  let def;
  global.Component = (d) => { def = d; };
  global.Behavior = global.Behavior || ((b) => b);
  global.wx = global.wx || {};
  const file = require.resolve('../../pages/playkit/components/playkit-mixer/index.js');
  delete require.cache[file];
  require(file);
  return def;
}

function fakeAudio() {
  const ctx = { src: '', plays: 0, stops: 0, destroyed: false, currentTime: 0, duration: 0, handlers: {} };
  ['onTimeUpdate', 'onEnded', 'onStop', 'onError'].forEach((name) => { ctx[name] = (fn) => { ctx.handlers[name] = fn; }; });
  ctx.play = () => { ctx.plays++; };
  ctx.stop = () => { ctx.stops++; if (ctx.handlers.onStop) ctx.handlers.onStop(); };
  ctx.seek = () => {};
  ctx.destroy = () => { ctx.destroyed = true; };
  return ctx;
}

function mount(props) {
  const def = loadDef();
  const audios = [];
  global.wx = { createInnerAudioContext() { const a = fakeAudio(); audios.push(a); return a; }, vibrateShort() {} };
  const stage = { begins: [], wins: [], nudges: 0, begin(o) { this.begins.push(o || null); }, win(t) { this.wins.push(t); }, nudge() { this.nudges++; } };
  const events = [];
  const data = { reducedMotion: true };
  Object.keys(def.properties).forEach((k) => { data[k] = def.properties[k].value; });
  Object.assign(data, def.data);
  const inst = { data, events, stage, audios };
  Object.keys(def.methods).forEach((k) => { inst[k] = def.methods[k].bind(inst); });
  inst.setData = (patch) => { Object.assign(inst.data, patch); };
  inst.selectComponent = (id) => (id === '#cy-play-stage' ? stage : null);
  inst.triggerEvent = (name, detail) => events.push({ name, detail });
  inst.setProps = (patch) => {
    Object.assign(inst.data, patch);
    Object.keys(def.observers).forEach((key) => {
      const names = key.split(',').map((s) => s.trim());
      if (!names.some((n) => Object.prototype.hasOwnProperty.call(patch, n))) return;
      def.observers[key].apply(inst, names.map((n) => inst.data[n]));
    });
  };
  inst.lifetimes = def.lifetimes;
  inst.pageLifetimes = def.pageLifetimes;
  inst.setProps(Object.assign({ show: true }, props));
  return inst;
}
const tap = (inst, method, dataset) => inst[method]({ currentTarget: { dataset: dataset || {} } });

/* ---------- 分发与提交形状 ---------- */
test('mixer 段走 cy-playkit-mixer,答案与答错回复不在 kit 里', () => {
  const view = { sessionId: 3, version: 2, status: 'RUNNING', present: 'inline', playKit: { mixer: seg } };
  const kit = pickPlayKit(view, new Date());
  assert.equal(kit.type, 'mixer');
  assert.equal(kit.present, 'inline');
  assert.deepEqual(kit.tracks, TRACKS);
  assert.equal(kit.captionAfter, '人声回来了');
  assert.equal(kit.maxTries, 2);
  assert.ok(!('answer' in kit) && !('wrongReply' in kit));
});

test('提交按服务端 SUBMIT_MIXER 要的 trackId + unmuted 形状', () => {
  assert.equal(serverAction('mixer', 'submit'), 'SUBMIT_MIXER');
  assert.deepEqual(serverPayload('mixer', 'submit', { trackId: 'voc', unmuted: ['voc'] }), { trackId: 'voc', unmuted: ['voc'] });
});

test('客户端能力声明带 game.mixer', () => {
  const caps = require('../../pages/play/utils/client-capabilities.js');
  assert.ok(caps.keys().includes('game.mixer'));
});

/* ---------- 组件:开关 / 选中 / 确认 ---------- */
// 2026-12-07 kitsB:原型 web/src/world/games.js KIT.mixer —— 「▶ 播放这一段」+ 一排推子,点哪一列就是指认它被静音,
// 一下就交;对 = 绿圈 + 「对，X被静音了」+ 继续,错 = 变淡 + 红叉一句。没有开关 / 确认钮 / 通过章 / 对比卡(业主「与 HTML 完全一致」)
const gkResult = require('../../pages/playkit/utils/gk-result.js');

test('点一列推子就交:trackId + 把它打开(unmuted),判定回来前不收第二下', () => {
  const k = mount({ tracks: TRACKS });
  assert.equal(k.stage.begins.length, 1);
  assert.deepEqual(k.data.rows.map((r) => r.h), [30, 47, 64], '推钮高度照原型 --h');
  tap(k, 'onPick', { id: 'voc' });
  tap(k, 'onPick', { id: 'drum' });
  assert.deepEqual(k.events, [{ name: 'submit', detail: { trackId: 'voc', unmuted: ['voc'] } }]);
  assert.equal(k.data.submitting, true);
});

test('答错:那一列变淡、红叉一句(服务端 lastFeedback 优先,没有就「X一直在响」),不判过、可再选别的', () => {
  const k = mount({ tracks: TRACKS, maxTries: 2 });
  tap(k, 'onPick', { id: 'gtr' });
  k.setProps({ attempts: 1, lastCorrect: false, passed: false, lastTrackId: 'gtr', lastFeedback: '' });
  assert.equal(k.data.rows.find((r) => r.id === 'gtr').state, 'no');
  assert.deepEqual(k.data.gres, { ok: false, t: '吉他一直在响', quiet: false, fade: false });
  assert.equal(k.data.locked, false);
  assert.equal(k.stage.wins.length, 0);
  tap(k, 'onPick', { id: 'gtr' });
  assert.equal(k.events.length, 1, '点过错的那一列不再交');
  tap(k, 'onPick', { id: 'drum' });
  k.setProps({ attempts: 2, lastTrackId: 'drum', lastFeedback: '那一轨一直在响' });
  assert.equal(k.data.gres.t, '那一轨一直在响');
  gkResult.clearTimers(k);
  k.lifetimes.detached.call(k);
});

test('答对:绿圈 + 「对，X被静音了」+ 继续;之后锁住', () => {
  const k = mount({ tracks: TRACKS, captionAfter: seg.captionAfter });
  tap(k, 'onPick', { id: 'voc' });
  k.setProps({ attempts: 1, lastCorrect: true, passed: true, finished: true, lastTrackId: 'voc' });
  assert.equal(k.data.rows.find((r) => r.id === 'voc').state, 'yes');
  assert.equal(k.data.gres.ok, true);
  assert.equal(k.data.gres.t, '对，人声被静音了');
  assert.equal(k.data.locked, true);
  tap(k, 'onPick', { id: 'drum' });
  assert.equal(k.events.length, 1);
  k.onClose();
  assert.equal(k.events.pop().name, 'close', '「继续」走收起出口');
});

test('重进已通过的局:直接是绿圈 + 结果一句', () => {
  const k = mount({ tracks: TRACKS, attempts: 1, passed: true, finished: true, lastTrackId: 'voc' });
  assert.equal(k.data.gres.t, '对，人声被静音了');
  assert.equal(k.data.rows.find((r) => r.id === 'voc').state, 'yes');
  assert.equal(k.stage.wins.length, 0);
});

test('「▶ 播放这一段」:没过放复原前、过了放复原后;再点从头再放;没有音频不建播放器', () => {
  const k = mount({ tracks: TRACKS, audioBefore: seg.audioBefore, audioAfter: seg.audioAfter });
  assert.equal(k.data.hasAudio, true);
  k.onPlay();
  const a = k.audios[0];
  assert.equal(a.src, seg.audioBefore);
  assert.equal(a.plays, 1);
  // GAMES-B 1209:按钮不再随播放换字,playing 改为内部状态 _playing(死数据字段门禁 U4)
  assert.equal(k._playing, true);
  k.onPlay();
  // GAMES-B 1209:原型 play() 再点是停掉在响的、从头再放,不是停(业主批照原型)
  assert.equal(k._playing, true, '再点从头再放');
  assert.equal(a.plays, 2);
  k.setProps({ attempts: 1, passed: true, finished: true, lastTrackId: 'voc' });
  k.onPlay();
  assert.equal(k.audios.length, 1, '同一个播放器换音源');
  assert.equal(a.src, seg.audioAfter);
  a.handlers.onEnded();
  assert.equal(k._playing, false);
  const none = mount({ tracks: TRACKS });
  none.onPlay();
  assert.equal(none.audios.length, 0);
});

test('收尾:页面隐藏停播,收起停播,卸载停播并销毁', () => {
  const k = mount({ tracks: TRACKS, audioBefore: seg.audioBefore });
  k.onPlay();
  const a = k.audios[0];
  k.pageLifetimes.hide.call(k);
  assert.equal(k._playing, false);
  assert.ok(a.stops >= 1);
  k.onPlay();
  k.setProps({ show: false });
  assert.equal(k._playing, false);
  k.lifetimes.detached.call(k);
  assert.equal(a.destroyed, true);
});

/* ---------- 文案、无障碍与动效守则 ---------- */
test('每个可点的都有 aria-label 与 hover-class;不新增 @keyframes;对错不只靠颜色', () => {
  const wxml = fs.readFileSync(path.join(DIR, 'index.wxml'), 'utf8');
  const wxss = fs.readFileSync(path.join(DIR, 'index.wxss'), 'utf8');
  const taps = wxml.match(/<view[^>]*(bindtap|catchtap)=[^>]*>/g) || [];
  assert.ok(taps.length >= 3);
  taps.forEach((tag) => {
    assert.match(tag, /aria-label="/, tag);
    assert.match(tag, /hover-class="/, tag);
  });
  assert.doesNotMatch(wxss, /@keyframes/);
  assert.doesNotMatch(wxss, /shake/);
  assert.match(wxml, /mx__mark/);
  assert.match(wxml, /播放这一段/);
  assert.doesNotMatch(wxml.replace(/<!--[\s\S]*?-->/g, ''), /▶|■/);
  assert.match(wxml, />继续</, '原型 api.ok 带「继续」');
  // 2026-12-08 原型对齐(kitsA):红叉改用点阵显出的 cy-gk-mark(原型 ditherCross),不再是 .gmark__x1 两根线
  assert.match(wxml, /<cy-gk-mark[^>]*ok="\{\{gres\.ok\}\}"/, '错有红叉,不只是变淡');
  assert.match(wxss, /mx--reduced/);
});

test('分发器登记了 mixer 并把属性全部喂到', () => {
  const shell = fs.readFileSync(path.join(ROOT, 'pages/playkit/components/playkit/index.wxml'), 'utf8');
  const tag = shell.slice(shell.indexOf('<cy-playkit-mixer'), shell.indexOf('/>', shell.indexOf('<cy-playkit-mixer')));
  const def = loadDef();
  Object.keys(def.properties).forEach((prop) => {
    const attr = prop.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase());
    assert.match(tag, new RegExp('\\s' + attr + '="'), prop);
  });
  assert.match(fs.readFileSync(path.join(ROOT, 'pages/playkit/components/playkit/index.json'), 'utf8'), /playkit-mixer\/index/);
  const app = JSON.parse(fs.readFileSync(path.join(ROOT, 'app.json'), 'utf8'));
  assert.doesNotMatch(JSON.stringify(app), /mixer/, '不新增 app.json 页面');
});

/* ---------- 编辑器:读到 mixer 段不坏,原样带回 ---------- */
/* 2026-11-25:作者端目录与表单补齐后,mixer 不再是「未知段透传」—— 它是选得到、配得出的玩法段。
   这一条改成钉新的真源:读进来每个字段都在、本页校验放行、存回去不丢,答案与答错回复留在配置里(不进投影)。 */
test('发布编辑器认得 mixer 段:字段不丢,答案与答错回复留在配置里', () => {
  const catalog = require('../../pages/publish/utils/publish/node-game-catalog.js');
  const raw = { schemaVersion: config.SCHEMA_VERSION, mixer: Object.assign({ enabled: true, answer: 'voc', wrongReply: '再听听' }, seg) };
  const parsed = config.parse(JSON.stringify(raw));
  assert.equal(parsed.error, '');
  for (const [key, value] of Object.entries(raw.mixer)) assert.deepEqual(parsed.value.mixer[key], value, key);
  assert.equal(config.validate(parsed.value), '');
  assert.equal(catalog.detectGame(parsed.value), 'mixer');
  const saved = JSON.parse(config.serialize(parsed.value));
  for (const [key, value] of Object.entries(raw.mixer)) assert.deepEqual(saved.mixer[key], value, key);
  assert.equal(saved.mixer.answer, 'voc');
});

// 真机 z38 Q79b(乐队重聚 st6):① 开局静音的那一轨(config muted:true)M 要亮着 —— 以前 rows 算了 startMuted 却从没画;
// ② 点错一轨服务端回 attempts+1 + 作者的 wrongReply,✗ 与那句要看得见、留到下一次作答(以前 2.7s 就收,且排在贴屏底的推子下面落到屏外)
test('Q79b:开局静音轨 M 亮;点错 → ✗ + 作者回复常驻、排在播放钮上面;点对 → 过', () => {
  const wxml = fs.readFileSync(path.join(DIR, 'index.wxml'), 'utf8');
  const expr = wxml.match(/<view class="mx__m \{\{([^}]+)\}\}"/)[1];   // 真模板上的 is-on 表达式
  const lit = (inst, item) => new Function('item', 'selectedId', 'return ' + expr.replace(/\?\s*'is-on'\s*:\s*''/, ''))(item, inst.data.selectedId);
  assert.ok(wxml.indexOf('class="gres pk-in') < wxml.indexOf('class="acts mx__acts"'), '结果块排在播放钮上面');
  const m = mount({ tracks: TRACKS, maxTries: 3 });
  const byId = (id) => m.data.rows.find((r) => r.id === id);
  assert.deepEqual(m.data.rows.map((r) => [r.id, lit(m, r)]), [['drum', false], ['gtr', false], ['voc', true]], '人声开局静音,M 亮');
  // 点错:鼓(本来就在响)→ 交 { trackId: drum, unmuted:[drum] };鼓的 M 亮(被你静音了)
  tap(m, 'onPick', { id: 'drum' });
  assert.deepEqual(m.events.pop(), { name: 'submit', detail: { trackId: 'drum', unmuted: ['drum'] } });
  assert.equal(lit(m, byId('drum')), true);
  const timers = [];
  const realT = global.setTimeout; global.setTimeout = (fn, ms) => { timers.push(ms); return 0; };
  try {
    m.setProps({ attempts: 1, passed: false, lastTrackId: 'drum', lastFeedback: '这一轨本来就在响，再听听少了谁' });
  } finally { global.setTimeout = realT; }
  assert.deepEqual([m.data.gres.ok, m.data.gres.t], [false, '这一轨本来就在响，再听听少了谁'], '✗ + 作者的答错回复');
  assert.ok(!timers.some((ms) => ms >= 2000 && ms <= 3000), '不再 2.2s 淡、2.7s 收:留到下一次作答');
  assert.equal(byId('drum').state, 'no');
  // 再点对:人声(静音轨)→ 交、M 灭(打开了)
  m.setData({ submitting: false, cooldownLeft: 0 });
  tap(m, 'onPick', { id: 'voc' });
  assert.deepEqual(m.events.pop(), { name: 'submit', detail: { trackId: 'voc', unmuted: ['voc'] } });
  assert.equal(lit(m, byId('voc')), false, '点了静音轨 = 把它打开,M 灭');
  m.setProps({ attempts: 2, passed: true, lastTrackId: 'voc', lastFeedback: '' });
  assert.equal(m.data.gres.ok, true);
});
