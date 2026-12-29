'use strict'
const fs = require('node:fs')
const path = require('node:path')
const ROOT = path.resolve(__dirname, '../..')

function knownRoutes() {
  const app = JSON.parse(fs.readFileSync(path.join(ROOT, 'app.json'), 'utf8'))
  const out = new Set(app.pages.map(p => '/' + p))
  for (const sub of app.subPackages || app.subpackages || []) {
    for (const p of sub.pages) out.add(`/${sub.root.replace(/\/$/, '')}/${p}`)
  }
  return out
}

module.exports = knownRoutes
