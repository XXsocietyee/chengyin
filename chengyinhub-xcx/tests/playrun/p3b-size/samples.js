'use strict'
// 只使用包内静帧，按清单的格数、尺寸和脚底基线铺到同尺寸样图。只验避让，不验动作内容。
const fs = require('node:fs')
const assert = require('node:assert/strict')
const { petArt, petStill } = require('../../../pages/playrun/skins/assets-manifest')
const { gridOf } = require('../../../pages/playrun/components/run-pet/clips')
const still = fs.readFileSync(require.resolve('../../../pages/playrun/components/run-pet/still/peng.webp'))
const cache = new Map()
async function samples(p, pet) {
  const images = {}
  for (const action of ['still', 'idle', 'talk', 'sad', 'cheer', 'walk', 'walkr', 'poke', 'sniff']) {
    const { w, h, url } = petArt(pet, action, 'small')
    const [cols, rows] = gridOf(action), key = [w, h, cols, rows].join('/')
    if (!cache.has(key)) cache.set(key, await p.evaluate(async ({ w, h, cols, rows, src }) => {
      const image = new Image()
      image.src = src
      await image.decode()
      const c = document.createElement('canvas')
      c.width = cols * w
      c.height = rows * h
      const x = c.getContext('2d')
      for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
        x.drawImage(image, i*w + (w-240)/2, j*h + (w === 280 ? 13 : 0), 240, 254)
      }
      return c.toDataURL('image/webp')
    }, { w, h, cols, rows, src: 'data:image/webp;base64,' + still.toString('base64') }))
    images[action === 'still' ? petStill(pet) : url] = cache.get(key)
  }
  await p.addInitScript(images => {
    const src = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, 'src')
    Object.defineProperty(HTMLImageElement.prototype, 'src', { ...src, set(v) { src.set.call(this, images[v] || v) } })
  }, images)
}

async function checkPet(p, done) {
  const result = await p.evaluate(done => {
    const canvas = document.querySelector('.rp__cv canvas,canvas.rp__cv')
    const r = canvas.getBoundingClientRect(), w = canvas.width, h = canvas.height
    const say = document.querySelector('.rp__say')?.getBoundingClientRect()
    const pixels = canvas.getContext('2d').getImageData(0,0,w,h).data
    let color = 0, covered = 0
    for (let i = 0; i < pixels.length; i += 4) {
      if (pixels[i+3] < 160 || pixels[i] < 70) continue
      color++
      const x = r.left + (i/4%w)*r.width/w, y = r.top + Math.floor(i/4/w)*r.height/h
      if (say && x >= say.left && x <= say.right && y >= say.top && y <= say.bottom || done &&
        x >= done.x && x <= done.x+done.width && y >= done.y && y <= done.y+done.height) covered++
    }
    return { color, covered }
  }, done)
  assert.ok(result.color > 100 && !result.covered, JSON.stringify(result))
}
module.exports = { samples, checkPet }
