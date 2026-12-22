'use strict'

const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('../helpers/ui-sandbox-vm.js')

const ROOT = path.resolve(__dirname, '../..')
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8')

function applyPatch(target, patch) {
  Object.entries(patch).forEach(([key, value]) => {
    const parts = key.split('.')
    let cursor = target
    for (let i = 0; i < parts.length - 1; i += 1) {
      if (cursor[parts[i]] == null) cursor[parts[i]] = {}
      cursor = cursor[parts[i]]
    }
    cursor[parts.at(-1)] = value
  })
}

function freshIdentitySync(app, storage) {
  global.getApp = () => app
  global.wx = {
    getStorageSync: (k) => (storage && Object.prototype.hasOwnProperty.call(storage, k) ? storage[k] : ''),
    setStorageSync: (k, v) => { if (storage) storage[k] = v },
    removeStorageSync: (k) => { if (storage) delete storage[k] },
  }
  delete require.cache[require.resolve('../../utils/identity-sync.js')]
  const sync = require('../../utils/identity-sync.js')
  sync._resetForTest()
  return sync
}

function loadGerenziliao(sync, storage) {
  let definition
  const requests = []
  const toasts = []
  const images = []
  const imageOptions = []
  const session = { owner: 42, token: 'tok-42', nickname: '老王', avatar: 'https://cdn.example/old-avatar.jpg' }
  const app = {
    globalData: { statusBarHeight: 20, navBarHeight: 44, avatar: session.avatar },
    getUserID: () => session.owner,
    getAuthorization: () => session.token,
    getImgUrl: (u) => u,
    setNickname(v) { session.nickname = v },
    setAvatar(v) { session.avatar = v; app.globalData.avatar = v },
    getAvatar: () => session.avatar,
    tips() {},
    chooseImage(callback, count, options) { images.push(callback); imageOptions.push(options || null) },
    sendRequest(options) { requests.push(options) },
  }
  global.getApp = () => app
  vm.runInNewContext(read('pages/gerenziliao/gerenziliao.js'), {
    getApp: () => app,
    getCurrentPages: () => [{}, {}],
    Page(v) { definition = v },
    require(req) {
      if (req === '../../utils/response-shape.js') return require('../../utils/response-shape.js')
      if (req === '../../utils/form-state.js') return require('../../utils/form-state.js')
      if (req === '../../utils/transport/safe-user-message.js') return require('../../utils/transport/safe-user-message.js')
      if (req === './nickname-check.js') return require('../../pages/gerenziliao/nickname-check.js')
      if (req === './shared/utils/profile-review.js') return require('../../pages/gerenziliao/shared/utils/profile-review.js')
      if (req === '../../utils/identity-sync.js') return sync
      if (req === './shared/utils/account-link.js') return require('../../pages/gerenziliao/shared/utils/account-link.js')
      if (req === './shared/utils/account-link-joining.js') return require('../../pages/gerenziliao/shared/utils/account-link-joining.js')
      throw new Error(`unexpected require: ${req}`)
    },
    wx: {
      getStorageSync: (k) => (Object.prototype.hasOwnProperty.call(storage, k) ? storage[k] : ''),
      setStorageSync: (k, v) => { storage[k] = v },
      removeStorageSync: (k) => { delete storage[k] },
      showToast: (o) => toasts.push(o),
      showLoading() {},
      hideLoading() {},
      navigateBack() {},
    },
    setTimeout,
    clearTimeout,
    console,
  }, { filename: 'pages/gerenziliao/gerenziliao.js' })
  const page = Object.assign({}, definition)
  page.data = JSON.parse(JSON.stringify(definition.data))
  page.setData = function (patch, cb) {
    applyPatch(this.data, patch)
    if (cb) cb()
  }
  return { page, app, session, requests, toasts, images, imageOptions }
}

test('gerenziliao.changeHeroBg: onUploadStart 立即乐观更新，成功无缝落远端不闪烁，失败完整回滚', () => {
  const storage = { 'member_hero_bg:42': 'https://cdn.example/old-bg.jpg' }
  const sync = freshIdentitySync({ globalData: {} }, storage)
  const h = loadGerenziliao(sync, storage)
  const events = []
  sync.onIdentityChange((e) => events.push(e))

  h.page.onLoad({})
  assert.match(h.page.data.heroImg, /https:\/\/cdn\.example\/old-bg\.jpg/)

  // 1) 成功路径: onUploadStart 立即显示本地裁剪图并广播，上传完成后不闪烁覆盖本地图
  h.page.changeHeroBg()
  const opts = h.imageOptions[0]
  assert.equal(typeof opts.onUploadStart, 'function')
  assert.equal(typeof opts.onUploadDone, 'function')

  opts.onUploadStart(['wxfile://crop-bg-1.jpg'])
  assert.equal(h.page.data.heroImg, 'wxfile://crop-bg-1.jpg')
  assert.equal(storage['member_hero_bg:42'], 'wxfile://crop-bg-1.jpg')
  assert.equal(events.at(-1).patch.heroBg, 'wxfile://crop-bg-1.jpg')

  assert.equal(opts.onUploadDone({ ok: true }), false)
  h.images[0](['https://cdn.example/new-bg.jpg'])
  assert.equal(storage['member_hero_bg:42'], 'https://cdn.example/new-bg.jpg')
  assert.equal(sync.latestIdentity('member').heroBg, 'https://cdn.example/new-bg.jpg')
  assert.equal(h.page.data.heroImg, 'wxfile://crop-bg-1.jpg', '本页保持本地预览图避免重下载闪烁')

  // 2) 失败路径: onUploadDone({ ok: false }) 回滚 heroImg、storage 和广播
  h.page.changeHeroBg()
  const failOpts = h.imageOptions[1]
  failOpts.onUploadStart(['wxfile://crop-bg-bad.jpg'])
  assert.equal(h.page.data.heroImg, 'wxfile://crop-bg-bad.jpg')
  assert.equal(storage['member_hero_bg:42'], 'wxfile://crop-bg-bad.jpg')

  assert.equal(failOpts.onUploadDone({ ok: false, failures: [] }), false)
  assert.equal(h.page.data.heroImg, 'wxfile://crop-bg-1.jpg')
  assert.equal(storage['member_hero_bg:42'], 'https://cdn.example/new-bg.jpg')
  assert.equal(events.at(-1).patch.heroBg, 'wxfile://crop-bg-1.jpg')
})

test('gerenziliao.uploadPic: 上传成功后立即自动持久化 /api/user/update 并广播 identitySync + app.setAvatar，且与手动保存无竞态', () => {
  const storage = {}
  const sync = freshIdentitySync({ globalData: {} }, storage)
  const h = loadGerenziliao(sync, storage)
  const events = []
  sync.onIdentityChange((e) => events.push(e))

  h.page.onLoad({})
  h.requests[0].success({ code: 200, data: { name: '老王', avatar: 'https://cdn.example/old-avatar.jpg' } })

  h.page.uploadPic()
  const opts = h.imageOptions[0]
  opts.onUploadStart(['wxfile://crop-avatar.jpg'])
  assert.equal(h.page.data.avatarSrc, 'wxfile://crop-avatar.jpg')
  assert.equal(h.page.data.avatarUploading, true)

  opts.onUploadDone({ ok: true })
  h.images[0](['https://cdn.example/new-avatar.jpg'])

  // 立即更新会话与广播，不依赖点底部保存按钮
  assert.equal(h.session.avatar, 'https://cdn.example/new-avatar.jpg')
  assert.equal(sync.latestIdentity('member').avatar, 'https://cdn.example/new-avatar.jpg')
  assert.equal(events.at(-1).patch.avatar, 'https://cdn.example/new-avatar.jpg')
  assert.equal(h.page.data.avatarSrc, 'wxfile://crop-avatar.jpg', '本页保持本地预览不闪烁')

  const updates = h.requests.filter((r) => r.url === '/api/user/update')
  assert.equal(updates.length, 1)
  assert.deepEqual(JSON.parse(updates[0].data), { avatar: 'https://cdn.example/new-avatar.jpg' })

  // 竞态防护: 自动保存还在途时用户点击底部保存，旧自动保存失败回包不应弹误导 toast
  const autoSaveReq = updates[0]
  h.page.saveInfo()
  autoSaveReq.fail()
  assert.equal(h.toasts.length, 0, '手动保存接管后，旧自动保存失败回调静默忽略')
})

test('cy-profile: 乐观换背景 + onIdentityChanged/syncIdentityFromGlobal 同步头像与本人帖文 + 迟到 /api/user/info 不倒灌旧头像', async () => {
  const storage = { 'member_hero_bg:42': 'https://cdn.example/old-bg.jpg' }
  let compDef
  const reqHandlers = []
  const images = []
  const imageOptions = []
  const app = {
    globalData: { statusBarHeight: 20, navBarHeight: 44, features: {}, avatar: 'https://cdn.example/old-avatar.jpg' },
    getUserID: () => 42,
    getUserRole: () => 'member',
    getUserType: () => 1,
    getAuthorization: () => 'tok-42',
    getImgUrl: (u) => u,
    getAvatar: () => app.globalData.avatar,
    setAvatar: (v) => { app.globalData.avatar = v },
    setNickname: () => {},
    setUserRole: () => {},
    canUseCommunity: () => true,
    getPageSize: () => 10,
    chooseImage(cb, count, opts) { images.push(cb); imageOptions.push(opts || null) },
    sendRequest(opts) { reqHandlers.push(opts) },
  }
  const sync = freshIdentitySync(app, storage)

  const profilePath = path.join(ROOT, 'subpackageMember/components/cy/profile/index.js')
  const profileDir = path.dirname(profilePath)
  vm.runInNewContext(fs.readFileSync(profilePath, 'utf8'), {
    getApp: () => app,
    Component(def) { compDef = def },
    require(req) {
      if (req === '../../../../utils/identity-sync.js') return sync
      if (req === '../../../../utils/community-post-api.js') {
        return {
          createClient: () => ({
            request(opts) { reqHandlers.push(opts) },
          }),
        }
      }
      return require(path.resolve(profileDir, req))
    },
    wx: {
      getStorageSync: (k) => (Object.prototype.hasOwnProperty.call(storage, k) ? storage[k] : ''),
      setStorageSync: (k, v) => { storage[k] = v },
      removeStorageSync: (k) => { delete storage[k] },
      showToast() {},
      showLoading() {},
      hideLoading() {},
      hideTabBar() {},
    },
    setTimeout,
    clearTimeout,
    console,
  }, { filename: 'subpackageMember/components/cy/profile/index.js' })

  const inst = Object.assign({}, compDef.methods)
  inst.data = JSON.parse(JSON.stringify(compDef.data))
  inst.data.isSelf = true
  inst.data.isMerchantView = false
  inst.data.userId = '42'
  inst.data.heroImg = 'https://cdn.example/old-bg.jpg'
  inst.data.list = [{ id: 1, memberId: 42, memberAvatar: 'https://cdn.example/old-avatar.jpg', memberNickname: '老王' }]
  inst.data.clubPostList = [{ id: 2, memberId: 42, memberAvatar: 'https://cdn.example/old-avatar.jpg', memberNickname: '老王' }]
  inst._profileAttached = true
  inst._profileHidden = false
  inst.setData = function (patch, cb) {
    applyPatch(this.data, patch)
    if (cb) cb()
  }
  inst.closeMoreMenu = () => {}

  // 1) onChangeHeroBg 乐观预览 + 失败回滚
  inst.onChangeHeroBg()
  imageOptions[0].onUploadStart(['wxfile://profile-bg-1.jpg'])
  assert.equal(inst.data.heroImg, 'wxfile://profile-bg-1.jpg')
  assert.equal(storage['member_hero_bg:42'], 'wxfile://profile-bg-1.jpg')
  imageOptions[0].onUploadDone({ ok: false })
  assert.equal(inst.data.heroImg, 'https://cdn.example/old-bg.jpg')
  assert.equal(storage['member_hero_bg:42'], 'https://cdn.example/old-bg.jpg')

  // 2) onChangeHeroBg 成功不闪烁
  inst.onChangeHeroBg()
  imageOptions[1].onUploadStart(['wxfile://profile-bg-2.jpg'])
  assert.equal(inst.data.heroImg, 'wxfile://profile-bg-2.jpg')
  imageOptions[1].onUploadDone({ ok: true })
  images[1](['https://cdn.example/new-bg.jpg'])
  assert.equal(storage['member_hero_bg:42'], 'https://cdn.example/new-bg.jpg')
  assert.equal(inst.data.heroImg, 'wxfile://profile-bg-2.jpg')
  // loadBanner 不把本机预览图顶回远端
  inst.loadBanner()
  assert.equal(inst.data.heroImg, 'wxfile://profile-bg-2.jpg')

  // 3) onIdentityChanged 更新头像 + 本人社区帖/俱乐部帖
  const off = sync.onIdentityChange(inst.onIdentityChanged.bind(inst))
  sync.publishIdentity('member', { avatar: 'https://cdn.example/fresh-avatar.jpg', nickname: '新昵称' })
  assert.match(inst.data._avatarSrc, /^https:\/\/cdn\.example\/fresh-avatar\.jpg\?_v=\d+$/)
  assert.equal(inst.data.list[0].memberAvatar, inst.data._avatarSrc)
  assert.equal(inst.data.list[0].memberNickname, '新昵称')
  assert.equal(inst.data.clubPostList[0].memberAvatar, inst.data._avatarSrc)
  assert.equal(inst.data.clubPostList[0].memberNickname, '新昵称')
  off()

  // 4) 迟到 /api/user/info 返回旧头像时，不能倒灌覆盖最新头像
  const p = inst.loadUserData()
  const userReq = reqHandlers.find((r) => r.url === '/api/user/info')
  assert.ok(userReq)
  userReq.success({ code: 200, data: { avatar: 'https://cdn.example/stale-avatar.jpg', nickname: '旧昵称' } })
  await p
  assert.equal(inst.data.userInfo.avatar, 'https://cdn.example/fresh-avatar.jpg')
  assert.equal(inst.data.userInfo.nickname, '新昵称')
})

test('index / roam / talent: 源码合同验证 onIdentityChange 订阅、退订与防旧接口倒灌', () => {
  const indexJs = read('pages/index/index.js')
  assert.match(indexJs, /identitySync\.onIdentityChange\(/)
  assert.match(indexJs, /const effectiveAvatarRaw = \(latestMember && latestMember\.avatar\) \|\| res\.data\.avatar;/)

  const roamJs = read('pages/roam/index.js')
  assert.match(roamJs, /this\._offIdentity = identitySync\.onIdentityChange\(/)
  assert.match(roamJs, /if \(this\._offIdentity\) \{ this\._offIdentity\(\); this\._offIdentity = null; \}/)

  const talentJs = read('pages/talent/list/index.js')
  assert.match(talentJs, /this\._offIdentity = identitySync\.onIdentityChange\(/)
  assert.match(talentJs, /_applyFreshSelfIdentityToRows\(/)
  assert.match(talentJs, /_syncOwnFeedIdentity\(/)

  const clubJs = read('pages/club/detail/index.js')
  assert.match(clubJs, /lazyIdentitySync/)
  assert.match(clubJs, /_syncOwnPostsIdentity\(/)
})
