'use strict'

/* 按压松手回弹覆盖率(2026-12-05,liquid-rebound 原型 §2)
 *
 * hover-class 只在按住时挂上;松手时元素走**基态**的 transition。基态没有 transform 过渡的
 * cy-pressed 宿主,松手就是硬跳回。这条闸数「挂了 cy-pressed、但基态没有 transform 过渡」的宿主,
 * 只减不增。修法:在宿主所在的 wxss 顶部(@import 之后、其它规则之前)给它的静态类补
 *   .宿主类:not(.cy-pressed) { transition: var(--cy-tr-release); }
 * —— 不改 WXML(大量契约逐字锁着 class 串);:not(.cy-pressed) 让按住时仍走按压类自己的 80ms;
 * 排在最前,宿主日后写了自己的 transition 照常以它为准。
 *
 * 判据(静态近似,与 press-feedback-resolves-contract 同一套作用域):
 *   · 页面 / apply-shared 组件 → app.wxss(含 @import)+ 自己的 wxss;isolated 组件 → 只有自己的 wxss;
 *   · 没有 .json 的 wxml(被 include 的片段)按同目录宿主页 / 组件的样式算;
 *   · 规则的最后一段复合选择器里的类全部出现在宿主的静态 class 里才算命中;带伪类 / 减动效上下文的不算;
 *   · 命中规则的 transition 含 transform / --cy-tr-press / --cy-tr-release 才算「会回弹」。
 *   · 行内 style 里自己驱动 transform / opacity / transition 的宿主(逐帧跟手的那类)不计 ——
 *     给它们加基态过渡会让跟手变成拖泥带水。
 *
 * 剩下的额度是有意不动的:多为遮罩 / 已有自己 transition(只过渡底色或透明度)的宿主,
 * 以及 components/cy/sheet(另一条并行工作线的地盘)。 */

const assert = require('node:assert/strict')
const test = require('node:test')
const fs = require('node:fs')
const path = require('node:path')

const ROOT = path.resolve(__dirname, '../..')
const SKIP = new Set(['node_modules', 'miniprogram_npm', 'tests', 'docs', 'scripts'])

/* CHANGELOG
 * 2026-12-05 立此门禁。补规则前实测 807 处(165 个 wxml),补后 132
 *   (65 处自带非 transform 过渡 / 62 处无静态类 / cy-sheet 内 3 处 /
 *   发布页 list-row、sheet-nav 2 处 —— publish-editor-dead-css-1122 禁止这两个组件 wxss 出现 .cy-pressed 字样,
 *   而回弹规则要写 :not(.cy-pressed),不为它改那条契约)。
 * 2026-12-09 合入当前 master 时重测:新首页 / 迷雾 / 圣诞城市页等 35 处补上回弹,余 254 ——
 *   其中 175 处在游玩页(pages/play、pages/playkit、components/proto-pop,归游玩线,本 PR 不动),
 *   55 处自带非 transform 过渡,24 处无静态类;另 8 处在 pages/topic 的 theme-records 副本里 ——
 *   它必须与游玩线 pages/play 的规范实现逐字一致,等游玩线给规范实现补上再同步,计 262。
 * 2026-12-09 合入后游玩线又修好 2 处,260;同日补齐游玩线以外 28 处,232。同日再给 54 个只靠父级选择器上样式的按钮补 cy-spr 类与回弹(合作页俱乐部卡宿主除外),178;商家详情下拉 .pop-topic .dd 补回弹,177。只减不增。 */
const CEILING = 123   // 2026-12-23 掷骰时顶栏收起那一条补回弹 123; 2026-12-23 z55 结算一屏的新按钮补回弹、分页条改用 cy-tabs 124; 2026-12-22 r17-L20 .dsw 开关补 :not(.cy-pressed) 回弹(工具面板「动态效果」+ 出发前「减少动态效果」,另一处同类开关随之命中)-2; 2026-12-14 边走边听那一屏(cy-walk-mode)不可达删除,6 个无回弹宿主随之退场 127;业主 12-14 旧圣诞卡删掉(-3)+ 12-13「音频」一个开关(-1) 133; AUDIT-SYSTEM:游玩页 .drow 补回弹规则后再减 146;proto/pop-geometry-1208 游玩记录卡 4 个自带关闭钮退场 142;proto/xmas-end-1210 圣诞收尾页换新,完成面板 4 个无回弹宿主退场、新按钮补回弹 138;POP-STANDARD-1210 场景卡 ✕ 改挂已有回弹的 .sheet__x 137

const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '')

function walk(dir, acc = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (SKIP.has(e.name) || e.name.startsWith('.')) continue
    const full = path.join(dir, e.name)
    if (e.isDirectory()) walk(full, acc)
    else if (e.name.endsWith('.wxml')) acc.push(full)
  }
  return acc
}

function cssWithImports(file, read, seen = new Set()) {
  if (seen.has(file)) return ''
  const src = read(file)
  if (src === null) return ''
  seen.add(file)
  let imported = ''
  const body = strip(src).replace(/@import\s+["']([^"']+)["'];?/g, (m, p) => {
    let target = p.startsWith('/') ? path.join(ROOT, p) : path.resolve(path.dirname(file), p)
    if (!target.endsWith('.wxss')) target += '.wxss'
    imported += cssWithImports(target, read, seen)
    return ''
  })
  return imported + '\n' + body
}

function readJson(file, read) {
  try { return JSON.parse(read(file)) } catch (e) { return null }
}

function isolationOf(owner, read) {
  const json = readJson(owner.replace(/\.wxml$/, '.json'), read) || {}
  if (json.component !== true) return 'page'
  let v = json.styleIsolation || ''
  const js = read(owner.replace(/\.wxml$/, '.js')) || ''
  if (!v) { const m = /styleIsolation\s*:\s*['"]([\w-]+)/.exec(js); if (m) v = m[1] }
  if (!v && /addGlobalClass\s*:\s*true/.test(js)) v = 'apply-shared'
  return v || 'isolated'
}

function rulesOf(css) {
  const out = []
  for (const m of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) out.push({ sel: m[1].trim(), body: m[2] })
  return out
}

function releaseOf(body) {
  const t = /(?:^|;)\s*transition\s*:\s*([^;]+)/.exec(body)
  if (!t) return null
  return /transform|--cy-tr-press|--cy-tr-release|\ball\b/.test(t[1]) ? 'spring' : 'other'
}

const TAG = /<([a-zA-Z][\w-]*)((?:"[^"]*"|'[^']*'|[^>"'])*?)\/?>/g

/** overrides: { 'rel/path': source } —— 负控喂内存,测试不改仓库文件 */
function survey(overrides = {}) {
  const read = (file) => {
    const rel = path.relative(ROOT, file).split(path.sep).join('/')
    if (Object.prototype.hasOwnProperty.call(overrides, rel)) return overrides[rel]
    try { return fs.readFileSync(file, 'utf8') } catch (e) { return null }
  }
  const globalCss = cssWithImports(path.join(ROOT, 'app.wxss'), read)
  const misses = []
  let hosts = 0
  for (const file of walk(ROOT)) {
    let owner = file
    if (read(file.replace(/\.wxml$/, '.json')) === null) {
      const dir = path.dirname(file)
      const cand = fs.readdirSync(dir).filter((n) => n.endsWith('.json') && fs.existsSync(path.join(dir, n.replace(/\.json$/, '.wxml'))))
      if (cand.length) owner = path.join(dir, cand[0].replace(/\.json$/, '.wxml'))
    }
    const iso = isolationOf(owner, read)
    let css = cssWithImports(owner.replace(/\.wxml$/, '.wxss'), read)
    if (owner !== file) css += cssWithImports(file.replace(/\.wxml$/, '.wxss'), read)
    if (iso !== 'isolated') css = globalCss + '\n' + css
    const rules = rulesOf(css)
    const src = (read(file) || '').replace(/<!--[\s\S]*?-->/g, '')
    for (const m of src.matchAll(TAG)) {
      const attrs = m[2]
      const hover = /hover-class\s*=\s*"([^"]*)"/.exec(attrs)
      if (!hover || !/(^|[\s'])cy-pressed([\s']|$)/.test(hover[1])) continue
      const style = /(?:^|\s)style\s*=\s*"([^"]*)"/.exec(attrs)
      if (style && /transform|opacity|transition/.test(style[1])) continue
      hosts += 1
      const cls = /(?:^|\s)class\s*=\s*"([^"]*)"/.exec(attrs)
      const classes = new Set((cls ? cls[1] : '').replace(/\{\{[\s\S]*?\}\}/g, ' ').split(/\s+/).filter(Boolean))
      let state = null
      for (const r of rules) {
        for (const s of r.sel.split(',')) {
          if (/reduced/.test(s)) continue
          const last = s.trim().split(/[\s>+~]+/).pop().replace(/:not\(\.cy-pressed\)$/, '')
          if (/[:[]/.test(last)) continue
          const need = (last.match(/\.[\w-]+/g) || []).map((x) => x.slice(1))
          if (!need.length || need.includes('cy-pressed')) continue
          const tag = last.replace(/\.[\w-]+/g, '')
          if (tag && tag !== m[1]) continue
          if (need.every((c) => classes.has(c))) { const v = releaseOf(r.body); if (v) state = v }
        }
      }
      if (state !== 'spring') misses.push(path.relative(ROOT, file).split(path.sep).join('/') + ' <' + m[1] + ' class="' + [...classes].join(' ') + '">')
    }
  }
  return { hosts, misses }
}

const REAL = survey()

test('扫描分母正常:cy-pressed 宿主上千', () => {
  assert.ok(REAL.hosts > 1500, '只扫到 ' + REAL.hosts + ' 个宿主,扫描根多半错了')
})

test('松手硬跳回的 cy-pressed 宿主只减不增', () => {
  assert.ok(REAL.misses.length <= CEILING,
    `${REAL.misses.length} 处 > 上限 ${CEILING}。在宿主所在 wxss 顶部补 .宿主:not(.cy-pressed) { transition: var(--cy-tr-release) }:\n  ` +
    REAL.misses.slice(0, 30).join('\n  '))
  assert.equal(REAL.misses.length, CEILING, `实测 ${REAL.misses.length} < 上限 ${CEILING}:修好了就把上限调小`)
})

test('补上的回弹规则:读 --cy-tr-release,按住时让位给按压类,且排在文件其它规则之前', () => {
  const tokens = fs.readFileSync(path.join(ROOT, 'style/tokens.wxss'), 'utf8')
  assert.match(tokens, /--cy-tr-release:\s*transform var\(--cy-motion-spring\) var\(--cy-spring\), opacity var\(--cy-motion-crossfade\) var\(--cy-ease-out\);/)
  let files = 0
  const walkCss = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      if (SKIP.has(e.name) || e.name.startsWith('.')) continue
      const full = path.join(dir, e.name)
      if (e.isDirectory()) { walkCss(full); continue }
      if (!e.name.endsWith('.wxss')) continue
      const src = fs.readFileSync(full, 'utf8')
      if (!src.includes('cy-press-release:')) continue
      files += 1
      const rel = path.relative(ROOT, full)
      // 唯一允许排在它前面的是 :host(宿主盒模型,不碰 transition)
      const code = strip(src).replace(/@import[^;]*;/g, '').trim().replace(/^:host\s*\{[^}]*\}\s*/, '')
      const first = /^([^{]+)\{([^}]*)\}/.exec(code)
      assert.ok(first, rel)
      assert.equal(first[2].trim(), 'transition: var(--cy-tr-release);', rel + ':回弹规则必须是文件第一条规则(:host 之后)')
      for (const sel of first[1].split(',')) assert.match(sel.trim(), /^(\.[\w-]+)+:not\(\.cy-pressed\)$/, rel + ' ' + sel)
    }
  }
  walkCss(ROOT)
  assert.ok(files > 100, '补规则的文件只有 ' + files + ' 个')
})

test('负控:删掉一条补上的回弹选择器,必须多数一处', () => {
  const victim = 'pages/index/index.wxss'
  const src = fs.readFileSync(path.join(ROOT, victim), 'utf8')
  const mutated = src.replace('.v2-fcard:not(.cy-pressed),', '')
  assert.notEqual(mutated, src, '负控注入点失效')
  assert.ok(survey({ [victim]: mutated }).misses.length > REAL.misses.length)
})

test('负控:宿主已有自己的 transform 过渡就不算缺口', () => {
  const victim = 'pages/index/index.wxml'
  const probe = fs.readFileSync(path.join(ROOT, victim), 'utf8') + '\n<view class="zz-probe" bindtap="a" hover-class="cy-pressed"></view>\n'
  assert.equal(survey({ [victim]: probe }).misses.length, REAL.misses.length + 1)
  const css = 'pages/index/index.wxss'
  const withRule = fs.readFileSync(path.join(ROOT, css), 'utf8') + '\n.zz-probe { transition: transform 1s; }\n'
  assert.equal(survey({ [victim]: probe, [css]: withRule }).misses.length, REAL.misses.length)
})

test('cy-btn:松手走标准弹簧;药丸容器给挤压形变 1.02×0.95;危险按钮松手不过冲', () => {
  const btn = strip(fs.readFileSync(path.join(ROOT, 'components/cy/btn/index.wxss'), 'utf8'))
  const base = /\.btn\s*\{([^}]*)\}/.exec(btn)[1]
  assert.match(base, /transition:\s*var\(--cy-tr-release\)/)
  assert.match(btn, /\.btn\.btn--press\s*\{\s*transform:\s*var\(--cy-comp-btn-press-transform, scale\(0\.97\)\);\s*\}/)
  const danger = /\.btn--danger\s*\{\s*transition:([^}]*)\}/.exec(btn)
  assert.ok(danger, '危险按钮要有自己的松手过渡')
  assert.doesNotMatch(danger[1], /spring/, '危险确认不回弹')
  const tokens = fs.readFileSync(path.join(ROOT, 'style/tokens.wxss'), 'utf8')
  assert.match(tokens, /--cy-comp-pill-btn-press:\s*scale\(1\.02, \.95\);/)
  // 每个把 cy-btn 圆角设成药丸的容器都要成对给挤压形变(cy-sheet 归另一条工作线,不在此列)
  for (const f of ['components/cy/footer-bar/index.wxss', 'components/cy/scene-sheet/index.wxss', 'subpackageJourney/style/journey.wxss',
    'pages/publish/fabu/index.wxss', 'pages/templatedetail/templatedetail.wxss']) {
    const css = fs.readFileSync(path.join(ROOT, f), 'utf8')
    const radius = (css.match(/--cy-comp-btn-radius:\s*var\(--cy-(?:radius-pill|comp-bottom-btn-radius)\)/g) || []).length
    const press = (css.match(/--cy-comp-btn-press-transform:\s*var\(--cy-comp-pill-btn-press\)/g) || []).length
    assert.ok(radius > 0 && radius === press, f + ' 药丸圆角 ' + radius + ' 处,挤压形变 ' + press + ' 处')
  }
})
