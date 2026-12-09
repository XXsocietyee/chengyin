'use strict'
/* proto/pop-geometry-1208:每张底部卡 / 居中弹窗的离边、圆角、内边距和关闭钮,钉在原型实测值上(390 宽稿,1px = 750/390 rpx)。
 * 原型数值来自 headless Chromium 里 getBoundingClientRect 的实测,表见 docs/handoff/proto-parity-1208/POP-GEOMETRY.md。
 * 允差 0.5px:rpx 取整(8px = 15.38rpx 写 15rpx)带来的误差在 0.4px 以内。 */
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('fs')
const path = require('path')

const ROOT = path.join(__dirname, '..', '..')
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8')
const PX = 390 / 750
const px = (v) => { const m = /^(-?[\d.]+)rpx$/.exec(String(v).trim()); assert.ok(m, 'not rpx: ' + v); return parseFloat(m[1]) * PX }
const near = (a, b, msg) => assert.ok(Math.abs(a - b) <= 0.5, msg + ': ' + a.toFixed(2) + 'px vs 原型 ' + b + 'px')

/** 取第一条完全匹配选择器的规则里的声明(注释先去掉) */
function rule(css, selector) {
  const src = css.replace(/\/\*[\s\S]*?\*\//g, '')
  const re = new RegExp('(^|[}\\n])\\s*' + selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*\\{([^}]*)\\}')
  const m = re.exec(src)
  assert.ok(m, 'rule not found: ' + selector)
  const out = {}
  m[2].split(';').forEach((d) => { const i = d.indexOf(':'); if (i > 0) out[d.slice(0, i).trim()] = d.slice(i + 1).trim() })
  return out
}
const split = (v) => { const out = []; let d = 0, cur = ''; for (const ch of String(v).trim()) { if (ch === '(') d++; if (ch === ')') d--; if (/\s/.test(ch) && !d) { if (cur) out.push(cur); cur = '' } else cur += ch } if (cur) out.push(cur); return out }
const box = (v) => { const p = split(v); const [t, r = t, b = t, l = r] = p; return { t, r, b, l } }

/* 原型实测(prototype/web mp.html,4 种外观) */
const PROTO = {
  sheet: { inset: 8, padX: 22, padTop: 16, padBottom: 30, x: 30, radius: { stardust: 34, survival: 34, cyber: 22, paper: 0 } },
  pop: { inset: 30, maxW: 330, pad: { t: 26, x: 24, b: 20 }, cyberPad: { t: 24, r: 22, b: 20, l: 30 }, x: { right: 12, top: 12, size: 32 } },
}

test('proto-sheet:左右下离边相等 = 原型 8px;正文左右内边距相等 = 22px;带切换的卡不另算离边', () => {
  const css = read('components/proto-pop/sheet/index.wxss')
  const sh = rule(css, '.sh')
  near(px(sh.left), PROTO.sheet.inset, '.sh left')
  assert.equal(sh.left, sh.right, '左右离边对称')
  assert.equal(sh.left, sh.bottom, '底边与两侧一致(安全区在内边距里,不在离边里)')
  const fl = rule(css, '.sh--float')
  assert.deepEqual([fl.left, fl.right, fl.bottom], [sh.left, sh.right, sh.bottom], '背包(switching)与工具卡同一离边')
  const pad = box(rule(css, '.sh__in').padding)
  near(px(pad.l), PROTO.sheet.padX, '.sh__in 左'); assert.equal(pad.l, pad.r, '正文左右对称')
  near(px(pad.t), PROTO.sheet.padTop, '.sh__in 上')
  assert.match(pad.b, /^calc\(58rpx \+ env\(safe-area-inset-bottom\)\)$/, '下内边距 30px + 安全区')
  const x = rule(css, '.sh__x'); near(px(x.width), PROTO.sheet.x, '.sh__x 30px')
  assert.match(css, /\.sh__b::-webkit-scrollbar \{ display: none; width: 0;/, '滚动条不吃右边距')
  const js = read('components/proto-pop/sheet/index.js')
  for (const [k, r] of Object.entries(PROTO.sheet.radius)) assert.match(js, new RegExp(k + ': ' + Math.round(r * 750 / 390) + '\\b'), k + ' 圆角 ' + r + 'px')
})

test('proto-pop:离边 30px(.ppw 24px + 宽 330 封顶),内边距 26/24/20,关闭钮右上 12px;城市 24 22 20 30', () => {
  const css = read('components/proto-pop/index.wxss')
  near(px(rule(css, '.ppw').padding), 24, '.ppw padding')
  const pp = rule(css, '.pp')
  near(px(pp['max-width']), PROTO.pop.maxW, '.pp max-width')
  near((390 - px(pp['max-width'])) / 2, PROTO.pop.inset, '居中后左右离边')
  const p = box(pp.padding)
  near(px(p.t), PROTO.pop.pad.t, '上'); near(px(p.l), PROTO.pop.pad.x, '左'); assert.equal(p.l, p.r, '左右对称'); near(px(p.b), PROTO.pop.pad.b, '下')
  const x = rule(css, '.pp__x')
  near(px(x.right), PROTO.pop.x.right, '× right'); near(px(x.top), PROTO.pop.x.top, '× top'); near(px(x.width), PROTO.pop.x.size, '× 32px')
  const c = box(rule(css, '.pp--cyber').padding)
  near(px(c.t), PROTO.pop.cyberPad.t, '城市上'); near(px(c.r), PROTO.pop.cyberPad.r, '城市右'); near(px(c.b), PROTO.pop.cyberPad.b, '城市下'); near(px(c.l), PROTO.pop.cyberPad.l, '城市左(让出 7px 线路色条)')
})

test('剧情全文卡:离边 8px 对称;关闭圆钮右沿落在正文右沿', () => {
  const css = read('pages/play/components/story-sheet/index.wxss')
  const p = rule(css, '.sts--look .sts__panel')
  near(px(p.left), PROTO.sheet.inset, 'left'); assert.equal(p.left, p.right); assert.equal(p.left, p.bottom)
  const nav = rule(css, '.sts__nav'); assert.equal(nav['padding-left'], nav['padding-right'], '标题行左右内边距对称')
  near(px(nav['padding-left']), PROTO.sheet.padX, '标题行内边距 22px')
  const close = rule(css, '.sts__close'), dot = rule(css, '.sts__close::before')
  const inner = (px(close.width) - px(dot.width)) / 2
  const mr = /\.sts__close \{ margin-right: (-?[\d.]+rpx); \}/.exec(css)
  assert.ok(mr, '.sts__close 往外让一截')
  near(-px(mr[1]), inner, '88rpx 点按区往外让出 (88-58)/2,圆的右沿 = 正文右沿')
  near(px(rule(css, '.sts__p').padding.split(/\s+/)[1]), PROTO.sheet.padX, '段落左右 22px,与标题同一条边')
})

test('本局结算单(这一趟):离边 8px 对称,安全区进内边距;圆角随外观', () => {
  const css = read('pages/playkit/components/chapter-flip/index.wxss')
  const s = rule(css, '.cfs__sheet')
  near(px(s.left), PROTO.sheet.inset, 'left'); assert.equal(s.left, s.right); assert.equal(s.left, s.bottom, '底边不叠安全区')
  const b = box(rule(css, '.cfs__shb').padding)
  near(px(b.l), PROTO.sheet.padX, '正文左'); assert.equal(b.l, b.r, '正文左右对称')
  assert.match(b.b, /env\(safe-area-inset-bottom\)/)
  near(px(rule(css, '.cf--v-board .cfs__sheet')['border-radius']), PROTO.sheet.radius.cyber, '城市圆角 22')
  assert.equal(rule(css, '.cf--v-brush .cfs__sheet')['border-radius'], '0', '纸本 0')
})

test('各站奖励 / 我的游玩记录与工具卡同一张原型卡,不再是离边 12.5px、圆角 24 的 cy-sheet', () => {
  const top = read('pages/play/play-topbar.wxml')
  assert.match(top, /<list-sheet wx:if="\{\{journeyRewards\.show\}\}" look="\{\{lookClass\}\}" kicker="各站奖励" title="每站完成，得一枚城印" rows="\{\{journeyRewards\.lsRows\}\}"/)
  assert.doesNotMatch(top, /<cy-sheet show="\{\{journeyRewards\.show\}\}"/)
  const tr = read('pages/play/components/cy/theme-records/index.wxml')
  const proto = tr.slice(tr.indexOf('<block wx:if="{{look}}">'), tr.indexOf('<block wx:else>'))
  assert.equal((proto.match(/<proto-sheet show=/g) || []).length, 2, '游玩页(传 look)两张卡都是原型壳')
  assert.doesNotMatch(proto, /<cy-sheet\b/)
  assert.match(read('pages/play/index.wxml'), /<cy-theme-records title="\{\{topicName\}\}" look="\{\{lookClass\}\}"/)
  const { rewardRows } = require('../../pages/play/utils/play-topbar.js')
  assert.deepEqual(rewardRows([{ name: '永嘉路', reward: '城印', state: '已领' }, { name: '', reward: '贴纸', state: '完成后可领' }]),
    [{ a: '✓', t: '永嘉路', d: '城印', r: '已领' }, { a: '2', t: '贴纸', d: '', r: '完成后可领' }])
  assert.match(read('pages/play/components/list-sheet/index.wxml'), /<text wx:if="\{\{item\.r\}\}" class="ls-r">/)
})

test('游玩记录卡的 WXML 不读 .length(视图层读不到,#148)', () => {
  assert.doesNotMatch(read('pages/play/components/cy/theme-records/index.wxml').replace(/<!--[\s\S]*?-->/g, ''), /\.length\b/)
})
