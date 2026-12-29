// z51 Skyline 同类扫(sky-c 半:类 4 / 5 / 6)。
// 类 5:遮罩填色(background + mask)在 Skyline 上四边抗锯齿像素不受遮罩 → 图标外一圈方框(真机 z49 Q107a、z50 Q108b)。
// 这里钉住:pages/play 与 pages/playkit 里每一枚 .cyb 返回钮、每一枚遮罩小图标,在 Skyline 上都走不出框的那条路。
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..', '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const noComments = (s) => s.replace(/<!--[\s\S]*?-->/g, (m) => m.replace(/[^\n]/g, ' '));

/** 每个开标签:{tag, attrs, line, depth, rootOpen}——rootOpen = 是否还在第一个元素(根 .play)里 */
function tags(wxml) {
  const s = noComments(wxml);
  const re = /<(\/?)([a-zA-Z][\w-]*)\b((?:[^>"]|"[^"]*")*?)(\/?)>/g;
  const VOID = new Set(['input', 'include', 'import']);   // <image> 两种写法都有(自闭合 / </image>),按有无闭合标签走
  const out = []; const st = []; let m; let rootClosed = false; let rootEl = null;
  while ((m = re.exec(s))) {
    const [, close, tag, attrs, self] = m;
    const line = s.slice(0, m.index).split('\n').length;
    if (!close) {
      const el = { tag, attrs, line, inRoot: !!rootEl && !rootClosed && st.includes(rootEl) };
      out.push(el);
      if (self || VOID.has(tag)) continue;
      if (!rootEl) rootEl = el;
      st.push(el);
    } else {
      if (!st.some((x) => x.tag === tag)) continue;   // 没有对应开标签的闭合(不该出现)不吃栈
      while (st.length && st[st.length - 1].tag !== tag) st.pop();
      const el = st.pop();
      if (el === rootEl) rootClosed = true;
    }
  }
  return out;
}
const cls = (el) => (el.attrs.match(/class="([^"]*)"/) || [])[1] || '';
const sty = (el) => (el.attrs.match(/style="([^"]*)"/) || [])[1] || '';
const isCyb = (el) => /(^|\s)cyb(\s|$)/.test(cls(el));

test('类5 · pages/play:根 .play 内的 .cyb 走 .play--sky .cyb::after;根外的(今天只有故事页 .rd-back)必须自己挂 is-sky + 行内 skyIco', () => {
  const all = tags(read('pages/play/index.wxml')).filter(isCyb);
  const inside = all.filter((el) => el.inRoot);
  const outside = all.filter((el) => !el.inRoot);
  assert.ok(inside.length >= 10, '根内返回钮(开场 / 章间路线 / 卡包 / 商家格 / 卡片详情 / 终章 / 加载页…)应 ≥10,实得 ' + inside.length + ':解析器丢了根就会误判');
  assert.ok(outside.length >= 1, '故事页 .rd-back 在根外');
  for (const el of outside) {
    assert.match(cls(el), /\{\{sky \? 'is-sky' : ''\}\}/, 'L' + el.line + ' 在根外,缺 is-sky');
    assert.match(sty(el), /\{\{sky \? skyIco : ''\}\}/, 'L' + el.line + ' 在根外,缺行内 skyIco');
  }
  const css = read('pages/play/index.wxss');
  assert.ok(css.includes('.play--sky .cyb::after{ background-image:var(--sky-back); }'));
  const rule = (css.match(/\.rd-back\.is-sky::after\{([^}]*)\}/) || [])[1] || '';
  for (const d of ['background-color:transparent', 'mask-image:none', 'background-image:var(--sky-back)']) assert.ok(rule.includes(d), '缺 ' + d);
  // sky 与 skyIco 同一次 setData 下发,行内变量不会缺
  assert.match(read('pages/play/utils/story-sky.js'), /setData\(\{ sky: true, skyIco: icoVars\(/);
});

const KIT_BACKS = [
  ['pages/playkit/components/play-stage', /st--sky/, /\.st--sky \.st__back::after \{([^}]*)\}/],
  ['pages/playkit/components/medal-screen', /is-sky/, /\.md__back\.is-sky::after \{([^}]*)\}/],
  ['pages/playkit/components/playkit-dailysign', /is-sky/, /\.ds__back\.is-sky::after \{([^}]*)\}/],
  ['pages/playkit/components/playkit-qa', /is-sky/, /\.cyb--at\.is-sky::after \{([^}]*)\}/],
];

test('类5 · 玩法组件(样式隔离,故事页那条够不到)里每一枚 .cyb 都有 Skyline 门控的居中 92% 填色', () => {
  const dir = path.join(ROOT, 'pages/playkit/components');
  const withCyb = fs.readdirSync(dir).filter((c) => {
    const f = path.join(dir, c, 'index.wxml');
    return fs.existsSync(f) && tags(fs.readFileSync(f, 'utf8')).some(isCyb);
  }).map((c) => 'pages/playkit/components/' + c).sort();
  assert.deepStrictEqual(withCyb, KIT_BACKS.map((k) => k[0]).sort(), '新的 .cyb 组件要补进这张表并加 Skyline 规则');
  for (const [d, gate, re] of KIT_BACKS) {
    const rule = (read(d + '/index.wxss').match(re) || [])[1] || '';
    assert.match(rule, /background-color: transparent/, d);
    assert.match(rule, /linear-gradient\(currentColor, currentColor\)/, d);
    assert.match(rule, /background-size: 92% 92%/, d);
    const back = tags(read(d + '/index.wxml')).find(isCyb);
    if (gate.source === 'is-sky') {
      assert.match(cls(back), /\{\{_sky \? 'is-sky' : ''\}\}/, d + ' 返回钮缺 is-sky');
      assert.match(read(d + '/index.js'), /if \(this\.renderer === 'skyline'\) this\.setData\(\{ _sky: true \}\)/, d + ' 没按渲染器置 _sky');
    }
  }
});

test('类5 · 遮罩小图标:剧情卡种类角标 .kk-badge__i、以物换物背包胶囊 .bt-ic 在 Skyline 只填居中 92%', () => {
  const play = read('pages/play/index.wxss');
  assert.match(play, /\.play--sky \.kk-badge__i\{ background:linear-gradient\([^}]*\) center\/92% 92% no-repeat; \}/);
  const bt = read('pages/playkit/components/playkit-barter/index.wxss');
  assert.match(bt, /\.k--sky \.bt__thing \.bt-ic::before \{ background: linear-gradient\(var\(--gk-on\), var\(--gk-on\)\) center\/92% 92% no-repeat; \}/);
  // 门控类真在 Skyline 上挂
  assert.match(read('pages/playkit/components/playkit-barter/index.wxml'), /\{\{_sky\?'k--sky':''\}\}/);
});

// 类 6:Skyline 上行向 flex 里没定宽的字按一整行(max-content)排、不折,冲出卡 / 弹窗右缘(真机 z37 夜巡 st7、z50 Q108d)。
// 修法同 playkit-classify .k--sky .cf__bin(真机已验):字那一格 flex:1 1 0 + width:0 占满剩余宽度再折;列向居中的改 align-items:stretch。
const WRAP = [
  ['路线卡(章间)地址', 'pages/playkit/components/route-fly/index.wxss', /\.lg__st\.is-sky \.lg__sa \{ flex:1 1 0; width:0; \}/,
    'pages/playkit/components/route-fly/index.wxml', /class="lg__st \{\{sky \? 'is-sky' : ''\}\}"[^>]*><view class="lg__pin"><\/view><text class="lg__sa">\{\{legAddr\}\}<\/text>/],
  ['我的状态:无条目时的规则句', 'pages/play/play-overlays.wxss', /\.play--sky \.ccp__chip--one\{flex:1 1 0;width:0\}/,
    'pages/play/play-overlays.wxml', /class="ccp__chip \{\{charOv\.view\.pop\.note \? 'ccp__chip--one' : ''\}\}"/],
  ['开场第一站地址', 'pages/play/index.wxss', /\.play--sky \.st-intro__fb\{ flex:1 1 0; width:0; \}/, null, null],
  ['商家问候', 'pages/play/index.wxss', /\.play--sky \.fx-npc__hello\{ flex-direction:column; align-items:stretch; \}/, null, null],
  ['券面商家地址', 'pages/play/index.wxss', /\.play--sky \.voucher__addr text\{ flex:1 1 0; width:0; \}/, null, null],
  ['角色卡技能句', 'pages/play/index.wxss', /\.rolecard\.is-sky \.rolecard__skill text \{ flex: 1 1 0; width: 0; \}/,
    'pages/play/index.wxml', /<view class="rolecard \{\{sky \? 'is-sky' : ''\}\}" wx:if="\{\{roleCard\.show\}\}">/],
  ['商家优惠规则', 'pages/play/index.wxss', /\.play--sky \.fx-perk__m\{ flex-direction:column; align-items:stretch; \} \.play--sky \.fx-perk__m-i text\{ flex:1 1 0; width:0; \}/, null, null],
  ['每日签到出发地址', 'pages/playkit/components/playkit-dailysign/index.wxss', /\.ds__od-c\.is-sky \{ flex: 1 1 0; width: 0; \}/,
    'pages/playkit/components/playkit-dailysign/index.wxml', /<view class="ds__od-c \{\{_sky \? 'is-sky' : ''\}\}"><text class="ds__k">出发<\/text>/],
  ['拍照判定 AI 评语', 'pages/playkit/components/playkit-photocheck/index.wxss', /\.k--sky \.pc__ai-s \{ flex: 1 1 0; width: 0; \}/, null, null],
];

for (const [name, css, cssRe, wxml, wxmlRe] of WRAP) {
  test('类6 · ' + name + ':Skyline 门控的定宽折行', () => {
    assert.match(read(css), cssRe);
    if (wxml) assert.match(read(wxml), wxmlRe);
  });
}

test('类6 · pages/play 里这些行都在根 .play 内(.play--sky 够得到)', () => {
  const els = tags(read('pages/play/index.wxml'));
  for (const c of ['st-intro__fb', 'fx-npc__hello', 'voucher__addr', 'fx-perk__m']) {
    const hit = els.filter((el) => new RegExp('(^|\\s)' + c + '(\\s|$)').test(cls(el)));
    assert.ok(hit.length, c + ' 不见了');
    for (const el of hit) assert.ok(el.inRoot, c + ' L' + el.line + ' 在根外,.play--sky 够不到');
  }
  const inc = els.find((el) => el.tag === 'include' && /src="play-overlays\.wxml"/.test(el.attrs));
  assert.ok(inc && inc.inRoot, '我的状态弹窗(play-overlays.wxml)include 在根 .play 里');
});

test('类6 · 我的状态:note 只在没有条目(显示规则句)时为真,WXML 不读 .length(#148)', () => {
  const src = read('subpackagePass/play/utils/play-hud-overlays-acts.js');
  assert.match(src, /log: log\.length \? log : \[CHAR_NOTE\], note: !log\.length \}/);
  assert.doesNotMatch(read('pages/play/play-overlays.wxml'), /\{\{[^}]*\.length/);
});

// 类 4:Skyline 上 z-index 只比兄弟、var() 层级不认 —— 陪伴角色浮卡画在故事全屏 .chfull(z 106)底下,点空白收起 / 戳角色 / 「回到故事」都点不到。
// 修法同真机 z50 Q108b 提示弹窗:宿主在 Skyline 且开着时挂 .play--sky.hp-host(fixed 铺满、850),组件里 .cpn 改 absolute(fixed 套 fixed 不上屏)。
test('类4 · 陪伴角色浮卡在 Skyline 上压过故事全屏', () => {
  const w = read('pages/play/index.wxml');
  assert.match(w, /<cy-play-companion class="pk-lookhost \{\{lookClass\}\} \{\{sky && companionOpen \? 'play--sky hp-host' : ''\}\}" show="\{\{companionOpen\}\}"/);
  const host = tags(w).find((el) => el.tag === 'cy-play-companion');
  assert.ok(host && !host.inRoot, '宿主在根 .play 外(与提示弹窗宿主同层)');
  assert.match(read('pages/play/play-help.wxss'), /\.play--sky\.hp-host \{ position: fixed; top: 0; right: 0; bottom: 0; left: 0; z-index: 850; display: block; \}/);
  const C = 'pages/playkit/components/play-companion/';
  assert.match(read(C + 'index.wxml'), /class="cpn \{\{_sky \? 'is-sky' : ''\}\}"/);
  assert.match(read(C + 'index.wxss'), /\.cpn\.is-sky \{ position: absolute; z-index: 1; \}/);
  assert.match(read(C + 'index.js'), /attached\(\) \{ if \(this\.renderer === 'skyline'\) this\.setData\(\{ _sky: true \}\); \}/);
  // 层级:高于 .chfull(106),低于确认框(900)
  assert.match(read('pages/play/index.wxss'), /\.chfull\{[^}]*z-index:106/);
});
