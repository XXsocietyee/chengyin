// P-09 / P-10:猜数字要显示题干,交过之后要有一行结果与作者揭示;交之前客户端拿不到真值。
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pickPlayKit } = require('../../pages/play/utils/playkit-view.js');

function loadEstimate() {
  let def = null;
  const prev = global.Component, prevB = global.Behavior, prevWx = global.wx;
  global.Component = (d) => { def = d; };
  global.Behavior = (d) => d;
  if (!global.wx) global.wx = { getSystemInfoSync: () => ({}), getAppBaseInfo: () => ({}) };
  try {
    delete require.cache[require.resolve('../../pages/playkit/components/playkit-estimate/index.js')];
    require('../../pages/playkit/components/playkit-estimate/index.js');
  } finally { global.Component = prev; global.Behavior = prevB; global.wx = prevWx; }
  return def;
}

test('题干从服务端 question 透传成 title;交之前没有真值与揭示', () => {
  const kit = pickPlayKit({ sessionId: 's1', version: 1, playKit: { estimate: {
    question: '海关大楼钟面的直径大约有几米？', unit: '米', min: 1, max: 20, submitted: false, tier: '' } } }, new Date());
  assert.equal(kit.type, 'estimate');
  assert.equal(kit.title, '海关大楼钟面的直径大约有几米？');
  assert.equal(kit.submitted, false);
  assert.equal(kit.reveal, '');
  assert.equal(kit.answer, 0);
});

test('交过之后:估数、真值、揭示透传', () => {
  const kit = pickPlayKit({ sessionId: 's1', version: 2, playKit: { estimate: {
    question: 'Q', unit: '米', min: 1, max: 20, submitted: true, tier: 'MISS', guess: 6, answer: 5.4, reveal: '约 5.4 米。' } } }, new Date());
  assert.equal(kit.submitted, true);
  assert.equal(kit.tier, 'MISS');
  assert.equal(kit.guess, 6);
  assert.equal(kit.answer, 5.4);
  assert.equal(kit.reveal, '约 5.4 米。');
});

test('结果一行:中 / 差一点 / 差得远,带差多少', () => {
  const line = loadEstimate().methods._resultLine;
  assert.equal(line({ submitted: false, tier: '' }), null);
  assert.deepEqual(line({ submitted: true, tier: 'MISS', guess: 6, answer: 5.4, unit: '米', reveal: ' 约 5.4 米。 ' }),
    { head: '差得有点远', detail: '你猜 6 米 · 实际 5.4 米 · 差 0.6 米', reveal: '约 5.4 米。', miss: true });
  assert.equal(line({ submitted: true, tier: 'CLOSE', guess: 6, answer: 5.4, unit: '米' }).head, '差一点');
  const hit = line({ submitted: true, tier: 'HIT', guess: 5, answer: 5, unit: '米' });
  assert.equal(hit.head, '猜中了');
  assert.equal(hit.detail, '正好 5 米');
  assert.equal(hit.miss, false);
});

test('playkit 容器把结果字段接到猜数字组件', () => {
  const wxml = fs.readFileSync(path.join(__dirname, '../../pages/playkit/components/playkit/index.wxml'), 'utf8');
  assert.match(wxml, /submitted="\{\{kit\.submitted\}\}" tier="\{\{kit\.tier\}\}" guess="\{\{kit\.guess\}\}" answer="\{\{kit\.answer\}\}" reveal="\{\{kit\.reveal\}\}"/);
  const own = fs.readFileSync(path.join(__dirname, '../../pages/playkit/components/playkit-estimate/index.wxml'), 'utf8');
  // 2026-12-07 kitsB:原型 KIT.estimate 结果是 .gres 一句(档位 + 答案是 X),作者揭示跟在下面
  assert.match(own, /\{\{gres\.t\}\}/);
  assert.match(own, /\{\{result\.reveal\}\}/);
  assert.match(own, /\{\{title\}\}/);
});

// P-09 第三轮(业主):题干在深色上要看得清;结果行不能压在屏幕下沿被截掉。
test('P-09 第三轮:内嵌玩法块的上内边距至少到故事流顶部渐隐结束处', () => {
  const fs = require('node:fs')
  const path = require('node:path')
  const wxml = fs.readFileSync(path.join(__dirname, '../../pages/play/index.wxml'), 'utf8')
  const wxss = fs.readFileSync(path.join(__dirname, '../../pages/play/index.wxss'), 'utf8')
  assert.match(wxss, /\.chfull__cap\{ position:absolute; left:0; right:0; top:0; height:var\(--chfull-fade-end\); background:linear-gradient\(#000 70%, transparent\); pointer-events:none; \}/, '固定遮罩的末 30% 渐隐，顶部工具区保持不透明');
  assert.match(wxml, /<\/scroll-view>\n    <view class="chfull__cap" aria-hidden="true"><\/view>/)
  assert.ok(wxml.includes('--chfull-fade-end:max(340rpx, calc({{chrome.contentTop}}px + var(--cy-btn-h) + var(--cy-space-4)))'), '裁切线随原生顶栏安全位置下移');
  // V3-10/53(2026-11-06 业主「只是把之前的全屏缩小了」):块不再垫一屏高的上内边距,
  // 让位改由块内锚点承担 —— 对准锚点时题干仍落在渐隐结束处之下
  // AUDIT-1122 L01-127:锚点收进模板 chfullKitAnchor,两种章节块各用一次
  const anchors = wxml.match(/class="chfull__kit-anchor" id="[^"]*" style="[^"]*"/g)
  assert.equal(anchors.length, 1)
  assert.equal((wxml.match(/<template is="chfullKitAnchor" data="\{\{item, chrome, ka: sky \? \(lookOn \? chrome\.kitAimLk : chrome\.kitAim\) : 0\}\}" \/>/g) || []).length, 2)
  anchors.forEach((k) => assert.match(k, /top:calc\(0px - max\(var\(--chfull-fade-end\), calc\(/))
})

test('P-09 第三轮:交过之后滚筒收矮,只留中间那个数', () => {
  const fs = require('node:fs')
  const path = require('node:path')
  const dir = path.join(__dirname, '../../pages/playkit/components/playkit-estimate')
  // 2026-12-07 kitsB:原型 KIT.estimate 没有滚筒(大数字 + 滑条,一共 54px + 44px 高),交过之后不再需要收矮
  assert.match(fs.readFileSync(path.join(dir, 'index.wxml'), 'utf8'), /<view class="\{\{reducedMotion \? 'pk--reduced' : ''\}\}(?: \{\{idleRest \? 'is-rest' : ''\}\})? gk \{\{gkInl \? 'gk--inl' : art \? 'opening' : ''\}\} es /)   // 2026-12-08 proto/kitsA:根上多了内嵌卡面的 gk--inl 绑定(逐外观卡面),2026-12-28 多了 idleRest 暂停态,其余不变
  const css = fs.readFileSync(path.join(dir, 'index.wxss'), 'utf8')
  assert.match(css, /\.est__r \{ position: relative; height: 88rpx; \}/)
  // AUDIT-1122 L01-131:变量从内联 style 收进 .chfull__kit 规则(同一元素、同一取值)
  const page = fs.readFileSync(path.join(__dirname, '../../pages/play/index.wxml'), 'utf8')
  const pageCss = fs.readFileSync(path.join(__dirname, '../../pages/play/index.wxss'), 'utf8')
  // AUDIT-1122 L01-131:内嵌玩法块的静态变量收成类(取值不变)
  assert.match(page, /item\.kind === 'kit'\}\}" class="chfull__kit kit-tapsurface" catchtap="onKitAreaTap" hover-class="none"/)   // proto/flow-1210:同一个标签末尾多一个 style(继续后撑住高度),其余不变
  assert.match(pageCss, /\.chfull__kit\{ --pk-es-reel-h:860rpx; --pk-es-q-display:none; \}/)
})

// 2026-11-24 业主:猜数字猜错可接着猜(与排序 / 连线 / 分类同口径)。
function fakeEstimate(def, stageLog) {
  const ctx = {
    data: Object.assign({}, def.data, { reducedMotion: false, guess: 0 }),
    setData(patch) { Object.assign(this.data, patch); },
    selectComponent: () => ({ nudge: () => stageLog.push('nudge'), win: (t) => stageLog.push('win:' + t), begin() {} }),
    triggerEvent: (name, detail) => stageLog.push('event:' + name + ':' + JSON.stringify(detail)),
  };
  Object.assign(ctx, def.methods);
  return ctx;
}
const RECEIPT = 'submitted, tier, guess, answer, reveal, unit, attempts';

// 2026-12-07 kitsB:retry 不进渲染,留在实例上(死数据字段门禁);原型 api.bad = 红叉 + 一句(2.2s 淡出),不闪台面;api.ok = 绿勾 + 一句 + 继续,不弹判定屏
test('猜错还能接着猜:红叉回执,滑条与「就猜这个」不锁', () => {
  const def = loadEstimate();
  const log = [];
  const c = fakeEstimate(def, log);
  def.observers['show, min, max'].call(c, true, 0, 1000);
  c.onSlide({ detail: { value: 500 } });   // 真机 1219 R2:开局停在下限,拖过才让交
  c.onSubmit();
  def.observers[RECEIPT].call(c, false, 'CLOSE', 600, 0, '', '颗', 1);
  assert.deepEqual(c._retry, { head: '差一点', miss: true });
  assert.equal(c.data.result, null);
  assert.equal(c.data.locked, false, '还能接着猜');
  assert.equal(c.data.used, 1);
  assert.equal(c.data.gres.ok, false);
  assert.equal(c.data.gres.t, '差一点');
  // 再交一次:按钮仍发出 submit
  log.length = 0;
  c._gkWave = null;   // 2026-12-08 proto/kitsA:同一下判定按时间去重(gk-result:同一实例 400ms 内同色的波只画一次);真机上两次判错隔着一次网络往返,这里把钟拨回零
  c.onSubmit();
  assert.ok(log.some((x) => x.startsWith('event:submit:')), '锁住了就交不出第二次');
  def.observers[RECEIPT].call(c, false, 'MISS', 900, 0, '', '颗', 2);
  assert.equal(c._retry.head, '差得有点远');
  assert.equal(c.data.gres.t, '差得有点远');
  // 2026-12-08 proto/kitsA:原型 api.bad 同时起一圈红色抖点波(dither.js ditherWave bad),波由台面 nudge() 画 —— 每次判错报一声
  assert.ok(log.includes('nudge'));
  require('../../pages/playkit/utils/gk-result.js').clearTimers(c);
});

test('猜中:绿勾 + 档位一句 + 「继续」,不闪红', () => {
  const def = loadEstimate();
  const log = [];
  const c = fakeEstimate(def, log);
  def.observers['show, min, max'].call(c, true, 0, 1000);
  c._index = 480;
  c.onSubmit();
  def.observers[RECEIPT].call(c, true, 'HIT', 480, 480, '一共 480 颗', '颗', 3);
  assert.equal(c.data.locked, true);
  assert.equal(c._retry, null);
  assert.equal(c.data.used, 2, '猜中的那一次不算失手');
  assert.deepEqual(c.data.gres, { ok: true, t: '几乎猜中！答案是 480 颗', quiet: false, fade: false });
  assert.ok(!log.includes('nudge'));
});

test('重进页面带着旧回执:不闪、不弹判定屏', () => {
  const def = loadEstimate();
  const log = [];
  const c = fakeEstimate(def, log);
  def.observers[RECEIPT].call(c, false, 'MISS', 900, 0, '', '', 2);
  assert.equal(c._retry.head, '差得有点远');
  assert.deepEqual(log, []);
});

test('次数用完:收摊结果行 + 锁住;只有 maxTries>0 才给台面次数', () => {
  const def = loadEstimate();
  const c = fakeEstimate(def, []);
  def.observers[RECEIPT].call(c, true, 'MISS', 900, 480, '', '颗', 2);
  assert.equal(c.data.locked, true);
  assert.equal(c.data.result.miss, true);
  assert.equal(c._retry, null);
  const wxml = fs.readFileSync(path.join(__dirname, '../../pages/playkit/components/playkit-estimate/index.wxml'), 'utf8');
  assert.match(wxml, /tries="\{\{maxTries\}\}" used="\{\{used\}\}"/);
  assert.equal(c.data.gres.t, '差得有点多。答案是 480 颗');
  const host = fs.readFileSync(path.join(__dirname, '../../pages/playkit/components/playkit/index.wxml'), 'utf8');
  assert.match(host, /attempts="\{\{kit\.attempts\}\}" limit-seconds="\{\{kit\.limitSeconds\}\}" max-tries="\{\{kit\.maxTries\}\}"/);
});

test('视图:maxTries / attempts / 上一次估数透传;没收摊不给真值', () => {
  const kit = pickPlayKit({ sessionId: 's1', version: 3, playKit: { estimate: {
    question: 'Q', unit: '颗', min: 0, max: 1000, maxTries: 3, attempts: 1, submitted: false, tier: 'CLOSE', guess: 600 } } }, new Date());
  assert.equal(kit.maxTries, 3);
  assert.equal(kit.attempts, 1);
  assert.equal(kit.guess, 600);
  assert.equal(kit.answer, 0);
  assert.equal(kit.reveal, '');
  const unlimited = pickPlayKit({ sessionId: 's1', version: 4, playKit: { estimate: {
    question: 'Q', min: 0, max: 10, maxTries: 0, attempts: 0, submitted: false, tier: '' } } }, new Date());
  assert.equal(unlimited.maxTries, 0);
  assert.equal(unlimited.attempts, 0);
});

// 真机 z31(爷爷的画 Q63):故事流惯性还没停时第一下「就猜这个」被拿去停滚动、tap 不派发。外层 capture 自己认「按下抬起没挪」= 点了钮;随后真 tap 再来也只交一次
test('「就猜这个」:按下抬起没挪动就交(惯性中被吞的那一下),随后的 tap 不重交;挪了 / 按在别处 / 没拖过滑条都不交', () => {
  const def = loadEstimate();
  const wxml = fs.readFileSync(path.join(__dirname, '../../pages/playkit/components/playkit-estimate/index.wxml'), 'utf8');
  // 真机 z37 Q77g:capture 挂在钮自己身上(不再靠外层 + e.target.dataset;Skyline 上 target 可能是钮里的文字)
  assert.match(wxml, /<view class="acts">\s*<view class="sbtn2 pri[^"]*" capture-bind:touchstart="onGoDown" capture-bind:touchend="onGoUp" bindtap="onSubmit"/);
  const mk = (moved) => {
    const c = Object.assign({ data: Object.assign(JSON.parse(JSON.stringify(def.data)), { moved, locked: false, submitting: false }), events: [] }, def.methods);
    c.setData = function (p) { Object.assign(this.data, p); };
    c.triggerEvent = function (n, d) { this.events.push([n, d]); };
    c._ticks = [1100, 1150, 1200]; c._index = 1;
    return c;
  };
  const down = (c, x, y) => c.onGoDown({ target: { dataset: {} }, touches: [{ clientX: x, clientY: y }] });   // Skyline:target 是文字节点,没有 dataset
  const up = (c, x, y) => c.onGoUp({ changedTouches: [{ clientX: x, clientY: y }] });
  const prevT = global.setTimeout; global.setTimeout = () => 0;
  try {
    const c = mk(true); down(c, 100, 500); up(c, 104, 503); c.onSubmit();
    assert.deepEqual(c.events.filter(e => e[0] === 'submit').map(e => e[1].guess), [1150], '交一次,猜的是当前格');
    const drag = mk(true); down(drag, 100, 500); up(drag, 100, 540); assert.equal(drag.events.length, 0, '竖着挪了 = 在滚,不交');
    // Q77g 原样:拖滑条 → 松手 → 马上点「就猜这个」,第一下就交(拖动的返回缓冲只管返回,不碰点按)
    const slid = mk(false); slid._rect = { left: 0, width: 300 }; slid._thumbW = 27; slid._lastIndex = 2; slid._index = 0;
    slid.onTrackStart({ touches: [{ clientX: 280 }] }); slid.onTrackMove({ touches: [{ clientX: 290 }] }); slid.onTrackEnd({ changedTouches: [{ clientX: 290 }] });
    assert.equal(slid.data.moved, true);
    down(slid, 150, 600); up(slid, 151, 601);
    assert.deepEqual(slid.events.filter(e => e[0] === 'submit').map(e => e[1].guess), [1200], '拖完第一下就交');
    const idle = mk(false); down(idle, 100, 500); up(idle, 100, 500); assert.equal(idle.events.length, 0, '没拖过滑条不交');
  } finally { global.setTimeout = prevT; }
});

// review-1221 K-P2-10:数字两边 −1 / +1 一格;到头不动;交过(locked)不接,钮也收起
test('−1 / +1 微调:走真的 onNudge → onSlide → _paint;到头不越界;交过不接', () => {
  const def = loadEstimate();
  const c = Object.assign({ data: Object.assign({}, def.data, { locked: false, moved: false }), setData(p) { Object.assign(this.data, p); } }, def.methods);
  c._ticks = [1140, 1141, 1142, 1143]; c._index = 1;
  const tap = (d) => c.onNudge({ currentTarget: { dataset: { d: String(d) } } });
  tap(1); assert.equal(c.data.curText, '1142'); assert.equal(c.data.moved, true);
  tap(1); tap(1); assert.equal(c.data.curText, '1143', '到上限停住');
  tap(-1); assert.equal(c.data.curText, '1142');
  c.data.locked = true; tap(-1); assert.equal(c._index, 2, '交过不接');
  const wxml = fs.readFileSync(path.join(__dirname, '../../pages/playkit/components/playkit-estimate/index.wxml'), 'utf8');
  assert.equal((wxml.match(/class="est__nb[^"]*" wx:if="\{\{!locked\}\}" bindtap="onNudge"/g) || []).length, 2);
  assert.doesNotMatch(wxml, />[−+]</, '减 / 加是两笔样式画的,不拿字符当图标(全局图标门禁)');
});
