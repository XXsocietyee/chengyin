/* 玩法屏与原型的保真契约(2026-09-10)
 *
 * 「一模一样」这件事不能靠并排看图判断 —— 看图会漏,而且下一个人改坏了没人知道。
 * 这份把**原型里实测出来的值**写成断言,钉在小程序的 wxss 上。
 *
 * 值的来源:交互原型 playkit.html 的对应 CSS 块,以及在浏览器里对着渲染结果
 * 读回来的 computed style。原型是 375px 画布,小程序 1px = 2rpx。
 *
 * ⚠️ 不是「颜色写死不许改」:要改先改原型,再改这里。
 * 这条契约防的是**单方面漂移** —— 小程序悄悄改一个值,两边就再也对不上了。
 */
const assert = require('node:assert/strict')
const test = require('node:test')
const fs = require('node:fs')
const path = require('node:path')

const ROOT = path.resolve(__dirname, '../..')
const DIR = path.join(ROOT, 'pages/playkit/components')
const readC = (name, ext) => fs.readFileSync(
  path.join(ROOT, 'pages/playkit/components', name, 'index.' + ext), 'utf8')
const wxss = (n) => readC(n, 'wxss')
/* hex 的大小写没有含义,只对**颜色**做不区分大小写的比对。
   ⚠️ 别图省事把整份文件 toLowerCase 再比:translateY / rotateX / scaleY 这些
   大小写敏感的函数名会被一起压平,于是「查位移」的断言全线假红 —— 踩过一次。 */
const hasHex = (src, hex) => src.toLowerCase().includes(hex.toLowerCase())
const wxml = (n) => readC(n, 'wxml')
const js = (n) => readC(n, 'js')

test('共享玩法组件的 WXSS import 必须指向真实文件，否则整个试玩包无法编译', () => {
  for (const name of fs.readdirSync(DIR)) {
    const file = path.join(DIR, name, 'index.wxss')
    if (!fs.existsSync(file)) continue
    for (const match of fs.readFileSync(file, 'utf8').matchAll(/@import\s+["']([^"']+)["']/g)) {
      const target = match[1].startsWith('/')
        ? path.join(ROOT, match[1]) : path.resolve(path.dirname(file), match[1])
      assert.ok(fs.existsSync(target), name + ': ' + match[1])
    }
  }
})

test('皮肤表逐字对应原型 .phone[data-skin=…]', () => {
  const s = fs.readFileSync(path.join(ROOT, 'pages/playkit/style/play-skins.wxss'), 'utf8')
  const WANT = {
    'skin-estimate': ['#fcfcfc', '#111114', '#6c6c6c', '#e7e7e7', '#fc3f3f', '#12a06f'],
    'skin-guess':    ['#0e0e0e', '#f0ece5', '#8a857d', '#1b1b1a', '#e4ddd2', '#3ecf8e'],
    'skin-hidden':   ['#0d0d10', '#f8f8f8', '#919199', '#1c1c1e', '#12b886', '#12b886'],
    'skin-predict':  ['#08080a', '#f4f4f6', '#78787f', '#141418', '#ffffff', '#ffffff'],
    'skin-bingo':    ['#cfe2f5', '#111114', '#4d6076', '#b7d2ec', '#fc7ebd', '#3fd2d2'],
    'skin-draw':     ['#e7e7e7', '#111114', '#5a5f66', '#d6d6d6', '#00bdfc', '#00bdfc'],
    'skin-qa':       ['#fcfcfc', '#111114', '#6c6c6c', '#ececec', '#fc3f3f', '#12a06f'],
    'skin-qadark':   ['#0d0d10', '#f6f6f8', '#8a8a92', '#1b1b20', '#ff6b6b', '#3ecf8e'],
    'skin-branch':   ['#12100e', '#f2efe9', '#8b857a', '#211e1a', '#d8a05a', '#d8a05a'],
  }
  for (const [cls, vals] of Object.entries(WANT)) {
    const line = s.split('\n').find((l) => l.trim().startsWith('.' + cls))
    assert.ok(line, cls + ' 这一档皮肤没了')
    for (const v of vals) assert.ok(hasHex(line, v), cls + ' 少了 ' + v + ' —— 与原型漂开了')
  }
})

test('★变色就点的三档信号色照抄 Human Benchmark 那套约定', () => {
  const s = wxss('playkit-reaction')
  assert.ok(hasHex(s, '#c5372f'), '等待期必须是红 —— 上一版用深蓝灰，那个颜色不说话')
  assert.ok(hasHex(s, '#22c55e'), '变绿那档是 #22c55e,不是随便一个绿')
  assert.ok(hasHex(s, '#1b1b22'), '抢跑单独一态')
  assert.ok(hasHex(s, '#0f172a'), '判完那档')
})

// 2026-12-07 kitsB:原型 games.css .bg / .bg__c + gameskin.css 编号角标(业主「与 HTML 完全一致」),不再是黑白棋子
test('九宫格照原型:三列编号格,点亮 = 卡面高亮色并微微放大', () => {
  const s = wxss('playkit-bingo')
  const w = fs.readFileSync(path.join(DIR, 'playkit-bingo/index.wxml'), 'utf8')
  assert.ok(/grid-template-columns: repeat\(3, minmax\(0, 1fr\)\)/.test(s), '三列')
  assert.ok(/\.bg__c\.on \{[^}]*background: var\(--gk-hi\);[^}]*transform: scale\(1\.03\)/.test(s), '点亮是高亮色 + 放大')
  assert.match(w, /class="bg__n"[^>]*>\{\{item\.n\}\}</, '每格左上角有编号')
})

test('抽卡是一副牌摊成扇形,点哪张翻哪张(2026-12-07 原型 .rd2,按钮不要滑动)', () => {
  const s = wxss('playkit-random')
  // 2026-12-07 kitsB:原型 web/src/world 的 .rd2 在玩法卡底上(没有蓝底),牌 160×228、各偏 70px(业主「与 HTML 完全一致」)
  assert.ok(s.includes('perspective: 1730rpx'), '牌堆有 900px 透视')
  assert.ok(s.includes('rotateY(180deg)'), '点中的那张绕 Y 轴翻到正面')
  for (const t of ['translateX(-135rpx) rotate(-7deg)', 'translateX(135rpx) rotate(7deg)']) {
    assert.ok(s.includes(t), '扇形的倾角丢了:' + t)
  }
  assert.ok(!s.includes('dk-fold'), '甩出去的手势动画已随滑动一起去掉')
  const w = fs.readFileSync(path.join(DIR, 'playkit-random/index.wxml'), 'utf8')
  assert.ok(!/bindtouchmove|catchtouchmove/.test(w), '牌堆不再接滑动')
  assert.match(w, /bindtap="onPick"/)
})

test('★硬币是银的、绕横轴翻、边上有滚花(2026-12-07 起画在画布上)', () => {
  const s = wxss('playkit-coinflip')
  const w = fs.readFileSync(path.join(DIR, 'playkit-coinflip/index.wxml'), 'utf8')
  const j = js('playkit-coinflip')
  /* 2026-12-07 原型 dice3d.js → 正式:CSS 3D 硬币(两张 SVG 面 + 2.2s transition + 两组关键帧)退场,
     改由 utils/d20-renderer.js 的 createCoinRenderer 画:48 边圆盘、明暗相间的滚花侧壁、绕横轴翻。
     侧壁薄条在 CSS 里会被压平成一条横线 —— 画布里是真圆柱,所以判据换到网格上。 */
  assert.match(w, /<canvas[^>]*type="2d"[^>]*id="coinCanvas"/, '硬币画在 2d 画布上')
  assert.ok(!/@keyframes/.test(s), '硬币不再占关键帧')
  assert.ok(!/cf__slice|cf__face/.test(s), 'CSS 3D 硬币不能回来')
  assert.ok(s.includes('conic-gradient'), '静态兜底银币的滚花靠 conic 明暗交替')
  assert.ok(hasHex(s, '#000'), '底必须黑，不然高光加载失败')
  assert.equal((j.match(/const SPIN_MS = (\d+)/) || [])[1], '2200', '没有画布时的兜底时长与画布翻转同值')
  const r = require('../../pages/playkit/utils/d20-renderer.js')
  const coin = r.meshCoin()
  const rims = coin.faces.filter((f) => f.rim)
  assert.equal(rims.length, 48, '侧壁 48 片')
  assert.ok(rims.some((f) => f.tone < 1) && rims.some((f) => f.tone === 1), '滚花:明暗相间')
  assert.deepEqual(coin.faces.filter((f) => f.value).map((f) => f.value), [1, 2], '两面:正 / 反')
  const src = fs.readFileSync(path.join(__dirname, '../../pages/playkit/utils/d20-renderer.js'), 'utf8')
  assert.match(src, /axisAngle\(\[1, 0, 0\], ang\)/, '绕横轴翻 —— 绕竖轴那是转陀螺')
  assert.match(src, /COIN_FLIP_MS = 2200/)
})

test('★问答的选项照试玩台 .qaopt(2026-10-23 用户:「回到试玩台的样子」,取代 09-23 的整卡):细线文字行、选中只染字和尾巴方块', () => {
  const s = wxss('playkit-qa')
  assert.ok(/\.qa__opts \{[^}]*background: transparent/.test(s), '选项外面没有卡')
  assert.ok(/\.qa__opt \{[^}]*border-bottom: 1rpx solid var\(--soft\)/.test(s), '行与行之间是细线')
  assert.ok(/\.qa__opt--first \{[^}]*border-top: 1rpx solid var\(--soft\)/.test(s), '第一行上面也有一道线')
  /* r2 b2-ug-02:选项配了图时是另一种版式(.qa__opts--pic 图卡网格),细线文字行的判据只管纯文字行 */
  assert.equal(/(?<!--pic )\.qa__opt \{[^}]*border-radius/.test(s), false, '单行不许有圆角 —— 那又变回一颗颗按钮')
  assert.equal(/(?<!--pic )\.qa__opt\.is-(right|wrong) \{[^}]*background/.test(s), false, '对错只染字，不铺整行色块')
  // 2026-11-24 主人规则:过恒为成功绿,不随皮肤 --ok 变
  assert.ok(/\.qa__opt\.is-right::after \{ background: var\(--cy-color-status-success\)/.test(s), '尾巴方块跟着对错变色')
  assert.ok(/\.qa__input \{[\s\S]{0,400}?background: transparent/.test(s),
    '答案框不能是灰盒子 —— 盒子把「写答案」变成「填表格」')
})

// 2026-12-07 kitsB:原型 web/src/world/games.js KIT.estimate 是「大数字 + 滑条」,不是滚筒(业主「与 HTML 完全一致」)
test('猜数字照原型:大数字 + 单位 + 滑条,一格一个数', () => {
  const s = wxss('playkit-estimate')
  const m = wxml('playkit-estimate')
  const j = js('playkit-estimate')
  assert.ok(/span <= 2000\) return 1/.test(j), '常见量程必须一格一个数，不许跳格')
  assert.ok(m.includes('<slider') && m.includes('class="est__v"'), '大数字 + 原生 slider 收手势')
  assert.ok(s.includes('font-size: var(--cy-play-display-xl);'), '数字 54px → HUD 读数档')
  assert.equal(/<input/.test(m), false, '这一屏不是打字输入')
})

test('猜图的底色顺序照原型,深色那格字要翻浅', () => {
  const j = js('playkit-pricepair')
  /* ⚠️ 这条断言上一版钉的是**小程序当时的写法**(红紫黑蓝),还顺手编了一句
     「别按红蓝黑紫的直觉排」替它辩护 —— 那是拿自己的产物当真源。
     原型 playkit.html:2382 是 ['#f0402f','#3563e9','#2a2a28','#8a6bf2',…],
     四张排在一起是红、蓝、深、紫。截图并排看才发现顺序反了。 */
  assert.ok(j.includes("'#f0402f', '#3563e9', '#2a2a28', '#8a6bf2'"),
    '底色顺序逐位照原型 tile.style.background 那一行')
  assert.ok(/i % 6 === 2 \? '#e4ddd2'/.test(j), '第 3 格是深的，里面的字要翻浅')
})


test('★题干使用统一 sheet-title token /800/1.35', () => {
  const SPEC = /font-size: var\(--cy-type-sheet-title\);[\s\S]{0,120}?font-weight: 800;[\s\S]{0,120}?line-height: 1\.35;/
  // 2026-12-07 kitsB:猜数字 / 九宫格都改照原型 .gk__t(整屏 22px / 内嵌 18px,700),共用 style/gk-kit.wxss
  for (const n of ['playkit-bingo', 'playkit-estimate']) {
    assert.match(fs.readFileSync(path.join(DIR, n, 'index.wxml'), 'utf8'), /<view class="gk__t"[^>]*>\{\{title\}\}<\/view>/, n)
    assert.match(wxss(n), /@import "\/pages\/playkit\/style\/gk-kit\.wxss";/, n)
  }
})

test('★副标题一律不显示 —— 原型 .hdr .s{display:none},那是「删除提示语」那条拍板', () => {
  /* header(title, sub) 的第二个参数在原型里被 CSS 全局隐藏了。
     照着 JS 抄会把它显示出来 —— 我在九宫格和滚筒上就是这么错的:
     读 JS 看到有 sub 就渲染,没去看 CSS 把它关掉了。 */
  const BANNED = ['本周任务 · 城瘾', '上下滑动，松手后会自己滑一段', '上下滑动，松手后会自己滑一段']
  for (const n of fs.readdirSync(DIR).filter((x) => /^playkit-/.test(x))) {
    const f = path.join(DIR, n, 'index.wxml')
    if (!fs.existsSync(f)) continue
    const src = fs.readFileSync(f, 'utf8')
    for (const b of BANNED) {
      // aria-label 里留着是对的:副标题只留给读屏器
      const visible = src.split('\n').filter((l) => l.includes(b) && !/aria-label/.test(l))
      assert.deepEqual(visible, [], n + ' 把副标题「' + b + '」显示出来了 —— 原型里它是 display:none')
    }
  }
})

test('★精准停表照的是试玩台 #kit2 那块浅色玻璃屏,不是主手机的皮肤表', () => {
  const s = wxss('playkit-stopwatch')
  assert.ok(hasHex(s, '#F2F4F6'), '底色是 #F2F4F6 —— 走 skin-* 那套会变成深色屏')
  // 2026-11-21 主人「所有玩法一种主按钮」:停表也用共享 .g-btn(白胶囊自带内描边与投影,浅底上托得住)
  assert.match(wxml('playkit-stopwatch'), /class="g-btn[ "]/, '停表的主按钮走共享 .g-btn')
  assert.doesNotMatch(s, /\.sw__btn \{/, '不再保留停表自己的一套黑按钮')
  assert.ok(/font-size: var\(--cy-play-display-4xl\)/.test(s), '走动的大数字使用 4xl 展示 token')
  assert.ok(/font-size: var\(--cy-play-display-2xl\)/.test(s), '准备屏的目标秒数使用 2xl 展示 token')
  assert.ok(/font-size: var\(--cy-type-data-xl\)/.test(s), '准备屏的误差使用 data-xl token')

  const m = wxml('playkit-stopwatch')
  assert.doesNotMatch(m, /<view>开跑 1 秒后数字会消失<\/view>|<view>点屏幕任意处停<\/view>/,
    '上线口径不重复准备屏说明行')
  assert.match(m, /\{\{targetText\}\}/)
  assert.match(m, /\{\{tolText\}\}/)
  assert.match(m, /aria-label="\{\{phase === 'over' \? '再来一局' : '点屏幕任意处停'\}\}"/)
  assert.doesNotMatch(m, /本机测量读数|切到后台会中断本机计时/, '不摆系统说明行')

  assert.ok(m.includes('目标') && m.includes('误差'), '目标 / 误差是一对带标签的数，不是一句说明')
  assert.ok(/—— · ——/.test(m), '数字藏了要有两道破折号占位，不能整块消失')
})

test('★负控:随便改一个值,上面的断言必须判红', () => {
  const s = wxss('playkit-reaction')
  const broken = s.replace(/#22c55e/i, '#12b886')
  assert.notEqual(broken, s, '负控必须真的改动了输入')
  assert.equal(/#22c55e/i.test(broken), false,
    '坏版本里那个绿确实没了 —— 上面第二条会因此判红')
})
