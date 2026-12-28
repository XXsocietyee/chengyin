// lane POP-STANDARD(2026-12-10 业主:弹层颜色对齐标准弹层、更高级、「X 不对」)。
// 门禁:游玩页 / playkit 的弹层关闭钮只用标准 cy-icon close(不许手画叉、字符 ✕、空 view 靠 CSS 画);
// 弹层样式里不许彩色渐变(外观材质 / 收藏品插画逐条列在白名单里,新增一条就红)。
// route-fly(.rcard)与 xmas-finale 各有自己的车道,不在本门禁范围。清单见 docs/handoff/proto-parity-1208/POP-AUDIT-1210.md。
const assert = require('node:assert/strict')
const test = require('node:test')
const fs = require('node:fs')
const path = require('node:path')

const ROOT = path.resolve(__dirname, '../..')
// sky-d 1220:proto-pop 的动作行挪进 acts.wxml(<include>,Skyline 长列表包 scroll-view),读弹窗 wxml 时把 include 一起读
const readRaw = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8')
const read = (p) => readRaw(p) + (p === 'components/proto-pop/index.wxml' ? readRaw('components/proto-pop/acts.wxml') : '')

function walk(dir, ext, out = []) {
  for (const e of fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true })) {
    const rel = dir + '/' + e.name
    if (/\/(route-fly|xmas-finale|dev)$/.test(rel)) continue
    if (e.isDirectory()) walk(rel, ext, out)
    else if (rel.endsWith(ext)) out.push(rel)
  }
  return out
}
const WXML = walk('pages/play', '.wxml').concat(walk('pages/playkit', '.wxml'))

// 关闭钮:class 里带 __x / -x / close / __shx 的按钮,且 aria-label 以 关闭 / 收起 / 合上 开头
const CLOSE_RE = /<view\s+class="([^"]*(?:__x|-x|close|__shx)[^"]*)"[^>]*aria-label="(?:关闭|收起|合上)[^"]*"[^>]*>([\s\S]{0,160}?)<\/view>/g

// 仍在通用 cy-sheet / cy-modal 壳上的业务表单与全屏页,保留通用壳的 close-sm(审计表里是 left)。只许减不许增。
const CLOSE_SM_LEFT = {
  'pages/play/index.wxml': 2,              // .navtop__x 导航条(非弹层)、.ending__close 城市故事全屏
  'pages/play/play-topbar.wxml': 1,        // 案件册 cy-sheet
  'pages/play/theme-backpack.wxml': 6,     // 主题背包业务表单 cy-sheet ×6
  'pages/play/theme-plan-sheet.wxml': 1,   // 方案 cy-sheet
  'pages/play/theme-player-ops.wxml': 1,   // 节点操作 cy-sheet
}

test('弹层关闭钮:不用字符 ✕ / ×,不留空 view 靠 CSS 画叉', () => {
  let n = 0
  for (const f of WXML) {
    const src = read(f).replace(/<!--[\s\S]*?-->/g, '')
    for (const m of src.matchAll(CLOSE_RE)) {
      if (/mask|scrim|dim\b|__grab/.test(m[1])) continue
      n++
      assert.doesNotMatch(m[2], /[✕×✖╳xX]\s*$|^\s*[✕×✖╳]/, `${f} .${m[1]}:关闭钮里是字符叉,改用 <cy-icon name="close">`)
      assert.ok(m[2].trim() !== '', `${f} .${m[1]}:空的关闭钮(CSS 画的叉),改用 <cy-icon name="close">`)
      if (f === 'pages/play/index.wxml' && m[1] === 'album__close') { assert.equal(m[2].trim(), '合上'); continue }   // 业主 12-27:玻璃相册下方是「合上」两个字
      assert.match(m[2], /<cy-icon name="close(-sm)?"/, `${f} .${m[1]}:关闭钮必须是 cy-icon close`)
    }
  }
  assert.ok(n >= 15, '确实扫到了弹层关闭钮(' + n + ')')
})

test('手画叉的老件已从游玩页撤下(psheet__x-i / pb-x::after / cfs__shxi 伪元素)', () => {
  for (const f of WXML) assert.doesNotMatch(read(f), /psheet__x-i/, f + ' 还在用 psheet__x-i(写死 #C4CBD4 的背景图叉)')
  assert.doesNotMatch(read('pages/playkit/components/proto-bag/index.wxss'), /\.pb-x::after/)
  assert.match(read('pages/playkit/components/proto-bag/index.wxml'), /class="pb-x"[^>]*><cy-icon name="close" size="27" \/><\/view>/)
  assert.doesNotMatch(read('pages/playkit/components/chapter-flip/index.wxss'), /\.cfs__shxi::(before|after)/)
  assert.match(read('pages/playkit/components/chapter-flip/index.wxml'), /class="cfs__shxi"><cy-icon name="close" size="27" \/>/)
})

test('close-sm 只留在审计表标了 left 的通用壳上(只许减不许增)', () => {
  for (const f of WXML) {
    const n = (read(f).replace(/<!--[\s\S]*?-->/g, '').match(/name="close-sm"/g) || []).length
    assert.ok(n <= (CLOSE_SM_LEFT[f] || 0), `${f}:close-sm ${n} 处 > ${CLOSE_SM_LEFT[f] || 0};弹层关闭钮用标准 close`)
  }
})

test('角色卡(人物)用标准 proto-sheet 壳,自制半屏样式已删', () => {
  assert.match(read('pages/play/cast-play.wxml'), /<proto-sheet wx:if="\{\{cast\.card\.show\}\}"[^>]*look="\{\{lookClass\}\}"[^>]*bind:close="closeCastCard"/)
  assert.doesNotMatch(read('pages/play/cast-play.wxss'), /^\.ccard(-mask)?\{/m)
  assert.equal(JSON.parse(read('pages/play/index.json')).usingComponents['proto-sheet'], '/components/proto-pop/sheet/index')
})

// —— 彩色渐变 ——
const POP_WXSS = [
  'pages/play/play-help.wxss', 'pages/play/play-overlays.wxss', 'pages/play/play-stage.wxss', 'pages/play/cast-play.wxss',
  'pages/play/theme-backpack.wxss', 'pages/play/theme-player-ops.wxss',
  ...['tools-sheet', 'play-verdict', 'walk-mode', 'advanced-game', 'role-card'].map((c) => `pages/play/components/${c}/index.wxss`),
  ...['story-sheet', 'list-sheet', 'map-popup', 'play-companion'].map((c) => `pages/playkit/components/${c}/index.wxss`),
  'pages/playkit/components/cy/theme-records/index.wxss',
  'pages/playkit/components/proto-bag/index.wxss', 'pages/playkit/components/proto-sheets/index.wxss',
  'pages/playkit/components/chapter-flip/index.wxss',
].filter((f) => fs.existsSync(path.join(ROOT, f)))

// 允许:外观材质(与 components/proto-pop 同一份 popskin)、收藏品 / 章节门插画、照片压暗。按选择器前缀列。
const GRADIENT_OK = {
  'pages/playkit/components/story-sheet/index.wxss': /^\s*(\.sts--look \.sts__panel|-webkit-mask|background)/,
  'pages/playkit/components/proto-bag/index.wxss': /^(?:@supports \(display: block\) \{ )?\.(tok__|pin__|tkt__)/,
  'pages/playkit/components/proto-sheets/index.wxss': /^\.cb__fade/,
  'pages/playkit/components/chapter-flip/index.wxss': /^\s*(\.cf__|\.cf--|\.cfp__|\.keep--|background: (?:repeating-)?linear)/,   // sky-c 1220:红边改成 % 平铺格(Skyline 不认 repeating-* / rpx 色标)
  // map-open 1210:下一站的脉冲圈 = 单色 2px 硬边圆环(原型 flatmap drawMarks pulse),用渐变色标只是为了让描边在放大时保持 2px,看上去没有渐变
  'pages/playkit/components/map-popup/index.wxss': /^(@supports \(display: block\) \{ )?\.mapv__pulse(--light)? \{/,   // sky-c 1220:@supports 里是 WebView 原样
}

function colourful(s) {
  for (const m of s.matchAll(/#([0-9a-f]{3,8})\b|rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/gi)) {
    if (m[1]) {
      const h = m[1].length < 6 ? m[1].split('').map((c) => c + c).join('') : m[1]
      if (!(h.slice(0, 2) === h.slice(2, 4) && h.slice(2, 4) === h.slice(4, 6))) return true
    } else if (!(m[2] === m[3] && m[3] === m[4])) return true
  }
  return false
}

test('弹层样式:不许彩色渐变(白名单外)', () => {
  assert.ok(POP_WXSS.length >= 15)
  for (const f of POP_WXSS) {
    read(f).split('\n').forEach((line, i) => {
      const code = line.replace(/\/\*[\s\S]*?\*\//g, '')
      if (!/gradient\(/.test(code)) return
      if (/var\(--lk-a/.test(code) && /linear-gradient\(165deg/.test(code)) return   // 章节门水洗(插画,随外观主色)
      if (!colourful(code)) return
      assert.ok(GRADIENT_OK[f] && GRADIENT_OK[f].test(line), `${f}:${i + 1} 弹层里有彩色渐变:${line.trim().slice(0, 100)}`)
    })
  }
})

test('已修:分数条 / 结算头 / 头像不再用彩色渐变', () => {
  assert.doesNotMatch(read('pages/playkit/components/proto-sheets/index.wxss'), /\.rc__fill \{[^}]*gradient/)
  assert.doesNotMatch(read('pages/playkit/components/chapter-flip/index.wxss'), /\.rc__score-f \{[^}]*gradient/)
  assert.doesNotMatch(read('pages/play/play-overlays.wxss'), /\.sc-hero\{[^}]*gradient|\.sc-p__ava\{[^}]*gradient/)
})

// 12-10 lead DevTools:「跳到哪一章？」只出标题、不出章节行。页面经 'chapterPick.acts' 路径写嵌套数组,
// 进组件可能是类数组对象,视图层又不读 .length(#148);proto-pop 照 list-sheet 在 JS 里摊平成 _acts + _has 再渲染。
test('proto-pop:acts 以类数组对象进来也照样出按钮行(选章弹窗)', () => {
  const w = read('components/proto-pop/index.wxml')
  assert.match(w, /<view wx:if="\{\{_has\}\}" class="pp__acts">/)
  assert.match(w, /<view wx:for="\{\{_acts\}\}" wx:key="text"/)
  assert.doesNotMatch(w, /acts\[0\]|wx:for="\{\{acts\}\}"/)
  let def = null
  global.Component = (d) => { def = d }
  global.Behavior = (b) => b
  global.wx = global.wx || { getSystemInfoSync: () => ({}), getAppBaseInfo: () => ({}) }
  try {
    delete require.cache[require.resolve('../../components/proto-pop/index.js')]
    require('../../components/proto-pop/index.js')
  } finally { delete global.Component }
  const { chapterPickActs } = require('../../pages/play/utils/play-stage-pops.js')
  const acts = chapterPickActs([{ meta: '第一章', title: '巷口的旧邮筒' }, { meta: '第二章', title: '梧桐下的回信' }, { meta: '第三章', title: '老唱片店' }], ['completed', 'open', 'locked'], 1, '')
  for (const incoming of [acts, Object.assign({}, acts)]) {
    const inst = { data: {}, setData(p) { Object.assign(this.data, p) } }
    def.observers.acts.call(inst, incoming)
    assert.equal(inst.data._has, true)
    assert.deepEqual(inst.data._acts.map((a) => a.text), ['第一章　巷口的旧邮筒', '第二章　梧桐下的回信', '第三章　老唱片店'])
    assert.deepEqual(inst.data._acts.map((a) => !!a.ghost), [true, false, true], '当前章是主按钮')
    assert.equal(inst.data._acts[2].disabled, true, '锁定章压暗')
    // 点行:读 _acts,锁定的不发 action
    const fired = []
    const host = Object.assign(inst, { triggerEvent: (n, d) => fired.push([n, d]) })
    def.methods.onAct.call(host, { currentTarget: { dataset: { i: 0 } } })
    def.methods.onAct.call(host, { currentTarget: { dataset: { i: 2 } } })
    assert.deepEqual(fired, [['action', { value: 0, index: 0 }]])
  }
  const empty = { data: {}, setData(p) { Object.assign(this.data, p) } }
  def.observers.acts.call(empty, null)
  assert.equal(empty.data._has, false)
})

// 12-10 业主:相机 / 拍照屏保持原型(大取景框、圆角),不按标准弹层改。本车道不碰任何相机文件。
const CAMERA_PATH = /pages\/playkit\/components\/(playkit-photocheck|playkit-objectcard|playkit-qa|playkit-scan|play-stage)\/|camera|viewfinder/i
const CAMERA_TEXT = /viewfinder|取景|快门|从相册选|跳过拍照|<camera|\bcamera\b/i

test('相机 / 取景框:不在弹层门禁扫描范围内', () => {
  for (const f of POP_WXSS) {
    assert.doesNotMatch(f, CAMERA_PATH, f + ' 是相机文件,不该进弹层门禁')
    assert.doesNotMatch(read(f), CAMERA_TEXT, f + ' 含相机 / 取景样式,不该进弹层门禁')
  }
  for (const f of WXML) if (CAMERA_PATH.test(f)) {
    // 相机屏的 ✕ 由原型设计决定,门禁只要求是 cy-icon close(不改它的尺寸 / 底色)
    assert.doesNotMatch(read(f), /psheet__x-i/)
  }
})

test('POP-STANDARD 车道的改动不碰任何相机 / 取景 wxss(业主 12-10:相机保持原型)', (t) => {
  const { execFileSync } = require('node:child_process')
  const git = (...a) => execFileSync('git', a, { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })
  let base
  try { base = git('merge-base', 'origin/master', 'HEAD').trim() } catch (_e) { t.skip('没有 origin/master(本地浅克隆)'); return }
  const changed = git('diff', '--name-only', base + '...HEAD').split('\n').filter(Boolean)
  // 只在本车道的分支上判(它新增审计表);合入 master 后别的车道改相机不受这条约束
  if (!changed.includes('docs/handoff/proto-parity-1208/POP-AUDIT-1210.md')) { t.skip('不是 POP-STANDARD 车道的分支'); return }
  const camera = changed.filter((f) => /\.wxss$/.test(f)).filter((f) => {
    if (CAMERA_PATH.test(f)) return true
    try { return CAMERA_TEXT.test(fs.readFileSync(path.join(ROOT, '..', f), 'utf8')) } catch (_e) { return false }
  })
  assert.deepEqual(camera, [], '本车道改到了相机 / 取景样式:' + camera.join(', '))
})
