'use strict'
const fs = require('node:fs')
const path = require('node:path')
const { buildPage } = require('../../../scripts/dice-shot/page')
// 路线图没有 demo.js。只在打包时给它提供入口，地图数据沿用仓库护照合成样本。
function route() {
  const dir = path.resolve(__dirname, '../../../pages/playkit/components/run-map')
  const read = fs.readFileSync
  try {
    fs.readFileSync = (file, ...args) => file === path.join(dir, 'demo.js')
      ? 'module.exports={scenes:{route:{component:true,props:{reduced:true,data:' + JSON.stringify(data()) + '}}}}'
      : read(file, ...args)
    return buildPage(dir)
  } finally { fs.readFileSync = read }
}
function data() {
  const { play } = require('../passport-samples').sample('全有')
  const stops = play.nodes.map(({ name, latitude: lat, longitude: lng }) => ({ name, lat, lng, pic: '' }))
  return { name: play.topicName, stops, art: {} }
}
module.exports = { route }
