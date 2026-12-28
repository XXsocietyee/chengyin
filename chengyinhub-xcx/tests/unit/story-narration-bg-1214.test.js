'use strict';
/* 2026-12-14 业主:「最好能后台播放,微信有个悬浮窗可以暂停和开始」。
 * 章节旁白换到 wx.getBackgroundAudioManager:离开小程序 / 锁屏接着念,悬浮窗与锁屏可暂停、继续;
 * 悬浮窗暂停不算念完;回前台对一遍真实状态;重进同一段不从 0 再来;开始玩法 / 离开故事流 / 关音频 / 卸载 stop()(悬浮窗消失);
 * 音乐(InnerAudioContext)切后台停一路,回前台续上。 */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { createStoryNarration, narrMeta } = require('../../pages/play/utils/story-narration.js');
const { createAudioSession } = require('../../pages/play/utils/audio-session.js');

function fakeMgr() {
  const m = { calls: [], handlers: {}, paused: true, title: '', epname: '', singer: '', coverImgUrl: '', _src: '', srcSets: [] };
  Object.defineProperty(m, 'src', {
    get() { return m._src; },
    set(v) { m.srcSets.push({ src: v, title: m.title, epname: m.epname, singer: m.singer, coverImgUrl: m.coverImgUrl }); m._src = v; m.paused = false; },
  });
  ['play', 'pause', 'stop'].forEach((k) => { m[k] = () => { m.calls.push(k); m.paused = k !== 'play'; }; });
  ['Play', 'Pause', 'Stop', 'Ended', 'Error'].forEach((ev) => { m['on' + ev] = (f) => { m.handlers[ev] = f; }; });
  m.fire = (ev) => { if (ev === 'Pause' || ev === 'Stop') m.paused = true; if (ev === 'Play') m.paused = false; m.handlers[ev](); };
  return m;
}
function fakeWx(withBg) {
  const inner = [];
  const w = {
    inner,
    setInnerAudioOption: (o) => { w.muteOpt = o; },
    createInnerAudioContext: () => {
      const c = { calls: [], src: '', paused: true };
      ['play', 'pause', 'stop', 'destroy'].forEach((k) => { c[k] = () => { c.calls.push(k); c.paused = k !== 'play'; }; });
      c.onEnded = (f) => { c.ended = f; };
      c.onError = (f) => { c.error = f; };
      inner.push(c);
      return c;
    },
  };
  if (withBg) { w.mgr = fakeMgr(); w.getBackgroundAudioManager = () => w.mgr; }
  return w;
}
function make(w, extra) {
  const seen = [];
  const ducks = [];
  const n = createStoryNarration(Object.assign({
    wx: w,
    duck: (on) => ducks.push(on),
    onChange: (k) => seen.push(k),
    meta: () => narrMeta({ chapter: { name: '马利的鬼魂', cover: 'http://cdn.example.cn/c.jpg' }, topicName: '圣诞颂歌', topicCover: 'https://cdn.example.cn/t.jpg' }),
  }, extra || {}));
  return { n, seen, ducks };
}
const A = { key: 'c1|a', url: 'https://cdn.example.cn/a.m4a?sig=1' };
const B = { key: 'c1|b', url: 'https://cdn.example.cn/b.m4a?sig=1' };

test('后台播放器:先写标题 / 专辑 / 歌手 / 封面再设 src;切后台(hide)照常念,不暂停', () => {
  const w = fakeWx(true);
  const { n, seen, ducks } = make(w);
  assert.equal(n.reveal([A]), true);
  assert.deepEqual(w.mgr.srcSets, [{ src: A.url, title: '马利的鬼魂', epname: '圣诞颂歌', singer: '圣诞颂歌', coverImgUrl: 'https://cdn.example.cn/c.jpg' }]);
  assert.equal(w.inner.length, 0, '不建 InnerAudioContext');
  assert.deepEqual(w.muteOpt, { obeyMuteSwitch: false }, 'iOS 静音键开着照样念');
  n.hide();
  assert.deepEqual(w.mgr.calls, [], '切后台不 pause / stop');
  assert.equal(w.mgr.paused, false);
  assert.equal(n.playing(), A.key);
  assert.deepEqual(seen, [A.key]);
  assert.deepEqual(ducks, [true]);
  assert.equal(n.resumeHidden(), false);
});

test('悬浮窗 / 锁屏暂停:记成暂停(可续),不当念完、不接下一段;悬浮窗继续:接着念同一段', () => {
  const w = fakeWx(true);
  let ended = 0;
  const { n, seen, ducks } = make(w);
  n.playClip({ key: 'clip', url: A.url, onEnd: () => { ended += 1; } });
  w.mgr.fire('Play');
  w.mgr.fire('Pause');
  assert.equal(ended, 0, '暂停不是念完');
  assert.equal(n.playing(), '');
  assert.equal(n.held(), 'clip');
  assert.deepEqual(seen, ['clip', '']);
  assert.deepEqual(ducks, [true, false]);
  assert.equal(n.resumeHidden(), false, '回前台不把玩家按的暂停顶回来');
  assert.equal(w.mgr.srcSets.length, 1);
  w.mgr.fire('Play');
  assert.equal(n.playing(), 'clip');
  assert.deepEqual(seen, ['clip', '', 'clip']);
  assert.deepEqual(ducks, [true, false, true]);
  assert.equal(w.mgr.srcSets.length, 1, '继续不重设 src(不从头念)');
  w.mgr.fire('Ended');
  assert.equal(ended, 1);
  assert.equal(n.playing(), '');
});

test('排队的下一段:悬浮窗暂停时留着,继续后念完才接上', () => {
  const w = fakeWx(true);
  const { n } = make(w);
  n.reveal([A, B]);
  w.mgr.fire('Play');
  w.mgr.fire('Pause');
  assert.equal(w.mgr.srcSets.length, 1, '暂停不接下一段');
  w.mgr.fire('Play');
  w.mgr.fire('Ended');
  assert.equal(n.playing(), B.key);
  assert.deepEqual(w.mgr.srcSets.map((x) => x.src), [A.url, B.url]);
  w.mgr.fire('Error');   // 放不出来静默跳过
  assert.equal(n.playing(), '');
});

test('回前台 sync():后台时悬浮窗上的暂停 / 继续没送到也按真实状态对齐', () => {
  const w = fakeWx(true);
  const { n, seen } = make(w);
  n.reveal([A]);
  w.mgr.fire('Play');
  w.mgr.paused = true;   // 事件没送到
  n.sync();
  assert.equal(n.playing(), '');
  assert.equal(n.held(), A.key);
  w.mgr.paused = false;
  n.sync();
  assert.equal(n.playing(), A.key);
  n.sync();
  assert.deepEqual(seen, [A.key, '', A.key]);
});

test('换段时播放器回声的 Stop / Pause 不算玩家关掉;来电 / 别的 App 抢走声音只记暂停,不抢回来', () => {
  const w = fakeWx(true);
  const { n } = make(w);
  n.reveal([A]);
  w.mgr.fire('Play');
  n.reveal([B]);
  w.mgr.fire('Stop');   // 换 src 的回声
  assert.equal(n.playing(), B.key);
  w.mgr.fire('Play');
  w.mgr.fire('Pause');   // 来电
  n.sync();
  assert.equal(w.mgr.calls.filter((c) => c === 'play').length, 0, '不自己 play() 抢回来');
  assert.equal(n.held(), B.key);
});

test('悬浮窗关掉(Stop):不再记着这一段,也不接下一段', () => {
  const w = fakeWx(true);
  let ended = 0;
  const { n, ducks } = make(w);
  n.reveal([A, B]);
  n.playClip({ key: 'clip', url: A.url, onEnd: () => { ended += 1; } });
  w.mgr.fire('Play');
  w.mgr.fire('Stop');
  assert.equal(n.held(), '');
  assert.equal(ended, 1, '2026-12-14 审计:关掉也调 onEnd(放开 corridor 压低)');
  assert.equal(ducks[ducks.length - 1], false);
});

test('页面重进:同一段已经在后台念着,不从 0 再来(签名不同也认得);接手后由新页面控制', () => {
  const w = fakeWx(true);
  const first = make(w);
  first.n.reveal([A]);
  w.mgr.fire('Play');
  const second = make(w);
  second.n.reveal([{ key: A.key, url: 'https://cdn.example.cn/a.m4a?sig=2' }]);
  assert.equal(w.mgr.srcSets.length, 1, '没重设 src');
  assert.equal(second.n.playing(), A.key);
  first.n.stop();
  assert.deepEqual(w.mgr.calls, [], '旧页面已不持有播放器,停不掉新页面的');
  w.mgr.fire('Pause');
  assert.equal(second.n.held(), A.key);
  assert.equal(second.seen[second.seen.length - 1], '');
  second.n.reveal([{ key: 'c1|a2', url: 'https://cdn.example.cn/a.m4a?sig=3' }]);
  assert.deepEqual(w.mgr.calls, [], '2026-12-14 审计:暂停着读到新段不自己放');
  second.n.resume();
  assert.deepEqual(w.mgr.calls, ['play'], '点继续:暂停着的同一段接着放,不从头');
});

test('开始玩法 / 离开故事流 stop()、关音频、卸载:后台播放器 stop(),悬浮窗消失;暂停着也 stop', () => {
  const w = fakeWx(true);
  const { n } = make(w);
  n.reveal([A]);
  n.stop();
  assert.deepEqual(w.mgr.calls, ['stop']);
  assert.equal(n.held(), '');
  n.reveal([B]);
  w.mgr.fire('Play');
  w.mgr.fire('Pause');   // 悬浮窗暂停着
  n.stop();
  assert.deepEqual(w.mgr.calls, ['stop', 'stop']);
  n.setOn(true);
  n.playClip({ key: 'x', url: A.url });
  n.setOn(false);
  assert.deepEqual(w.mgr.calls, ['stop', 'stop', 'stop']);
  n.setOn(true);
  n.playClip({ key: 'y', url: B.url });
  n.destroy();
  assert.deepEqual(w.mgr.calls, ['stop', 'stop', 'stop', 'stop']);
  w.mgr.fire('Play');   // 卸载后别的地方放起来:已不持有,不再回调
  assert.equal(n.playing(), '');
});

test('停了 / 念完了再放同一段:重新设 src(从头念),不当成「后台还在念」去接手', () => {
  const w = fakeWx(true);
  const { n } = make(w);
  n.playClip({ key: 'x', url: A.url });
  n.stop();
  n.playClip({ key: 'x2', url: A.url });
  assert.equal(w.mgr.srcSets.length, 2);
  w.mgr.fire('Play');
  w.mgr.fire('Ended');
  n.playClip({ key: 'x3', url: A.url });
  assert.equal(w.mgr.srcSets.length, 3);
  assert.deepEqual(w.mgr.calls, ['stop']);
});

test('边走边听里的暂停 / 继续:pause() 暂停后台播放器,resume() 接着念同一段', () => {
  const w = fakeWx(true);
  const { n } = make(w);
  n.reveal([A]);
  w.mgr.fire('Play');
  n.pause();
  assert.deepEqual(w.mgr.calls, ['pause']);
  w.mgr.fire('Pause');   // 自己暂停的回声
  assert.equal(n.held(), A.key);
  assert.equal(n.resume(), true);
  assert.deepEqual(w.mgr.calls, ['pause', 'play']);
  assert.equal(n.playing(), A.key);
});

test('拿不到后台播放器:退回 InnerAudioContext,切后台停、回前台续(原行为)', () => {
  const w = fakeWx(false);
  const { n } = make(w);
  assert.equal(w.inner.length, 0);
  n.reveal([A]);
  const c = w.inner[0];
  assert.deepEqual(c.calls, ['stop', 'play']);
  n.hide();
  assert.equal(c.calls[c.calls.length - 1], 'pause');
  assert.equal(n.resumeHidden(), true);
  assert.equal(c.calls[c.calls.length - 1], 'play');
  n.pause();
  assert.equal(n.resumeHidden(), false, '页面里按的暂停不在回前台时续');
  n.sync();   // 没有后台播放器:什么都不做
  assert.equal(n.held(), A.key);
});

test('narrMeta:章名做标题,主题名做专辑 / 歌手,封面升 https、没有章节封面用主题封面', () => {
  assert.deepEqual(narrMeta({ chapter: { name: '马利的鬼魂' }, topicName: '圣诞颂歌', topicCover: 'https://a.cn/t.jpg' }),
    { title: '马利的鬼魂', epname: '圣诞颂歌', singer: '圣诞颂歌', coverImgUrl: 'https://a.cn/t.jpg' });
  assert.deepEqual(narrMeta(null), { title: '城瘾', epname: '城瘾', singer: '城瘾', coverImgUrl: '' });
});

test('音乐切后台停一路:pauseOne 只停在放的,回前台 resumeAll 续上;没在放的不续', () => {
  const s = createAudioSession({});
  const mk = (playing) => ({ paused: !playing, calls: [], pause() { this.calls.push('pause'); this.paused = true; }, play() { this.calls.push('play'); this.paused = false; } });
  const theme = s.register(mk(true), { kind: 'ambient' });
  const station = s.register(mk(false), { kind: 'ambient' });
  s.pauseOne(theme); s.pauseOne(station); s.pauseOne(null);
  assert.deepEqual(theme.calls, ['pause']);
  assert.deepEqual(station.calls, []);
  s.resumeAll();
  assert.deepEqual(theme.calls, ['pause', 'play']);
  assert.deepEqual(station.calls, []);
});

test('游玩页接线:onHide 不停旁白、停音乐;onShow 先对状态、只续切后台停下的;卸载销毁;边走边听胶囊暂停 / 继续', () => {
  const root = path.join(__dirname, '../../pages/play');
  const js = fs.readFileSync(path.join(root, 'index.js'), 'utf8');
  const walk = fs.readFileSync(path.join(root, 'utils/flow-walk.js'), 'utf8');
  assert.match(js, /onHide\(\) \{(?:(?!\n  \},)[\s\S])*?this\._storyNarration\.hide\(\); audioSession\.pauseOne\(this\._themeBgm\); audioSession\.pauseOne\(this\._stationBgm\);/);
  assert.match(js, /onShow\(\) \{[\s\S]{0,1500}audioSession\.resumeAll\(\); if \(this\._storyNarration\) this\._storyNarration\.sync\(\);/);
  assert.match(js, /this\._storyNarration\.resumeHidden\(\);/);
  assert.doesNotMatch(js, /this\._storyNarration\.resume\(\);/);
  assert.match(js, /onUnload\(\) \{(?:(?!\n  \},)[\s\S])*?this\._storyNarration\.destroy\(\)/);
  assert.match(js, /meta: \(\) => storyNarration\.narrMeta\(this\.data\)/);
  // 2026-12-14 边走边听那一屏已不可达(业主「没有新的一页」),代码删除;那一屏的旁白钮(walk.voice / walk.voiceOn)随之删除,胶囊的暂停 / 继续仍在下面钉住
  assert.match(js, /this\._voiceDucking = on;/);
  assert.match(walk, /onWalkVoice\(\) \{ const sn = this\._storyNarration; if \(sn && sn\.held\(\)\) \{ if \(sn\.playing\(\)\) sn\.pause\(\); else sn\.resume\(\) \}/);
  const app = JSON.parse(fs.readFileSync(path.join(__dirname, '../../app.json'), 'utf8'));
  assert.ok((app.requiredBackgroundModes || []).includes('audio'), 'app.json 声明后台音频');
});

test('圣诞颂歌混音接管旧章，前后台只恢复原进度，旧播放器事件和正文不重播', () => {
  const wx = fakeWx(true), { n } = make(wx);
  n.reveal([A]);
  wx.mgr.fire('Play');
  const item = { key: 'ending-A', url: 'https://cdn.example.cn/ending-A.m4a' };
  n.playMix(item);
  const ctx = wx.inner[0];
  assert.equal(wx.mgr.paused, true);
  assert.equal(ctx.src, item.url);
  ctx.currentTime = 2.135;
  wx.mgr.fire('Ended');
  assert.equal(n.playing(), item.key);
  assert.equal(n.playClip(A), false);
  assert.equal(n.reveal([A], true), false);
  n.hide();
  assert.equal(n.mixTime(), 2.135);
  assert.equal(n.resumeHidden(), true);
  assert.equal(n.playing(), item.key);
  n.pause();
  n.hide();
  assert.equal(n.resumeHidden(), false);
  assert.equal(n.mixTime(), 2.135);
  assert.equal(n.resume(), true);
  assert.equal(wx.inner.length, 1);
  assert.equal(wx.mgr.srcSets.length, 1);
  n.skipMix();
  assert.equal(n.mixTime(), null);
  assert.equal(n.reveal([A], true), false);
  n.stop();
  assert.equal(n.reveal([A], true), true);
  ctx.error();
  assert.equal(n.playing(), A.key);
  n.destroy();
});

test('上一章手动暂停时，结局也等待恢复；关音乐不自动起播', () => {
  const wx = fakeWx(true), { n } = make(wx);
  n.reveal([A]);
  wx.mgr.fire('Play');
  n.pause();
  n.playMix({ key: 'ending-B', url: 'https://cdn.example.cn/ending-B.m4a' });
  assert.equal(n.playing(), '');
  assert.equal(n.mixTime(), 0);
  assert.equal(wx.inner.length, 0);
  assert.equal(n.resume(), true);
  assert.equal(n.playing(), 'ending-B');
  n.setOn(false);
  n.playMix(A);
  assert.equal(n.playing(), '');
  assert.equal(n.mixTime(), null);
  n.destroy();
});

test('票夹接播的秒数只作用于首段，暂停继续不重设音源', () => {
  for (const bg of [true, false]) {
    const w = fakeWx(bg);
    const { n } = make(w);
    n.reveal([{ ...A, startTime: 10.1 }, B]);
    const audio = bg ? w.mgr : w.inner[0];
    assert.equal(audio.startTime, 10.1);
    n.pause();
    assert.equal(audio.paused, true);
    n.resume();
    if (bg) assert.equal(audio.srcSets.length, 1);
    if (bg) audio.fire('Ended'); else audio.ended();
    assert.equal(audio.src, B.url);
    assert.equal(audio.startTime, 0);
    n.stop();
  }
});
