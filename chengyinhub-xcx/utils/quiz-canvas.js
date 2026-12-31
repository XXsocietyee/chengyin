'use strict'

// 只报渲染阶段和题型，不记录题目、答案和局号。
function trace(event, kind) {
  console.info('[quiz-render]', event, kind)
}

// 查询本身不写组件。截止后即使微信补回旧节点，也不能再认领它。
function query(kid, selector, shell) {
  const owner = shell || kid
  const kind = shell ? shell.data.kind : selector
  const job = kid._boardJob
  return new Promise(resolve => {
    let timer = setTimeout(() => finish('timeout'), shell ? 300 : 750)
    function finish(reason, canvas) {
      if (timer == null) return
      clearTimeout(timer)
      timer = null
      if (job !== kid._boardJob) return resolve()
      trace((shell ? 'shared-' : 'own-') + reason, kind)
      resolve(canvas ? { canvas } : null)
    }
    function read() {
      if (timer == null || job !== kid._boardJob) return
      try {
        owner.createSelectorQuery().select(selector).fields({ node: true, size: true }).exec(rows => {
          const r = rows?.[0]
          if (!r?.node) finish('missing')
          else if (!(r.width > 0 && r.height > 0)) finish('zero')
          else finish('ok', r.node)
        })
      } catch (_) { finish('error') }
    }
    if (!shell && !kid.data.own) kid.setData({ own: true }, read)
    else read()
  })
}

module.exports = { query, trace }
