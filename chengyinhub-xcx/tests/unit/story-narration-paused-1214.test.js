'use strict';
/* 2026-12-14 1.04 审计:
 * 1) 用户暂停(边走边听播放器 / 悬浮窗 / 来电)后,滚动触发的 reveal() 只记已读、排在暂停那段后面,不自己念;
 *    只有点继续(onWalkVoice → resume)才接着念;播放器 held 留着、playing 为空 → 显示 ▶。
 * 2) 悬浮窗 / 锁屏关掉(Stop)、stop()、被新段顶掉:corridor 片段的 onEnd 都要调,主题音乐不再一直压低。 */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createStoryNarration } = require('../../pages/play/utils/story-narration.js');

function fakeWx() {
  const m = { calls: [], h: {}, paused: true, _src: '', srcs: [] };
  Object.defineProperty(m, 'src', { get: () => m._src, set(v) { m.srcs.push(v); m._src = v; m.paused = false; } });
  ['play', 'pause', 'stop'].forEach((k) => { m[k] = () => { m.calls.push(k); m.paused = k !== 'play'; }; });
  ['Play', 'Pause', 'Stop', 'Ended', 'Error'].forEach((ev) => { m['on' + ev] = (f) => { m.h[ev] = f; }; });
  m.fire = (ev) => { m.paused = ev !== 'Play'; m.h[ev](); };
  return { mgr: m, setInnerAudioOption() {}, getBackgroundAudioManager: () => m };
}
function make() {
  const w = fakeWx();
  const ui = { held: '', playing: '', ducks: [] };
  const n = createStoryNarration({ wx: w, duck: (v) => ui.ducks.push(v), onChange: (k) => { ui.playing = k; }, onHeld: (k) => { ui.held = k; } });
  return { n, m: w.mgr, ui };
}
const P = (k) => ({ key: k, url: 'https://cdn.example.cn/' + k + '.m4a' });

for (const how of ['pill', 'float', 'call']) {
  test('暂停着(' + how + ')滚动 reveal 不自己念;点继续才念,新段排在后面', () => {
    const { n, m, ui } = make();
    n.reveal([P('a')]);
    m.fire('Play');
    if (how === 'pill') { n.pause(); m.fire('Pause'); } else m.fire('Pause');
    assert.deepEqual([ui.held, ui.playing], ['a', ''], '播放器显示 ▶');
    for (let i = 0; i < 3; i += 1) assert.equal(n.reveal([P('b'), P('c')]), false);
    assert.deepEqual(m.srcs, [P('a').url], '没换段');
    assert.equal(m.calls.includes('play'), false);
    assert.deepEqual([ui.held, ui.playing, n.held(), n.playing()], ['a', '', 'a', '']);
    assert.equal(n.resume(), true);
    assert.deepEqual([ui.held, ui.playing], ['a', 'a']);
    m.fire('Play');
    m.fire('Ended');
    assert.equal(n.playing(), 'b');
    m.fire('Play');
    m.fire('Ended');
    assert.equal(n.playing(), 'c');
    assert.deepEqual(m.srcs, ['a', 'b', 'c'].map((k) => P(k).url));
  });
}

test('悬浮窗 / 锁屏关掉(Stop):corridor 片段 onEnd 调一次,压低放开', () => {
  const { n, m } = make();
  let ended = 0;
  assert.equal(n.playClip({ key: 'corridor:1', url: P('x').url, onEnd: () => { ended += 1; } }), true);
  m.fire('Play');
  m.fire('Stop');
  assert.equal(ended, 1);
  n.stop();
  assert.equal(ended, 1, '只调一次');
});

test('corridor 片段暂停后关掉、stop()、被新段顶掉:onEnd 都会调', () => {
  const { n, m } = make();
  const ended = [];
  n.playClip({ key: 'c1', url: P('x').url, onEnd: () => ended.push('c1') });
  m.fire('Play');
  m.fire('Pause');
  m.fire('Stop');
  n.playClip({ key: 'c2', url: P('y').url, onEnd: () => ended.push('c2') });
  n.stop();
  n.playClip({ key: 'c3', url: P('z').url, onEnd: () => ended.push('c3') });
  n.reveal([P('d')]);
  assert.deepEqual(ended, ['c1', 'c2', 'c3']);
});
