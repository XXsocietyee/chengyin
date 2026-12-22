// 真机 z49 Q107c(安卓 Skyline,消失的她 st1 字符池):整屏玩法里点「要个提示」没反应 —— 提示弹窗其实开了,但开在整屏玩法底下,
// 玩法收起后才露出来。原因:play-help.wxml 被 include 在页面根 .play 里(proto-pop .ppw z 130),整屏玩法 #playKit 是 .play 之后的根兄弟,
// 台面 .st 用 var(--cy-z-sheet)=800。WebView 按 z-index 压,Skyline(z-index 只在兄弟间比、var 不认)按文档顺序压,两端都在下面。
// 所有玩法的「要个提示」都走 分发器 onHint → 页面 case 'hint' → openHelpPanel → 这一个弹窗(高级玩法面板的「提示」也是),所以只钉这一处。
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ROOT = path.join(__dirname, '../..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');

/** 去掉注释后,算出某个位置在不在根 <view class="play …"> 里(按开闭 view 计深度) */
function insidePlayRoot(wxml, at) {
  const src = wxml.replace(/<!--[\s\S]*?-->/g, (m) => ' '.repeat(m.length));
  const start = src.indexOf('<view class="play ');
  assert.ok(start >= 0, '找不到页面根 .play');
  let depth = 0, i = start;
  const re = /<view\b[^>]*?(\/?)>|<\/view>/g;
  re.lastIndex = start;
  let m;
  while ((m = re.exec(src))) {
    if (m[0].startsWith('</')) depth--; else if (!m[1]) depth++;
    if (depth === 0) { i = m.index; break; }
  }
  return at > start && at < i;
}

test('提示弹窗挂在整屏玩法 #playKit 之后、页面根 .play 之外', () => {
  const wxml = read('pages/play/index.wxml');
  const kit = wxml.indexOf('<cy-playkit id="playKit"');
  const help = wxml.indexOf('<include src="play-help.wxml" />');
  assert.ok(kit > 0 && help > 0);
  assert.equal(wxml.split('<include src="play-help.wxml" />').length, 2, '只 include 一次');
  assert.ok(help > kit, 'Skyline 按文档顺序压:提示弹窗必须排在整屏玩法后面');
  assert.equal(insidePlayRoot(wxml, help), false, '在 .play 里就出不了 .play 的层');
});

test('Skyline:提示弹窗宿主开着时是铺满的 fixed 层,z 高过整屏玩法台面(--cy-z-sheet)、低于居中确认框;弹窗遮罩改 absolute;WebView 不挂', () => {
  // 真机 z50 Q108b:只给宿主 position:relative + z-index 不够 —— Skyline 的 z-index 只在兄弟间比,fixed 套 fixed 不上屏(同 .cf-host 章节门,071c15c4b)
  const help = read('pages/play/play-help.wxml');
  const tag = help.match(/<proto-pop [^>]*show="\{\{helpPanel\.show\}\}"[^>]*>/)[0];
  assert.match(tag, /class="pk-lookhost \{\{lookClass\}\} \{\{reducedMotion \? 'play--reduced-motion' : ''\}\} \{\{sky && helpPanel\.show \? 'play--sky hp-host' : ''\}\}"/, '只在 Skyline 且开着时挂宿主层;外观 token / 减弱动态类照旧');
  assert.match(tag, /hosted="\{\{sky\}\}"/);
  assert.doesNotMatch(tag, /style=/, '不再靠 position:relative + z-index');
  const tokens = read('style/tokens.wxss');
  const sheet = Number(/--cy-z-sheet:\s*(\d+)/.exec(tokens)[1]);
  const modal = Number(/--cy-z-modal:\s*(\d+)/.exec(tokens)[1]);
  const rule = (read('pages/play/play-help.wxss').match(/\.play--sky\.hp-host \{([^}]*)\}/) || [])[1];
  assert.ok(rule, '宿主层规则(带 Skyline 门)');
  assert.match(rule, /position: fixed; top: 0; right: 0; bottom: 0; left: 0;/);
  const z = Number(/z-index: (\d+)/.exec(rule)[1]);
  assert.ok(z > sheet && z < modal, 'z ' + z + ' 须在 ' + sheet + ' 与 ' + modal + ' 之间');
  assert.match(read('pages/playkit/components/play-stage/index.wxss'), /z-index: var\(--cy-z-sheet\);/);
  // 弹窗组件:hosted 时 Skyline 下遮罩绝对定位铺满宿主(fixed 套 fixed 不上屏);WebView 不挂 is-sky
  assert.match(read('components/proto-pop/index.wxml'), /\{\{_sky \? 'is-sky' : ''\}\} \{\{_in \? 'is-on' : ''\}\} \{\{hosted \? 'ppw--hosted' : ''\}\}/);
  assert.match(read('components/proto-pop/index.wxss'), /\.ppw\.is-sky\.ppw--hosted \{ position: absolute; \}/);
});

test('「要个提示」仍走同一条路:分发器 onHint → 页面 case hint → openHelpPanel', () => {
  assert.match(read('pages/playkit/components/playkit/index.js'), /onHint\(\) \{ this\._emit\('hint'\); \}/);
  assert.match(read('pages/play/index.js'), /case 'hint': this\.openHelpPanel\(\); return;/);
});

// 真机 z50 Q108d (a)(b)(c):提示弹窗在 Skyline 上开了却看不见 / 点「免费」后只剩毛玻璃底 —— proto-pop 每次同值 show=true 都重跑 _open,
// 先把 _in 置假藏卡,再等 SelectorQuery 回调亮卡;Skyline 上这一查被忽略,卡一直藏着。走真的组件代码钉两条:同值不重开;量不到也会亮。
function loadPop() {
  let def = null;
  const prev = { C: global.Component, B: global.Behavior };
  global.Component = (d) => { def = d; };
  global.Behavior = (d) => d;
  const f = path.join(ROOT, 'components/proto-pop/index.js');
  try { delete require.cache[require.resolve(f)]; require(f); } finally { global.Component = prev.C; global.Behavior = prev.B; }
  return def;
}
function popInst(def, answerQuery) {
  const c = Object.assign({ data: Object.assign({}, def.data, { show: false, look: '', reducedMotion: false, origin: { left: 0, top: 0, width: 10, height: 10 } }),
    setData(p, cb) { Object.assign(this.data, p); if (cb) cb(); },
    createSelectorQuery() { const q = { select() { return q; }, boundingClientRect(fn) { q.fn = fn; return q; }, exec() { if (answerQuery) q.fn({ width: 300, height: 200 }); } }; return q; },
    triggerEvent() {} }, def.methods);
  def.lifetimes.attached.call(c);
  return c;
}

test('proto-pop:同值 show=true 不重开(不再把卡藏掉);量卡的回调不来也会在兜底时间内亮', () => {
  const def = loadPop();
  const realSet = global.setTimeout, realClear = global.clearTimeout;
  const timers = [];
  global.setTimeout = (fn, ms) => { timers.push({ fn, ms }); return timers.length; };
  global.clearTimeout = () => {};
  try {
    // ① Skyline:查询被忽略(回调永不来)
    const c = popInst(def, false);
    c.data.show = true; def.observers.show.call(c, true);
    assert.equal(c.data._on, true); assert.equal(c.data._in, false, '刚开时先不亮(等量尺寸)');
    const fb = timers.find((t) => t.ms >= 300 && t.ms <= 1000);
    assert.ok(fb, '有兜底定时器'); fb.fn();
    assert.equal(c.data._in, true, '量不到也亮');
    // ② 宿主每改一次 helpPanel 都整对象回写 show=true:不重跑 _open,卡不被藏回去
    def.observers.show.call(c, true);
    assert.equal(c.data._in, true, '同值不重开');
    // ③ 真关、真开仍然生效
    c.data.show = false; def.observers.show.call(c, false);
    assert.equal(c.data._in, false);
    // ④ WebView:查询正常回调,立刻亮
    const w = popInst(def, true);
    w.data.show = true; def.observers.show.call(w, true);
    assert.equal(w.data._in, true);
  } finally { global.setTimeout = realSet; global.clearTimeout = realClear; }
});
