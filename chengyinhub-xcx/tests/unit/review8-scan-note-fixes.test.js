'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createEnv } = require('../playrun/pet/lib/host');

const ROOT = path.resolve(__dirname, '../..');

function openScan({ carol, kind, renderer = 'webview' }) {
  const env = createEnv({ root: ROOT });
  const shell = env.make('pages/playkit/components/playkit/index', {
    modern: true,
    show: true,
    carol,
    kit: { type: 'scan', title: '扫码测试', kind },
  });
  const child = [...shell.kids.values()].find((c) => c.tag === 'cy-playkit-scan');
  assert.ok(child, 'cy-playkit 应真渲染出 cy-playkit-scan');
  child.self.renderer = renderer;
  child.props({ show: false });
  child.props({ show: true });
  return { shell, child };
}

test('play/index.wxml 两处 cy-playkit 都透传 carol="{{carol}}"', () => {
  const wxml = fs.readFileSync(path.join(ROOT, 'pages/play/index.wxml'), 'utf8');
  const tags = wxml.match(/<cy-playkit\s[^>]*>/g) || [];
  assert.equal(tags.length, 2, '应找到内嵌与页级两处 cy-playkit');
  for (const tag of tags) {
    assert.match(tag, /\bcarol="\{\{carol\}\}"/, 'cy-playkit 缺少 carol 透传: ' + tag);
  }
});

test('分发器真渲染到 cy-playkit-scan：圣诞颂歌文字/语音/图片不开相机，显形开；普通页四档开；Skyline 全不开', () => {
  for (const kind of ['文字', '语音', '图片']) {
    const carolRes = openScan({ carol: true, kind, renderer: 'webview' });
    assert.equal(carolRes.child.self.data.carol, true, `carol=${kind} 未透传`);
    assert.equal(carolRes.child.self.data.camLive, false, `圣诞颂歌 ${kind} 不应开相机`);

    const normalRes = openScan({ carol: false, kind, renderer: 'webview' });
    assert.equal(normalRes.child.self.data.carol, false);
    assert.equal(normalRes.child.self.data.camLive, true, `普通页 ${kind} 应开半屏相机`);

    const skyRes = openScan({ carol: false, kind, renderer: 'skyline' });
    assert.equal(skyRes.child.self.data.camLive, false, `Skyline ${kind} 不应开相机`);
  }

  const carolAr = openScan({ carol: true, kind: '显形', renderer: 'webview' });
  assert.equal(carolAr.child.self.data.camLive, true, '圣诞颂歌 显形 非 Skyline 应开相机');
  const carolArSky = openScan({ carol: true, kind: '显形', renderer: 'skyline' });
  assert.equal(carolArSky.child.self.data.camLive, false, '圣诞颂歌 显形 Skyline 不应开相机');
});

function makeNoteHost() {
  const prevComp = global.Component;
  const prevBeh = global.Behavior;
  let def = null;
  global.Component = (d) => { def = d; };
  global.Behavior = (d) => d;
  try {
    const modPath = require.resolve(path.join(ROOT, 'pages/playkit/components/playkit-note/index.js'));
    delete require.cache[modPath];
    require(modPath);
  } finally {
    global.Component = prevComp;
    global.Behavior = prevBeh;
  }

  const events = [];
  const data = Object.assign({}, def.data, { show: true, done: false, mine: '', maxLength: 60, text: 'hello', draftKey: '', failureSeq: 0 });
  const ctx = Object.assign({
    data,
    setData(patch) { Object.assign(this.data, patch); },
    triggerEvent(n, d) { events.push({ n, d }); },
    selectComponent() { return null; },
  }, def.methods);
  return { def, ctx, events };
}

test('playkit-note 防连点：failureSeq、show=false、done=true 时都立刻放开（无需等 8 秒或卸载）', () => {
  // 1) failureSeq 增长（失败重试）
  {
    const { def, ctx, events } = makeNoteHost();
    ctx.onSubmit();
    assert.equal(events.length, 1, '首次提交应发出');
    ctx.onSubmit();
    assert.equal(events.length, 1, '连点应被 holdSubmit 拦住');
    def.observers.failureSeq.call(ctx, 1);
    ctx.onSubmit();
    assert.equal(events.length, 2, '收到失败后应立刻放开可重试');
    def.lifetimes.detached.call(ctx);
  }
  // 2) show -> false（关掉重开）
  {
    const { def, ctx, events } = makeNoteHost();
    ctx.onSubmit();
    assert.equal(events.length, 1);
    ctx.onSubmit();
    assert.equal(events.length, 1, '未关闭前仍拦截');
    def.observers['show, done, mine, maxLength'].call(ctx, false, false, '', 60);
    def.observers['show, done, mine, maxLength'].call(ctx, true, false, '', 60);
    ctx.setData({ text: 'again' });
    ctx.onSubmit();
    assert.equal(events.length, 2, '关闭重开后应立刻放开可再交');
    def.lifetimes.detached.call(ctx);
  }
  // 3) done -> true（完成后释放）
  {
    const { def, ctx } = makeNoteHost();
    ctx.onSubmit();
    assert.equal(ctx._sending, true, '提交后应处于锁定态');
    def.observers['show, done, mine, maxLength'].call(ctx, true, true, 'saved', 60);
    assert.equal(ctx._sending, false, 'done=true 后应释放 holdSubmit 锁');
    def.lifetimes.detached.call(ctx);
  }
});
