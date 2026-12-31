'use strict'

// 只报渲染阶段和题型，不记录题目、答案和局号。
function trace(event, kind) {
  if (event === 'no-piece') return console.info('[quiz-render] no-piece')
  if (event === 'no-frame') return console.info('[quiz-render] no-frame')
  if (event === 'dead') return console.info('[quiz-render] dead')
  if (event === 'own-missing') return console.info('[quiz-render] own-missing')
  if (event === 'own-timeout') return console.info('[quiz-render] own-timeout')
  if (event === 'own-zero') return console.info('[quiz-render] own-zero')
  if (event === 'own-error') return console.info('[quiz-render] own-error')
  if (event === 'no-shell') return console.info('[quiz-render] no-shell')
  if (event === 'piece-timeout') return console.info('[quiz-render] piece-timeout')
  if (event === 'shell-timeout') return console.info('[quiz-render] shell-timeout')
  if (event === 'own-ok') return console.info('[quiz-render] own-ok')
  if (event !== 'up') return
  if (kind === 'choice') return console.info('[quiz-render] up choice')
  if (kind === 'choice-dot') return console.info('[quiz-render] up choice-dot')
  if (kind === 'image') return console.info('[quiz-render] up image')
  if (kind === 'story') return console.info('[quiz-render] up story')
  if (kind === 'spell') return console.info('[quiz-render] up spell')
  if (kind === 'order') return console.info('[quiz-render] up order')
  if (kind === 'match') return console.info('[quiz-render] up match')
  if (kind === 'sorting') return console.info('[quiz-render] up sorting')
  if (kind === 'table') return console.info('[quiz-render] up table')
}

// 查询本身不写组件。截止后即使微信补回旧节点，也不能再认领它。
function query(kid, selector) {
  return new Promise(resolve => {
    let timer = setTimeout(() => finish('timeout'), 750)
    function finish(reason, canvas) {
      if (timer == null) return
      clearTimeout(timer)
      timer = null
      trace('own-' + reason)
      resolve(canvas || null)
    }
    try {
      kid.createSelectorQuery().select(selector).fields({ node: true, size: true }).exec(rows => {
        const r = rows?.[0]
        if (!r?.node) finish('missing')
        else if (!(r.width > 0 && r.height > 0)) finish('zero')
        else finish('ok', r.node)
      })
    } catch (_) { finish('error') }
  })
}

function imageFault(reason) {
  if (reason === 'pending') console.warn('[q-image] pending')
  if (reason === 'missing') console.warn('[q-image] missing')
  if (reason === 'context') console.warn('[q-image] context')
  if (reason === 'init') console.warn('[q-image] init')
  if (reason === 'raf') console.warn('[q-image] raf')
  if (reason === 'upload') console.warn('[q-image] upload')
  if (reason === 'draw') console.warn('[q-image] draw')
  if (reason === 'crop') console.warn('[q-image] crop')
}

module.exports = { query, trace, imageFault }
