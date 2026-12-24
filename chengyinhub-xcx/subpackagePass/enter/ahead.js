'use strict'
// 新装的手机第一次点：故事页那半要的两个分包，票夹停好时就在后台取；点了还没齐，票夹停着等（wallet.js）。
// 图不在这儿等：票夹那半备好的时候，故事页要的图也都下来了（末世 MAPS.back 都在 MAPS.front 里，宠物是同一张）。
const RETRY = 1000   // 没取到，隔这么久自己再取一次
// 小程序按需取普通分包只有 require.async；取里头一份小的，整个分包就下来了
const PACKS = {
  play: () => require.async('../../pages/play/utils/reading-motion.js'),   // 它没到就换页，微信会盖「加载中」再黑一阵
  run: () => require.async('../../pages/playrun/entry.js'),
}
const asked = {}, here = {}

/** 取一个分包 → Promise<到了没有>。到了的、正在取的不再取，没取到的下次再问会重新取 */
function pack(name) {
  if (asked[name]) return asked[name]
  const one = () => { try { return PACKS[name]() } catch (e) { return Promise.reject(e) } }
  return (asked[name] = one().catch(() => new Promise((f) => setTimeout(f, RETRY)).then(one)).then(() => (here[name] = true), () => { asked[name] = null; return false }))
}
module.exports = { pack, has: (name) => !!here[name], RETRY }
