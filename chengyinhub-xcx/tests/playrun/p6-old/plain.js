'use strict'
const assert = require('node:assert/strict')
const { open, sleep, KINDS } = require('../m7-q/kit')
module.exports = async function frames() {
  const cases = []
  for (const kind of Object.keys(KINDS)) {
    const w = await open({ dice: false, kinds: [kind] })
    try {
      await w.enter()
      await sleep(600)
      function frame(name) {
        assert.equal(w.page.data.dice.on, false)
        const parts = {}
        if (w.shell) {
          parts['q-shell'] = w.shell.data
          for (const [tag, child] of Object.entries(w.shell.kids)) parts[tag] = child.data
        }
        cases.push(JSON.parse(JSON.stringify([name, 'pages/play/index', w.page.data, parts])))
      }
      if (kind === 'choice') frame('station')
      await w.start(1)
      await sleep(950)
      frame(kind)
      if (kind === 'choice') {
        await w.give(kind, true)
        await w.go()
        await w.at(2)
        await sleep(600)
        frame('review')
      }
    } finally { w.close() }
  }
  return cases
}
