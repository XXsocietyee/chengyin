'use strict'

const test = require('node:test')
const assert = require('node:assert/strict')
const path = require('node:path')
const { createEnv } = require('../playrun/pet/lib/host')
const { walk, text } = require('../playrun/pet/lib/wxml')

const root = path.resolve(__dirname, '../..')
const hasClass = (node, name) => String(node.at?.class || '').split(/\s+/).includes(name)

test('C01 四套外观的文字题只在行李牌内读到一次，回看仍保留题干', () => {
  for (const look of ['stardust', 'paper', 'survival', 'cyber']) {
    for (const inline of [false, true]) {
      const env = createEnv({ root })
      const title = look.repeat(12)
      const qa = env.make('pages/playkit/components/playkit-qa/index', {
        show: true, mode: 'type', inline, art: 'crafted ' + look, title, lead: title,
      })
      const check = () => {
        const tags = qa.find(n => hasClass(n, 'tag'))
        assert.equal(tags.length, 1)
        assert.equal(qa.text().split(title).length, 2)
        assert.ok(text(tags[0]).includes(title))
        walk(qa.tree, (node, parents) => {
          if (node.text === title) {
            assert.ok(parents.includes(tags[0]))
            assert.ok(parents.every(p => String(p.at?.['aria-hidden']) !== 'true'))
          }
        })
      }
      check()
      qa.props({ attempts: 1 })
      check()
      qa.props({ passed: true, finished: true })
      check()
      qa.destroy()
    }
  }
})

test('C01 保留不同的引子，旧版和非打字题仍用原题干', () => {
  const env = createEnv({ root })
  for (const [mode, art] of [['type', 'crafted paper'], ['type', ''], ['pick', '']]) {
    const title = mode.repeat(3)
    const lead = mode.toUpperCase()
    const qa = env.make('pages/playkit/components/playkit-qa/index', { show: true, mode, art, title, lead })
    assert.equal(qa.text().split(lead).length, 2)
    assert.equal(qa.find(n => hasClass(n, 'qa__q') && text(n) === title).length, art ? 0 : 1)
    assert.equal(qa.find(n => hasClass(n, 'tag')).length, art ? 1 : 0)
    qa.destroy()
  }
})
