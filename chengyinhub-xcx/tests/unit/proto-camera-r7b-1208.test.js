/* proto/camera-r7b(2026-12-09 业主「拍照格式还不对,原格式是上半屏取景框」):
 * 玩家能碰到拍照任务的每一处,都只有原型 .pvpop 上半屏取景层(cy-playkit-photocheck / 拍物成卡 cy-playkit-objectcard)
 * 及其拍下后的「已拍下 · 重拍 / 提交」;故事流里最多一行链接,没有内嵌照片框、没有整屏系统相机、没有整屏预览 / 裁剪。 */
const assert = require('node:assert/strict')
const test = require('node:test')
const fs = require('node:fs')
const path = require('node:path')

const ROOT = path.join(__dirname, '../..')
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8')
const strip = (s) => s.replace(/<!--[\s\S]*?-->/g, '')

test('分发器:拍照三种(拍照审核 / 拍物成卡 / 拍照打卡)不论内嵌都只走取景层,问答屏不再接拍照档', () => {
  const w = strip(read('pages/playkit/components/playkit/index.wxml'))
  assert.match(w, /<cy-playkit-qa class="kit-piece" art="\{\{art\}\}" wx:elif="\{\{kit\.type === 'qa' && kit\.mode !== 'shot'\}\}"/)
  assert.match(w, /<cy-playkit-objectcard wx:elif="\{\{kit\.type === 'photocheck' && kit\.mode === 'CARD'\}\}"/)
  const pcs = w.split('<cy-playkit-photocheck').slice(1).map((t) => t.slice(0, t.indexOf('/>')))
  assert.equal(pcs.length, 2)
  for (const t of pcs) assert.match(t, /inline="\{\{false\}\}"/)
})

test('拍照审核组件:没有整屏取景层,没有整屏系统相机(chooseMedia 只开相册)', () => {
  const js = read('pages/playkit/components/playkit-photocheck/index.js')
  assert.doesNotMatch(strip(read('pages/playkit/components/playkit-photocheck/index.wxml')), /class="pcv/)
  const media = js.match(/sourceType: [^,]+,/g) || []
  assert.deepEqual(media, ["sourceType: ['album'],"])
  assert.doesNotMatch(js, /onFrameShutter|onFrameError|onFrameCancel|framing:/)
})

test('故事流:拍照站只放一行链接(playKit.cam),不是带封面的入口卡;点它直接开取景层', () => {
  const kitCard = require('../../pages/play/utils/story-kit-card.js')
  for (const kit of [{ type: 'photocheck' }, { type: 'photocheck', mode: 'CARD' }, { type: 'qa', mode: 'shot' }]) {
    const s = kitCard.playKitState({}, kit, true, false)
    assert.equal(s.cam, true, JSON.stringify(kit))
    assert.equal(s.card, true)
    assert.equal(s.show, true, '第一次读到就自己打开取景层')
  }
  assert.equal(kitCard.playKitState({}, { type: 'qa', mode: 'pick' }, true, false).cam, false)
  const w = read('pages/play/index.wxml')
  // 1.06 业主:「故事流里的相机是一张卡或立体物件,不是一行字」—— 卡 = 立体相机图 + 玩法名 + 站名 + 「打开相机」
  // routes16 N5:立体相机图是圣诞颂歌的美术,其它路线用插图(cy-illus)
  assert.match(w, /<view wx:if="\{\{playKit\.cam\}\}" class="chfull__game-cue" data-origin="card" catchtap="openKitStart"[^>]*><view class="chfull__camcard">[\s\S]*?<image wx:if="\{\{carol\}\}" class="chfull__camcard-art"[^>]*\/><cy-illus wx:else [^>]*\/>[\s\S]*?\{\{playKit\.cardLabel\}\}[\s\S]*?\{\{advancedPlay\.node\.name\}\}[\s\S]*?\{\{playKit\.kit\.passed \? '已完成' : '打开相机'\}\}<\/view><\/view><\/view>/)
  assert.match(read('subpackagePass/play/utils/play-stage-pops-acts.js'), /node\.done \|\| \/拍\/\.test\(kitTypeLabel\(node\)\)\) \{ this\.startStoryGame\(e\); return; \}/, '拍照站不弹「嵌入 / 全屏」开始卡')
})

test('旧版拍照题 / 站点照片凭证:开取景层(upload-direct),提交后才回调原来那条上传后的逻辑', () => {
  const w = read('pages/play/index.wxml')
  assert.match(w, /<cy-playkit-photocheck class="pk-lookhost \{\{lookClass\}\}" show="\{\{shotPick\.show\}\}" title="\{\{shotPick\.title\}\}" upload-direct bind:uploaded="onShotPickClose" bind:close="onShotPickClose" \/>/)
  assert.doesNotMatch(w, /class="gp2__photo"/, '旧版拍照题不再在面板里摆照片框')
  const js = read('pages/play/index.js')
  const photo = js.slice(js.indexOf('  photoGame() {'), js.indexOf('  submitPhoto(nodeId, pic) {'))
  const evid = js.slice(js.indexOf('  photoPlayerTaskEvidence(e) {'), js.indexOf('  reconcilePlayerChoice() {'))
  for (const s of [photo, evid]) { assert.match(s, /this\._openShotPick\(/); assert.doesNotMatch(s, /app\.chooseImage\(/) }

  const kitCard = require('../../pages/play/utils/story-kit-card.js')
  const m = kitCard.methods()
  const page = { data: {}, setData(p) { for (const k of Object.keys(p)) { if (k.includes('.')) { const [a, b] = k.split('.'); this.data[a] = Object.assign({}, this.data[a], { [b]: p[k] }) } else this.data[k] = p[k] } } }
  Object.assign(page, { _openShotPick: m._openShotPick, onShotPickClose: m.onShotPickClose })
  const got = []
  page._openShotPick('', (urls) => got.push(urls))
  assert.deepEqual(page.data.shotPick, { show: true, title: '' })   // 空标题由取景层自己写「拍一张」(pc__ttl)
  page.onShotPickClose({ type: 'close', detail: {} })
  assert.deepEqual(got, [], '关掉不回调')
  page._openShotPick('拍窗', (urls) => got.push(urls))
  page.onShotPickClose({ type: 'uploaded', detail: { urls: ['https://x/a.jpg'] } })
  assert.deepEqual(got, [['https://x/a.jpg']])
  assert.equal(page.data.shotPick.show, false)
})

test('upload-direct:提交时照原路 app.chooseImage(paths 直传、不裁剪)上传,失败留在取景层说「上传失败，请重拍」', () => {
  const p = require.resolve('../../pages/playkit/components/playkit-photocheck/index.js')
  let def
  const prev = [global.Component, global.Behavior, global.getApp]
  global.Component = (o) => { def = o }
  global.Behavior = (b) => b
  let opts, cb
  global.getApp = () => ({ chooseImage: (c, n, o) => { cb = c; opts = o } })
  delete require.cache[p]
  require(p)
  try {
    const ev = []
    const vm = { data: Object.assign({}, def.data, { uploadDirect: true, pendingPath: 'wxfile://a.jpg' }), setData(x) { Object.assign(this.data, x) }, triggerEvent: (n, d) => ev.push([n, d]) }
    Object.assign(vm, def.methods)
    vm.onShoot()
    assert.deepEqual(opts.paths, ['wxfile://a.jpg'])
    assert.equal(opts.skipCrop, true)
    assert.deepEqual(ev, [], '不抛 shoot,上传由组件走')
    opts.onUploadDone({ ok: false })
    assert.equal(vm.data.uploadFail, '上传失败，请重拍')
    assert.equal(vm.data.sending, false)
    cb(['https://x/a.jpg'])
    assert.deepEqual(ev, [['uploaded', { urls: ['https://x/a.jpg'] }]])
    vm._clearSend()
  } finally { [global.Component, global.Behavior, global.getApp] = prev }
})

test('到场拍照:官方地点挑战与漫游「开始挑战」都用同一个取景层', () => {
  const pc = strip(read('pages/play/poi-challenge/index.wxml'))
  assert.match(pc, /<cy-playkit-photocheck wx:if="\{\{step === 'photo'\}\}"[^>]*bind:shoot="onShoot" bind:close="exit" \/>/)
  assert.doesNotMatch(pc, /mode="shot"/)
  const nb = strip(read('subpackageRoam/nearby/index.wxml'))
  assert.match(nb, /<cy-playkit-photocheck show="\{\{camOpen\}\}"[^>]*bind:shoot="onSpotShot" bind:close="closeSpotCam" \/>/)
  assert.doesNotMatch(nb, /<cy-proto-cam/)
  assert.match(read('subpackageRoam/nearby/index.js'), /e\.detail\.tempFilePath \|\| e\.detail\.path/)
  for (const j of ['pages/play/poi-challenge/index.json', 'subpackageRoam/nearby/index.json', 'pages/play/index.json']) {
    const cfg = JSON.parse(read(j))
    assert.equal(cfg.usingComponents['cy-playkit-photocheck'], '/pages/playkit/components/playkit-photocheck/index', j)
    assert.equal(cfg.componentPlaceholder['cy-playkit-photocheck'], 'view', j)
  }
})

test('相册玩法的凭证照片:开同一个取景层,不再开整屏系统相机', () => {
  const js = read('pages/playkit/components/playkit-album/index.js')
  assert.doesNotMatch(js, /wx\.chooseMedia\(/)
  assert.match(js, /choosePhoto\(\) \{[\s\S]*?this\.setData\(\{ shotOpen: true \}\);/)
  assert.match(strip(read('pages/playkit/components/playkit-album/index.wxml')), /<cy-playkit-photocheck show="\{\{shotOpen\}\}" title="\{\{title\}\}" bind:shoot="onShotPicked" bind:close="onShotClose" \/>/)
})
