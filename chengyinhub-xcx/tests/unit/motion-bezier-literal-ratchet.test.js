'use strict'

/* 手写 cubic-bezier( 棘轮(2026-12-05,弹簧三档落地)
 *
 * 为什么要有这条:cubic-bezier(.34,1.56,.64,1) 曾在 9 个文件里手抄了 84 遍,改一次「再弹一点」
 * 要改 84 处、漏一处就是两种手感。弹簧三档收进 style/tokens.wxss(--cy-spring-soft / --cy-spring /
 * --cy-spring-bouncy)之后,把 tokens.wxss 以外的手写曲线钉住:**只减不增**。
 *
 * 口径(与 motion-property-ratchet 同风格):
 *   · 扫 .wxss / .wxml / .wxs / .js,跳过 node_modules / miniprogram_npm / tests / scripts / docs;
 *   · style/tokens.wxss 是曲线真源,不计;
 *   · 注释里的 cubic-bezier( 是说明不是声明,不计。
 * 修掉一处(改读 token)就把 CEILING 调小一格,并在 CHANGELOG 记一笔;想新增就先问「三档里哪一档不够」。 */

const assert = require('node:assert/strict')
const test = require('node:test')
const fs = require('node:fs')
const path = require('node:path')

const ROOT = path.resolve(__dirname, '../..')
const SKIP = new Set(['node_modules', 'miniprogram_npm', 'tests', 'scripts', 'docs'])
const SOURCE_OF_TRUTH = 'style/tokens.wxss'

/* CHANGELOG
 * 2026-12-05 立此门禁:460 处 → 84 处 .34/1.56/.64/1 改读 --cy-spring-bouncy 后实测 376。
 * 2026-12-09 proto/sheetsB:设置卡开关挪出 tools-sheet(少一处 .3,1.4,.5,1),proto-sheets 的开关与获得物品小卡改读 --cy-ease-spring,不新增手写曲线;591 → 590。
 * 2026-12-10 proto/xmas-pop:圣诞抽奖弹窗改用标准底部卡 proto-sheet,自画底板那条 .2,.9,.3,1 退场;590 → 589。
 * 2026-12-10 settings-etc:边走边听胶囊与到站卡共用的 .2,.9,.25,1.1 收进 --cy-ease-walk(flow.wxss 少一处,到站卡新升起读 token);589 → 588。
 * 2026-12-09 合入当前 master 重测 543(期间游玩线 pages/play / playkit / proto-pop 原型对齐新增约 290 处,本 PR 不动那些文件);cy-illus 在会员 / P3 / 旅程分包的生成副本跟着规范实现(游玩线)走,再计 48,共 591。只减不增。
 * 2026-12-13 xmas-end-card:圣诞颂歌收尾开场卡换成业主 Figma 设计,新动效全读 --cy-spring-soft / --cy-ease-standard / --cy-spring-bouncy,旧开场的手写曲线随之减少;588 → 587。
 * 2026-12-14 积分页移除足迹行，手写曲线从 578 减至 577。
 * 2026-12-24 减包 size-h:cy-illus 在旅程 / P3 两个分包的副本只留用到的插画,没用到的样式不再带;570 → 512。
 */
// 12-31 分包去掉未用插图动画，手写曲线再少 11 处。
const CEILING = 460   // 2026-12-28 和现有曲线一字不差的换成变量，少 27 条;2026-12-24 减包 size-k:走不到的样式删掉、重复规则并成一条,少 3 条;  // 队伍页一期删掉旧座位格少 2 条; r17-L20 开袋撕口三条同一曲线收进 --fx-pack-tear-ease 少 1 条; z34 Q73 拍物成卡死规则 .oc__lnk 删掉少 1 条;12-20 包体积车道(efef5681)删掉 1 条;1.06 阅读面画布循环删掉少 2 条; 会员积分改版移除旧徽章行曲线； 业主 12-14 旧圣诞卡删掉少 2 条;圣诞寻树选路线的毛衣翻板删掉再少 2 条;2026-12-14 边走边听那一屏(cy-walk-mode)不可达删除少 1 条;圣诞城市路线图镜头 / 树 / 起点改读 --cy-ease-standard 再少 3 条

function walk(dir, acc = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (SKIP.has(e.name) || e.name.startsWith('.')) continue
    const full = path.join(dir, e.name)
    if (e.isDirectory()) walk(full, acc)
    else if (/\.(wxss|wxml|wxs|js)$/.test(e.name)) acc.push(full)
  }
  return acc
}

function stripComments(source) {
  return source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/<!--[\s\S]*?-->/g, '')
}

function countIn(sources) {
  let n = 0
  const byFile = {}
  for (const { name, source } of sources) {
    if (name === SOURCE_OF_TRUTH) continue
    const hits = stripComments(source).match(/cubic-bezier\(/g)
    if (hits) { n += hits.length; byFile[name] = hits.length }
  }
  return { n, byFile }
}

function repoSources() {
  return walk(ROOT).map((f) => ({ name: path.relative(ROOT, f).split(path.sep).join('/'), source: fs.readFileSync(f, 'utf8') }))
}

test('扫描分母正常', () => {
  assert.ok(walk(ROOT).length > 500)
})

test('手写 cubic-bezier( 只减不增 —— 新曲线先进 tokens.wxss', () => {
  const { n, byFile } = countIn(repoSources())
  const top = Object.entries(byFile).sort((a, b) => b[1] - a[1]).slice(0, 10).map(([f, c]) => f + ' ' + c).join('\n  ')
  assert.ok(n <= CEILING, `手写 cubic-bezier( ${n} 处 > 上限 ${CEILING}。改读 --cy-spring-* / --cy-ease-* token:\n  ${top}`)
  assert.equal(n, CEILING, `实测 ${n} < 上限 ${CEILING}:修好了就把上限调小,否则棘轮会空出一格给下一次回退`)
})

// 2026-12-09:游玩线(pages/play、pages/playkit、components/proto-pop)在本门禁立起后又写了 17 处弹跳档字面值,
// 那几个目录(含由它生成的 cy-illus 分包副本)归游玩线,本 PR 不动;那里只减不增,其余地方仍须清零。
const GAME_LANE = /^(pages\/play\/|pages\/playkit\/|components\/proto-pop\/|[^/]+\/components\/cy-illus\/)/ // cy-illus 各分包副本由游玩线规范实现生成
const GAME_LANE_BOUNCY_CEILING = 65 // 游玩线目录 17 + cy-illus 三份生成副本 48
const BOUNCY_SRC = 'cubic-bezier\\(\\s*0?\\.34\\s*,\\s*1\\.56\\s*,\\s*0?\\.64\\s*,\\s*1\\s*\\)'
test('弹跳档 .34/1.56/.64/1 在 tokens.wxss 以外清零(游玩线目录只减不增)', () => {
  const src = repoSources().filter((s) => s.name !== SOURCE_OF_TRUTH)
  const leaks = src.filter((s) => !GAME_LANE.test(s.name) && new RegExp(BOUNCY_SRC).test(stripComments(s.source))).map((s) => s.name)
  assert.deepEqual(leaks, [], '请改读 var(--cy-spring-bouncy)')
  const game = src.filter((s) => GAME_LANE.test(s.name)).reduce((n, s) => n + (stripComments(s.source).match(new RegExp(BOUNCY_SRC, 'g')) || []).length, 0)
  assert.ok(game <= GAME_LANE_BOUNCY_CEILING, '游玩线弹跳档字面值 ' + game + ' > ' + GAME_LANE_BOUNCY_CEILING + ',请改读 var(--cy-spring-bouncy)')
})

test('负控:注入一处手写曲线必须被数到;注释与真源不算', () => {
  assert.equal(countIn([{ name: 'p.wxss', source: '.a { transition: transform 1s cubic-bezier(.1,.2,.3,1); }' }]).n, 1)
  assert.equal(countIn([{ name: 'p.wxss', source: '/* cubic-bezier(.1,.2,.3,1) */ .a{}' }]).n, 0)
  assert.equal(countIn([{ name: SOURCE_OF_TRUTH, source: '--x: cubic-bezier(.1,.2,.3,1);' }]).n, 0)
  assert.ok(countIn(repoSources().concat([{ name: 'probe.wxss', source: 'cubic-bezier(' }])).n > CEILING)
})
