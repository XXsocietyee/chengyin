'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const root = path.resolve(__dirname, '../..')
const read = f => fs.readFileSync(path.join(root, f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')

// 各宿主单独解析。不能用 app 的同名动画替隔离组件兜底，也不能让后载的定义覆盖它。
function definitions(file, name) {
  const out = []
  const css = read(file)
  for (const [, url] of css.matchAll(/@import\s+['"]([^'"]+)['"];/g)) {
    const dir = url.startsWith('/') ? '' : path.dirname(file)
    out.push(...definitions(path.join(dir, url), name))
  }
  for (const [, key, frames] of css.matchAll(/@keyframes\s+([\w-]+)\s*(\{(?:[^{}]|\{[^{}]*\})*\})/g)) {
    if (key === name) out.push([file, frames.replace(/\s+|;(?=\s*})/g, '').replace(/from\{/g, '0%{').replace(/to\{/g, '100%{')])
  }
  return out
}

// 619c96e2f 的每个偏移、属性及使用处的时长、曲线、延迟、方向、循环和填充模式。
const groups = [
  ['cy-celebrate-fall', 'style/celebrate-fall.wxss',
    '{0%{transform:translateY(-60rpx)rotate(0);opacity:1}100%{transform:translateY(1280rpx)rotate(560deg);opacity:0}}', {
      'components/cy/celebrate': ['var(--cy-motion-celebrate) linear both'],
      'pages/play': ['linear forwards'],
    }],
  ['cy-sheet-105', 'style/sheet-105.wxss',
    '{0%{transform:translateY(105%)}100%{transform:translateY(0)}}', {
      'pages/play': ['var(--cy-motion-sheet-full-in) var(--cy-ease-standard)'],
      'pages/roam': ['.35s cubic-bezier(.22,.61,.36,1)'],
    }],
  ['cy-rise', 'style/sheet-rise.wxss',
    '{0%{transform:translateY(100%)}100%{transform:translateY(0)}}', {
      'style/components.wxss': ['var(--cy-dur) var(--cy-ease)'],
      'components/cy/date-sheet': ['var(--cy-motion-sheet-in) var(--cy-ease-standard)'],
    }],
  ['sh-down', 'style/sheet-down.wxss',
    '{0%{transform:translateY(0)}100%{transform:translateY(100%)}}', {
      'components/cy/sheet': ['var(--cy-motion-sheet-out) var(--cy-ease-standard) forwards'],
      'components/cy/date-sheet': ['var(--cy-motion-sheet-out) var(--cy-ease-standard) forwards'],
    }],
  ['cy-like-pop', 'style/like-pop.wxss',
    '{0%{transform:scale(1)}35%{transform:scale(1.32)}100%{transform:scale(1)}}', {
      'components/cy/post-card': ['400ms var(--cy-ease-spring) both', 'var(--cy-motion-spring-bouncy) var(--cy-spring-bouncy) both'],
      'pages/square/detail': ['var(--cy-motion-spring-bouncy) var(--cy-spring-bouncy) both', 'var(--cy-motion-spring-bouncy) var(--cy-spring-bouncy) both'],
    }],
  ['cy-sk', 'style/shimmer.wxss',
    '{0%{background-position:100%0}100%{background-position:-100%0}}', {
      'components/cy/skeleton': ['1.4s var(--cy-ease) infinite'],
      'subpackageB/pages/im/chat': ['1.4s var(--cy-ease) infinite', '1.4s var(--cy-ease) infinite'],
    }],
  ['cy-rise-16', 'style/rise-16.wxss',
    '{0%{opacity:0;transform:translateY(16rpx)}100%{opacity:1;transform:translateY(0)}}', {
      'pages/publish/temp': ['var(--cy-motion-slow) var(--cy-ease-out) var(--cy-motion-fast) backwards'],
      'pages/topic/pricing': ['var(--cy-motion-slow) var(--cy-ease-out) both'],
      'subpackageP3/pages/growthcenter/leaderboard': ['0.4s ease both'],
    }],
  ['cy-rise-20', 'style/rise-20.wxss',
    '{0%{opacity:0;transform:translateY(20rpx)}100%{opacity:1;transform:translateY(0)}}', {
      'pages/publish/temp': ['var(--cy-motion-slow) var(--cy-ease-out) both'],
      'pages/publish/template-intro': ['var(--cy-motion-slow) var(--cy-ease-out) var(--cy-motion-standard) both', 'var(--cy-motion-slow) var(--cy-ease-out) var(--cy-motion-slow) both'],
      'pages/roam': ['var(--cy-motion-slow) var(--cy-ease-out)', '.35s ease-out'],
    }],
  ['cy-scale-x', 'style/scale-x.wxss',
    '{0%{transform:scaleX(0)}100%{transform:scaleX(1)}}', {
      'pages/playkit/components/playkit-qa': ['.32s ease-out'],
      'pages/playkit/components/playkit-streetseq': ['.28s ease-out'],
    }],
  ['cy-spin', 'style/spin.wxss',
    '{100%{transform:rotate(360deg)}}', {
      'pages/playkit/components/playkit/craft.wxss': ['2s linear infinite'],
      'pages/playkit/components/playkit-mixer': ['16s linear infinite'],
      'pages/play': ['var(--cy-motion-spinner-cycle) linear infinite'],
      'pages/play/play-help.wxss': ['var(--cy-motion-spinner-cycle) linear infinite'],
    }],
  ['cy-fade-in', 'style/fade-in.wxss',
    '{0%{opacity:0}100%{opacity:1}}', {
      'pages/play': ['var(--cy-motion-standard) var(--cy-ease-out)', 'var(--cy-motion-sheet-full-in) var(--cy-ease-standard)', '.9s ease-in-out infinite alternate', 'var(--cy-motion-standard) var(--cy-ease-out) both', 'var(--cy-motion-standard) var(--cy-ease-out) both', 'var(--cy-motion-standard) var(--cy-ease-out)'],
      'pages/play/play-help.wxss': ['var(--cy-motion-sheet-in) var(--cy-ease-standard)'],
      'pages/play/dice-card.wxss': ['.35s ease-out both'],
    }],
  ['rs-pop', 'style/result-mark.wxss',
    '{0%{opacity:0;transform:scale(.24)}28%{opacity:1;transform:scale(1.12)}40%,100%{opacity:1;transform:scale(1)}}', {
      'components/cy/result-sheet': ['var(--cy-motion-celebrate) var(--cy-ease-out) both'],
      'pages/publishkit/components/creation-success': ['var(--cy-motion-celebrate) var(--cy-ease-out) both'],
    }],
  ['rs-spin', 'style/result-spin.wxss',
    '{0%{transform:rotate(0deg)}100%{transform:rotate(360deg)}}', {
      'components/cy/result-sheet': ['var(--cy-motion-spinner-cycle) linear infinite'],
      'components/cy/modal': ['720ms linear infinite'],
    }],
]
for (const [name, source, frames, hosts] of groups) test('共享动画逐帧与隔离范围 ' + name, () => {
  for (const [host, timing] of Object.entries(hosts)) {
    const file = host.endsWith('.wxss') ? host : host + '/index.wxss'
    const entry = ['pages/play/dice-card.wxss', 'pages/play/play-help.wxss'].includes(file) ? 'pages/play/index.wxss' : file
    assert.deepEqual(definitions(entry, name), [[source, frames]], host)
    const calls = [...read(file).matchAll(/\banimation:\s*([\w-]+)\s+([^;}]+)/g)]
    assert.deepEqual(calls.filter(m => m[1] === name).map(m => m[2].trim()), timing, host)
  }
})

// 旧起始页早已撤下。若重新接线，需要先复核动画，不能让出场状态遮住站点。
test('旧起始路线图无可达入口，不携带退役的五组动画或隐藏起点', () => {
  const { reach } = require('../../scripts/lib/package-graph').build()
  const base = 'pages/play/components/roadmap/index'
  for (const ext of ['json', 'js', 'wxml', 'wxss']) assert.equal(reach.has(base + '.' + ext), false, ext)
  const css = read(base + '.wxss')
  assert.doesNotMatch(css, /@keyframes|animation:\s*roadmap-/)
  for (const name of ['node', 'footer']) {
    const block = css.match(new RegExp('\\.roadmap__' + name + '\\s*\\{([^}]*)\\}'))
    assert.ok(block)
    assert.doesNotMatch(block[1], /opacity:\s*0|transform:\s*translateY/)
  }
})
