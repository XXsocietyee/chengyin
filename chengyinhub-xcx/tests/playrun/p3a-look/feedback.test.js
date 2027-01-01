'use strict'
const test = require('node:test')
const fs = require('node:fs')
const path = require('node:path')
const os = require('node:os')
const { run } = require('./run')

const { missed } = require('./replay')
for (const look of ['paper', 'stardust']) for (const width of [366, 320, 430]) {
  const targets = missed(look, width).map(kind => kind + '-wrong')
  if (targets.length) test(look + ' ' + width + ' 答错截图 ' + targets.join('、'), async () => {
    const out = fs.mkdtempSync(path.join(os.tmpdir(), 'p3d-wrong-'))
    await run(look, 'quiz', width, targets, { offline: true, out })
  })
}
