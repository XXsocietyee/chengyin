/* 拍物成卡那一屏的状态:只桩微信 API,方法走真的。
 * ① 卡只在判过那一次回包里有,之后任何回读都不带 —— 信息卡一旦出来,不许被下一次会话视图清掉;
 * ② 回看一段已经判过、但手里没有卡(回读过)的:只说「这张过了」,不能又打开相机让人重拍;
 * ③ 减弱动态效果:不转菊花。 */
const assert = require('node:assert/strict')
const test = require('node:test')

const PATH = require.resolve('../../pages/playkit/components/playkit-objectcard/index.js')
let definition
{
  const prev = global.Component
  global.Component = (o) => { definition = o }
  global.wx = global.wx || {}
  delete require.cache[PATH]
  require(PATH)
  global.Component = prev
}

function make(props) {
  const inst = {
    data: Object.assign(JSON.parse(JSON.stringify(definition.data)),
      { show: true, tries: 0, passed: false, flagged: false, degraded: false, fallback: 'retake', lastReason: '',
        card: null, place: '', photoFailSeq: 0 }, props || {}),
    setData(u, cb) { Object.assign(this.data, u); if (cb) cb() },
    triggerEvent() {},
    createSelectorQuery() { throw new Error('no canvas in unit test') },
    _timers: [],
  }
  Object.assign(inst, definition.methods)
  return inst
}
const CARD = { title: '半个牛油果', category: '食物饮料', cutoutUrl: 'https://c/x.png', sourceUrl: 'https://c/p.jpg', frames: ['https://c/p.jpg'] }

test('★信息卡出来之后,下一次会话视图不带卡也不许把它清掉', () => {
  const oc = make({ passed: true, card: CARD })
  oc._showInfo(true)
  assert.equal(oc.data.cardView, CARD)
  oc.data.card = null                     // 回读 / 下一次会话视图:没有 objectCard
  oc._maybeResult()
  assert.equal(oc.data.cardView, CARD, '信息卡被清空了，玩家眼前的名称/分类一下子没了')
  assert.equal(oc.data.phase, 'info')
  oc._timers.forEach(clearTimeout)
})

test('★回看已判过但手里没卡的一段:只说这张过了,不重开相机', () => {
  const oc = make({ passed: true, card: null })
  oc._enter()
  assert.equal(oc.data.phase, 'note')
  assert.equal(oc.data.head, '这张过了')
})

test('减弱动态效果:处理中不转菊花(不起定时器)', () => {
  const oc = make({ reducedMotion: true })
  oc._startSpin()
  const started = !!oc._spinTimer
  oc._stopSpin()
  assert.equal(started, false, '减弱动态效果下还在转')
})

test('★预览里按快门:不开相机、不抛 shoot、不进处理中 —— 预览没有会话,进了就干等 45 秒', () => {
  const prevWx = global.wx
  let cameraUsed = false
  global.wx = Object.assign({}, prevWx, {
    createCameraContext() { cameraUsed = true; return { takePhoto() {} } },
    chooseMedia() { cameraUsed = true },
    showToast() {},
  })
  try {
    const events = []
    const oc = make({ preview: true })
    oc.triggerEvent = (name) => events.push(name)
    oc._openCam()
    oc.onShutter()
    oc.onAlbum()
    assert.equal(cameraUsed, false, '预览里真去拍了')
    assert.deepEqual(events, [], '预览里抛了 shoot')
    assert.equal(oc.data.phase, 'cam')
  } finally {
    global.wx = prevWx
  }
})

/* review-1221 K-P1-2 / K-P2-9:没过那一屏说还能重拍几次;英文 / 过长的模型理由换成写好的一句;兜底放行标题不说「机会用完了」 */
function judged(props, after) {
  const oc = make(Object.assign({ maxTries: 3 }, props))
  oc.data.phase = 'proc'
  oc._before = { tries: 0, passed: false, flagged: false, degraded: false, card: null }
  Object.assign(oc.data, after)
  oc._maybeResult()
  return oc
}

test('★没过:理由 + 还能重拍 N 次(maxTries 由分发器 max-tries 传进来)', () => {
  const oc = judged({}, { tries: 1, lastReason: '画面里没有看到门牌' })
  assert.equal(oc.data.phase, 'retry')
  assert.equal(oc.data.head, '还差一点，再拍一张')
  assert.equal(oc.data.sub, '画面里没有看到门牌 · 还能重拍 2 次')
  const noMax = judged({ maxTries: 0 }, { tries: 1, lastReason: '画面里没有看到门牌' })
  assert.equal(noMax.data.sub, '画面里没有看到门牌', '不知道总次数就不说')
  const wxml = require('node:fs').readFileSync(require.resolve('../../pages/playkit/components/playkit/index.wxml'), 'utf8')
  assert.match(wxml, /<cy-playkit-objectcard [^>]*max-tries="\{\{kit\.maxTries\}\}"/)
})

test('★模型理由是英文或太长:换成写好的一句;位置类中文理由照原样', () => {
  const { PHOTO_REASON_FALLBACK } = require('../../pages/playkit/utils/photo-reason.js')
  assert.equal(judged({}, { tries: 1, lastReason: 'The image does not show a plaque.' }).data.sub, PHOTO_REASON_FALLBACK + ' · 还能重拍 2 次')
  assert.equal(judged({}, { tries: 1, lastReason: '画'.repeat(41) }).data.sub, PHOTO_REASON_FALLBACK + ' · 还能重拍 2 次')
  const loc = judged({}, { tries: 1, lastReason: '需要打开定位' })
  assert.equal(loc.data.head, '需要打开定位')
})

test('★次数用完兜底放行:标题「这张先收下了」;不放行才说「机会用完了」', () => {
  assert.equal(judged({ fallback: 'pass' }, { tries: 3, flagged: true, passed: true }).data.head, '这张先收下了')
  const no = judged({ fallback: 'retake' }, { tries: 3, flagged: true })
  assert.deepEqual([no.data.head, no.data.sub], ['机会用完了', ''])
})
