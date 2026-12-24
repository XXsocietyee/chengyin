// sky-d 1220:components/proto-pop(弹窗 / 底部卡)与 style/*.wxss 的 Skyline 行。
// 文档:skyline/wxss.html(属性表无 currentColor / 多背景 / overflow 滚动 / em)。
// 开发者工具实测(docs/delivery/skyline-evidence/sky-proto-1220-probe-*.png):currentColor 字面量同画;边框不写颜色 Skyline 画黑;
//   --x: inherit 不解析;@media prefers-reduced-motion 恒生效;三函数 backdrop、calc(var × n) 字距、max-height scroll-view 同画。
// 锁:WebView 画面不变(颜色变量逐条跟 color、em 换成同值 rpx),Skyline 分支只在 is-sky 下。
const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const ROOT = path.resolve(__dirname, '../..')
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8')
const strip = (css) => css.replace(/\/\*[\s\S]*?\*\//g, '')
function rules(css) {
  const out = []; const re = /([^{}]+)\{([^{}]*)\}/g; let m
  while ((m = re.exec(strip(css)))) out.push({ sel: m[1].trim(), body: m[2] })
  return out
}
const decl = (body, prop) => { const m = body.match(new RegExp('(?:^|;)\\s*' + prop.replace(/-/g, '\\-') + '\\s*:\\s*([^;]+)')); return m ? m[1].trim() : null }

test('currentColor 保留原写法(探针第 12–14 格 Skyline 同画);不改成省略边框色(Skyline 画黑)', () => {
  assert.match(read('components/proto-pop/index.wxss'), /\.pp__go::after, \.pp__x::before \{[^}]*background: currentColor;/)
  assert.match(read('components/proto-pop/sheet/index.wxss'), /\.sh__g \{[^}]*background: currentColor;/)
  const mm = read('style/morph-mark.wxss')
  assert.equal((mm.match(/solid currentColor/g) || []).length, 4)   // sky-b 1222:.cy-mm__spin 主规则改四边同色(圆角四边颜色 / 线型须一致),右上两边粗;WebView 由 @supports 还原
  assert.match(mm, /\.cy-mm__spin \{[^}]*border: 4rpx solid currentColor; border-width: 4rpx 4rpx 1rpx 1rpx;/)
  const allow = JSON.parse(read('scripts/skyline-allow.json')).groups.filter((g) => g.what === 'currentColor')
  assert.ok(allow.some((g) => /sky-proto-1220-probe-skyline\.png/.test(g.evidence) && g.at.includes('style/morph-mark.wxss:border: 4rpx solid currentColor;')))
})

test('em 字距换成同值 rpx / calc(字号 × 系数),字号逐条核对', () => {
  const pop = strip(read('components/proto-pop/index.wxss')), sh = strip(read('components/proto-pop/sheet/index.wxss'))
  assert.doesNotMatch(pop + sh, /[0-9.]em\b/)
  // 23rpx × .2 = 4.6;42 × .01 = .42;40 × .01 = .4;23 × .3 = 6.9;23 × .12 = 2.76
  assert.match(pop, /\.pp__k \{[^}]*font-size: 23rpx/)
  assert.match(pop, /\.pp__t \{[^}]*font-size: 42rpx/)
  assert.match(pop, /\.pp--stardust \.pp__k \{[^}]*letter-spacing: 4\.6rpx/)
  assert.match(pop, /\.pp--stardust \.pp__t \{[^}]*letter-spacing: \.42rpx/)
  assert.match(sh, /\.sh__k \{[^}]*font-size: 23rpx/)
  assert.match(sh, /\.sh__h2 \{[^}]*font-size: 40rpx/)
  // 按钮字号两档(27 / 列表 29):系数乘在同一个变量上,列表档不跑偏
  assert.match(pop, /\.pp__go \{[^}]*--pp-fs: 27rpx; font-size: var\(--pp-fs\);[^}]*letter-spacing: calc\(var\(--pp-fs\) \* \.06\)/)
  assert.match(pop, /\.pp--list \.pp__go \{[^}]*--pp-fs: 29rpx;/)
  assert.match(pop, /\.pp--list \.pp__go \{[^}]*--pp-fs: 29rpx; font-size: 29rpx;/)
})

test('Skyline 分支:is-sky 类与 sky-a 同一写法;长列表 scroll-view;多背景只留一层;彩虹边关掉', () => {
  const w = read('components/proto-pop/index.wxml'), css = read('components/proto-pop/index.wxss')
  assert.match(w, /pal--\{\{_pal\}\} \{\{_sky \? 'is-sky' : ''\}\} \{\{_in \? 'is-on' : ''\}\}/)
  assert.match(w, /<view wx:if="\{\{_has\}\}" class="pp__acts">\s*<scroll-view wx:if="\{\{_sky && list\}\}" class="pp__sv" scroll-y type="list"[^>]*><view class="pp__svin"><include src="acts\.wxml" \/><\/view><\/scroll-view>\s*<block wx:else><include src="acts\.wxml" \/><\/block>/)
  assert.equal((read('components/proto-pop/acts.wxml').match(/wx:for="\{\{_acts\}\}"/g) || []).length, 1, '动作行只有 acts.wxml 一份,两分支共用')
  assert.doesNotMatch(w, /wx:for="\{\{_acts\}\}"/)
  assert.match(css, /\.is-sky \.pp__sv \{ max-height: 62vh; \}/)
  assert.match(css, /\.is-sky \.pp--paper::before \{ background-image: var\(--lkp-paper, none\); background-size: 692rpx 692rpx; \}/)
  assert.match(css, /\.is-sky \.pp--cyber \{ background: linear-gradient\(180deg, #1C1D22, #131418\); \}/)
  assert.match(css, /\.is-sky \.pp--stardust::after \{ display: none; \}\n$/)
  const sw = read('components/proto-pop/sheet/index.wxml'), scss = read('components/proto-pop/sheet/index.wxss')
  assert.match(sw, /pal--\{\{_pal\}\} \{\{_sky \? 'is-sky' : ''\}\} \{\{_on \? 'is-on' : ''\}\}/)
  assert.match(scss, /\.is-sky \.sh--paper::before \{/)
  assert.match(scss, /\.is-sky \.sh--cyber \{/)
  assert.match(scss, /\.is-sky \.sh--stardust::after \{ display: none; \}\n$/)
})

test('play 场景半屏:宿主挂 is-sky;min() 高度在 Skyline 换 80vh 单值;正文 Skyline 进 scroll-view、WebView 原样', () => {
  const w = require('../lib/play-wxml').playWxml(), css = read('style/proto-sheet.wxss')
  assert.match(w, /<view class="play-scene-host \{\{sky \? 'is-sky' : ''\}\}"/)
  assert.match(w, /<scroll-view wx:if="\{\{sky\}\}" class="psheet__sv" scroll-y type="list"[^>]*><include src="play-scenes\.wxml" \/><\/scroll-view>\s*<block wx:else><include src="play-scenes\.wxml" \/><\/block>/)
  const tpl = read('pages/play/play-scenes.wxml')
  assert.equal((tpl.match(/<cy-scene-/g) || []).length, 12)
  assert.match(css, /\.is-sky \.psheet\{ display:flex; flex-direction:column; max-height:var\(--cy-comp-sheet-full\); \}/)
  assert.match(css, /\.is-sky \.psheet--full\{ height:var\(--cy-comp-sheet-full\); \}/)
  assert.doesNotMatch(css.match(/\.is-sky[^\n]*/g).join('\n'), /min\(|max\(/)
})

test('扫码图标:遮罩画在 ::before 上(Skyline 下 view 带 animation-* 遮罩失效);生成器同口径', () => {
  const icons = read('style/proto-icons.wxss')
  const line = icons.split('\n').find((l) => l.startsWith('.pic--scan::before{'))
  assert.match(line, /^\.pic--scan::before\{ content:""; display:block; width:100%; height:100%; background:linear-gradient\(currentColor,currentColor\) center\/92% 92% no-repeat; -webkit-mask:url\(/)   // sky-b 1222:Skyline 只填居中 92%(方框根因 sky-c 9bcc1cd5),WebView 由文件末 @supports 还原
  assert.match(icons, /@supports \(display:block\)\{ \.pic--scan::before\{ background:currentColor; \} \}/)
  assert.ok(!icons.split('\n').some((l) => l.startsWith('.pic--scan{')), '宿主节点本身不再挂遮罩')
  assert.match(read('scripts/gen-proto-icons.py'), /\.pic--%s::before\{ content:""; display:block; width:100%%; height:100%%; background:linear-gradient\(currentColor,currentColor\) center\/92%% 92%% no-repeat;/)
  assert.match(require('../lib/play-wxml').playWxml(), /class="dic pic pic--scan"/)
})

test('删掉的死规则真的没人用(图标五枚、头像行、两档按钮、商家卡两条)', () => {
  const gen = read('scripts/gen-proto-icons.py')
  for (const k of ['filter2', 'flagtask', 'medal', 'qr', 'expand']) {
    assert.doesNotMatch(read('style/proto-icons.wxss'), new RegExp('\\.pic--' + k + '\\{'))
    assert.doesNotMatch(gen, new RegExp("\\('" + k + "',"))
  }
  for (const c of ['avsrow', 'btn2--s', 'btn2--narrow', 'poi__tpl', 'poi__dot']) {
    assert.doesNotMatch(read('style/proto-sheet.wxss') + read('style/proto-shopstrip.wxss'), new RegExp('\\.' + c + '\\{'))
  }
})

// sky-d 1220 第二轮:渐变色标 rpx(sky-c 扫描规则)在 proto-pop / proto-bag 清零;WebView 原句一字不改
test('proto-bag 网纹 / 磁条:先写 % 平铺格、再写原 repeating 句(Skyline 丢整条 repeating 留前一条,WebView 后一条整条覆盖)', () => {
  const css = read('pages/playkit/components/proto-bag/index.wxss')
  assert.ok(css.includes('background: linear-gradient(0deg, rgba(0,0,0,.05) 33.333%, transparent 33.333%) 0 0 / 100% 6rpx; background: repeating-linear-gradient(0deg, rgba(0,0,0,.05) 0 2rpx, transparent 2rpx 6rpx);'))
  assert.ok(css.includes('background: linear-gradient(90deg, rgba(255,255,255,.04) 50%, transparent 50%) 0 0 / 6rpx 100%; background: repeating-linear-gradient(90deg, rgba(255,255,255,.04) 0 3rpx, transparent 3rpx 6rpx);'))
})

test('proto-bag 齿孔 / 打孔 / 星图外圈原句只在 @supports 里(Skyline 丢 @supports;渐变遮罩在 Skyline 本就不裁)', () => {
  const bag = read('pages/playkit/components/proto-bag/index.wxss')
  assert.ok(bag.includes('@supports (display: block) { .pst { -webkit-mask: radial-gradient(circle 4.9rpx at 50% 50%, transparent 97%, #000) -7.7rpx -7.7rpx / 15.4rpx 15.4rpx, linear-gradient(#000, #000) center / calc(100% - 15.4rpx) calc(100% - 15.4rpx) no-repeat; } }'))
  assert.ok(bag.includes('@supports (display: block) { .tkt__c { -webkit-mask: radial-gradient(circle 7rpx at 91% 64%, transparent 95%, #000 100%); } }'))
  assert.match(bag, /^@supports \(display: block\) \{ \.tok__disc::after \{ content: ""; [^\n]*-webkit-mask: radial-gradient\(circle, transparent calc\(50% - 1\.6rpx\), #000 calc\(50% - 1\.5rpx\)\); \} \}/m)
  assert.doesNotMatch(strip(bag).replace(/@supports \(display: block\) \{[^\n]*/g, ''), /mask:/)
})
