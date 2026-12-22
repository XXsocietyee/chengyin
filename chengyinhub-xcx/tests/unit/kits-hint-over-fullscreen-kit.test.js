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

test('Skyline:提示弹窗宿主 z-index 高过整屏玩法台面(--cy-z-sheet);WebView 不加(画面不变);宿主自带外观 token 与减弱动态类', () => {
  const help = read('pages/play/play-help.wxml');
  const tag = help.match(/<proto-pop [^>]*show="\{\{helpPanel\.show\}\}"[^>]*>/)[0];
  const z = Number((tag.match(/z-index:(\d+)/) || [])[1]);
  const sheet = Number(/--cy-z-sheet:\s*(\d+)/.exec(read('style/tokens.wxss'))[1]);
  const modal = Number(/--cy-z-modal:\s*(\d+)/.exec(read('style/tokens.wxss'))[1]);
  assert.match(read('pages/playkit/components/play-stage/index.wxss'), /z-index: var\(--cy-z-sheet\);/, '整屏台面的层级');
  assert.ok(z > sheet, '提示弹窗 z ' + z + ' 必须高过整屏玩法 ' + sheet);
  assert.ok(z < modal, '仍在居中确认框(' + modal + ')之下');
  assert.match(tag, /style="\{\{sky \? 'position:relative;z-index:\d+' : ''\}\}"/, '只在 Skyline(页面 data.sky)抬层;WebView 不改');
  // 挪出 .play 以后,--lk-* 外观 token 与 .play--reduced-motion 祖先类要挂在宿主上(同 #playKit 的 pk-lookhost)
  assert.match(tag, /class="pk-lookhost \{\{lookClass\}\} \{\{reducedMotion \? 'play--reduced-motion' : ''\}\}"/);
});

test('「要个提示」仍走同一条路:分发器 onHint → 页面 case hint → openHelpPanel', () => {
  assert.match(read('pages/playkit/components/playkit/index.js'), /onHint\(\) \{ this\._emit\('hint'\); \}/);
  assert.match(read('pages/play/index.js'), /case 'hint': this\.openHelpPanel\(\); return;/);
});
