// 按 pages/play/utils 生成,只留本分包用到的部分;别手改,跑 scripts/gen-shared-copies.js --write
'use strict'
// 站点 / 站点玩法的配图兜底链(2026-11-21 业主「这个应该有图片」)。
// 168 个站点里 69 个没有 img_url,站点玩法(cms_member_template)都没有封面,
// 以前这些位置要么空着,要么是灰色人形剪影。现在统一按这条链取图,一个口径:
//   站点图 img_url → 本站所在章节的第一张图(章节 img_arr) → 路线封面(主题 imgUrl) → 深色纹理底(texture)。
// 玩法缩略图:玩法封面 → 同一条站点链。
// F07:后续站的站点图在到站前由服务端置空(imgHidden),这里自然落到章节图 / 路线封面 —— 这两张本来就在页面上公开显示,不会把站点照片提前露出来。
// 返回的 src 是原始首图;模板里再过 img.wxs 的 one() 把自有域名 http 升 https。

/** 图片字段统一成数组:逗号 / 分号分隔串、JSON 数组串、数组都认;坏数据返回空数组,不抛。 */
function parseImageList(value) {
  if (value == null) return []
  if (Array.isArray(value)) {
    return value.reduce((out, item) => out.concat(typeof item === 'string' ? splitPlain(item) : []), [])
  }
  if (typeof value !== 'string') return []
  const text = value.trim()
  if (!text) return []
  if (text.charAt(0) === '[') {
    let parsed = null
    try { parsed = JSON.parse(text) } catch (e) { parsed = null }
    if (Array.isArray(parsed)) return parseImageList(parsed)
    // 半截 JSON(如 `["a.jpg",`):剥掉括号引号后按普通分隔串取
    return splitPlain(text.replace(/[[\]"']/g, ''))
  }
  return splitPlain(text)
}
function splitPlain(text) {
  return String(text).split(/[,;]/).map((s) => s.trim()).filter((s) => s && s !== 'null' && s !== 'undefined')
}
/** 只认能直接显示的地址。media-asset:N 是作者素材引用(DB 原值,如路线 img_url='media-asset:756'),
 *  客户端解不了,放进 <image> 只会触发 binderror 再被清成空 —— 当它不存在,链往下走。 */
function isDisplayable(src) {
  return typeof src === 'string' && !!src && !/^media-asset:/i.test(src)
}
function firstImage(value) {
  return parseImageList(value).filter(isDisplayable)[0] || ''
}
/**
 * @param {{ stationImg?: any, chapterImgArr?: any, topicCover?: any }} input
 * @returns {{ src: string, source: 'station'|'chapter'|'route'|'texture' }}
 */
function resolveStationImage(input) {
  const o = input || {}
  const station = firstImage(o.stationImg)
  if (station) return { src: station, source: 'station' }
  const chapter = firstImage(o.chapterImgArr)
  if (chapter) return { src: chapter, source: 'chapter' }
  const route = firstImage(o.topicCover)
  if (route) return { src: route, source: 'route' }
  return { src: '', source: 'texture' }
}
module.exports = { parseImageList, firstImage, isDisplayable, resolveStationImage };
