// 第十二轮 k10-immersive:一局戴耳机走完的声音状态机与作者编辑器上挡路的几处。
// 行为测试直接跑 pages/play/index.js 的真实方法(与 c06-state-and-exit-contract 同一套最小宿主)。
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')

const ROOT = path.join(__dirname, '../..')
const read = rel => fs.readFileSync(path.join(ROOT, rel), 'utf8')

function audioFactory(list) {
  return () => {
    const handlers = {}
    const ctx = {
      src: '', loop: false, volume: 1, paused: true, plays: 0, stops: 0, destroyed: false,
      play() { this.plays += 1; this.paused = false; (handlers.play || []).forEach(f => f()) },
      pause() { this.paused = true; (handlers.pause || []).forEach(f => f()) },
      stop() { this.stops += 1; this.paused = true; (handlers.stop || []).forEach(f => f()) },
      destroy() { this.destroyed = true },
      emit(name) { (handlers[name] || []).forEach(f => f()) },
      end() { this.paused = true; (handlers.ended || []).forEach(f => f()) },
    }
    ;['Play', 'Pause', 'Stop', 'Ended', 'Error', 'Waiting', 'Canplay'].forEach((n) => {
      ctx['on' + n] = (f) => { (handlers[n.toLowerCase()] = handlers[n.toLowerCase()] || []).push(f) }
    })
    list.push(ctx)
    return ctx
  }
}

function loadPlay() {
  const requests = []
  const audios = []
  global.getApp = () => ({
    globalData: { user_id: 9, statusBarHeight: 20, navBarHeight: 44, features: {} },
    isDevEnv: () => false, getUserID: () => 9, getAvatar: () => '',
    sendRequest: (options) => { requests.push(options) },
  })
  const storage = new Map()
  global.wx = {
    getStorageSync: key => (storage.has(key) ? storage.get(key) : ''), setStorageSync(key, value) { storage.set(key, value) },
    getWindowInfo: () => ({ statusBarHeight: 20, windowWidth: 375, screenHeight: 812, safeArea: { bottom: 800 } }),
    getSystemInfoSync: () => ({ statusBarHeight: 20, windowWidth: 375, screenHeight: 812, safeArea: { bottom: 800 } }),
    getMenuButtonBoundingClientRect: () => ({ left: 300 }),
    showLoading() {}, hideLoading() {}, showToast() {}, setKeepScreenOn() {},
    createInnerAudioContext: audioFactory(audios),
    createSelectorQuery: () => ({ select: () => ({ boundingClientRect: () => ({ exec() {} }) }) }),
  }
  let config = null
  global.Page = (cfg) => { config = cfg }
  const abs = path.join(ROOT, 'pages/play/index.js')
  const src = fs.readFileSync(abs, 'utf8')
  const dir = path.dirname(abs)
  const localRequire = (id) => require(id.startsWith('.') ? path.resolve(dir, id) : id)
  new Function('Page', 'getApp', 'wx', 'require', 'module', 'exports', src)(global.Page, global.getApp, global.wx, localRequire, { exports: {} }, {})
  const page = Object.assign({}, config, { data: JSON.parse(JSON.stringify(config.data)) })
  page.setData = (patch, cb) => {
    Object.keys(patch || {}).forEach((key) => {
      const parts = key.split('.'); let o = page.data
      for (let i = 0; i < parts.length - 1; i++) { o[parts[i]] = o[parts[i]] || {}; o = o[parts[i]] }
      o[parts[parts.length - 1]] = patch[key]
    })
    if (cb) cb()
  }
  return { page, audios, requests }
}

test('站点配乐:同一首只是重签名(Expires/Signature 变了)不从头再放', (t) => {
  // AUDIT-SYSTEM:底乐照原型 walk.js ambience 2.5s 淡入、0.8s 淡出后才停 —— 断言音量 / 销毁前先把时钟拨过淡变
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const { page, audios } = loadPlay()
  page._syncStationBgm({ audioUrl: 'https://chengyin-oss.oss-cn-shanghai.aliyuncs.com/upload/a.mp3?Expires=1&Signature=x' })
  assert.equal(audios.length, 1)
  assert.equal(audios[0].plays, 1)
  page._syncStationBgm({ audioUrl: 'https://chengyin-oss.oss-cn-shanghai.aliyuncs.com/upload/a.mp3?Expires=2&Signature=y' })
  assert.equal(audios.length, 1, '换签名不能新建播放器')
  assert.equal(audios[0].stops, 0, '原来那首不能被停掉重来')
  page._syncStationBgm({ audioUrl: 'https://chengyin-oss.oss-cn-shanghai.aliyuncs.com/upload/b.mp3?Expires=3' })
  assert.equal(audios.length, 2, '真换了一首才换')
  t.mock.timers.tick(1000)
  assert.equal(audios[0].destroyed, true)
  page._stopStationBgm()
})

test('旁白讲话时配乐压低,讲完抬回;两路旁白交替时不被先停的那路提前抬回', (t) => {
  // AUDIT-SYSTEM:底乐照原型 walk.js ambience 2.5s 淡入、0.8s 淡出后才停 —— 断言音量 / 销毁前先把时钟拨过淡变
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const { page, audios } = loadPlay()
  page._syncStationBgm({ audioUrl: 'https://x.test/upload/bgm.mp3' })
  const bgm = audios[0]
  assert.equal(bgm.volume, 0, '从 0 起播')
  t.mock.timers.tick(2600)
  assert.equal(bgm.volume, 0.35)
  // AUDIT-SYSTEM:业主 12-09 照原型 walk.js 压低 .55 → .3(×0.545)、0.4s 斜坡 —— station .35 → .191
  page._duckBgm('guide', true)
  t.mock.timers.tick(450)
  assert.equal(bgm.volume, 0.191)
  page._duckBgm('chap', true)
  page._duckBgm('guide', false)
  t.mock.timers.tick(450)
  assert.equal(bgm.volume, 0.191, '还有一路在讲')
  page._duckBgm('chap', false)
  t.mock.timers.tick(450)
  assert.equal(bgm.volume, 0.35)
  // 旁白讲着时才起的配乐,一上来就是压低的音量
  page._stopStationBgm()
  page._duckBgm('guide', true)
  page._syncStationBgm({ audioUrl: 'https://x.test/upload/bgm2.mp3' })
  t.mock.timers.tick(2600)
  assert.equal(audios[audios.length - 1].volume, 0.191)
  page._duckBgm('guide', false)
  page._stopStationBgm()
})

test('章节旁白每章自动只播一次:故事流重铺不再从头重放;声音钮手动重听照常', () => {
  const { page, audios } = loadPlay()
  page.data.chapter = { id: 7, audioUrl: 'https://x.test/upload/narr.mp3?Expires=1' }
  page.playChapterAudio(true)
  const guide = audios[0]
  assert.equal(guide.plays, 1)
  guide.end()
  page.data.chapter = { id: 7, audioUrl: 'https://x.test/upload/narr.mp3?Expires=2' }
  page.playChapterAudio(true)
  assert.equal(guide.plays, 1, '同一章同一段旁白,重铺不再自动播')
  page.playChapterAudio()
  assert.equal(guide.plays, 2, '玩家点声音钮仍可重听')
  page.data.chapter = { id: 8, audioUrl: 'https://x.test/upload/narr2.mp3' }
  page.playChapterAudio(true)
  assert.equal(guide.plays, 3, '下一章照常自动播')
})

test('站点语音讲解:这一站任务打开时自动讲一次;已完成的站 / 没配音频不讲;旁白播放器共用(顶掉章节旁白)', () => {
  const { page, audios } = loadPlay()
  // 2026-12-04:#44(412b3d39)起旁白默认关(narrationOn:false / sound-prefs voiceOn 只认存过的 true);本例前提是玩家开着旁白(按账号存过 play.voiceOn.9=true)
  wx.setStorageSync('play.voiceOn.9', true)
  page.data.themeBgmOn = true
  page.data.chapter = { id: 1, audioUrl: 'https://x.test/upload/chapter.mp3' }
  page.playChapterAudio(true)
  page._autoStationVoice({ nodeId: 5, audio: 'https://x.test/upload/station.mp3', done: false })
  assert.equal(audios.length, 1, '与章节旁白共用一个播放器')
  assert.match(audios[0].src, /station\.mp3$/)
  assert.equal(page.data.audioNodeId, 5)
  const plays = audios[0].plays
  page._autoStationVoice({ nodeId: 5, audio: 'https://x.test/upload/station.mp3', done: false })
  assert.equal(audios[0].plays, plays, '同一站只自动讲一次')
  page._autoStationVoice({ nodeId: 6, audio: 'https://x.test/upload/s6.mp3', done: true })
  page._autoStationVoice({ nodeId: 7, audio: '', done: false })
  assert.equal(audios[0].plays, plays)
})

test('相机 / 扫码回来(onHide 已把加载代次 +1)仍认这一站的任务页,照片和码不再被当成过期结果丢掉', () => {
  const { page } = loadPlay()
  page._playOwner = page._playMember()
  page._playLoginContext = page._capturePlayLoginContext()
  page.data.screen = 'gamePlay'
  page.data.game = { nodeId: 3 }
  const context = page._legacyGameContext()
  page._playLoadEpoch = (page._playLoadEpoch || 0) + 1   // onHide
  assert.equal(page._isLegacyGameCurrent(context), false, '原判据:一切后台就失效(这正是丢照片的原因)')
  assert.equal(page._isLegacyGameReturn(context), true)
  page.data.screen = ''
  assert.equal(page._isLegacyGameReturn(context), false, '任务页已关:回来的结果不落')
  page.data.screen = 'gamePlay'
  page.data.game = { nodeId: 3 }
  assert.equal(page._isLegacyGameReturn(context), false, '换了一局任务也不落')
  const js = read('pages/play/index.js')
  const photo = js.slice(js.indexOf('  photoGame() {'), js.indexOf('  submitPhoto(nodeId, pic) {'))
  // camera-r7b:拍照题改开上半屏取景层(_openShotPick),回调照旧先认这一站
  assert.match(photo, /this\._openShotPick\(g\.photoDesc, function \(urls\) \{\n\s+if \(picked \|\| !that\._isLegacyGameReturn\(context\)\) return;/)
  const scan = js.slice(js.indexOf('  scanGame() {'), js.indexOf('  photoGame() {'))
  assert.equal((scan.match(/_isLegacyGameReturn\(context\)/g) || []).length, 2)
})

test('回前台续上 onHide 时在响的那几路(站点配乐 / 旁白),不再只硬拉主题配乐', () => {
  const js = read('pages/play/index.js')
  const show = js.slice(js.indexOf('  onShow() {'), js.indexOf('  queueStartGame(node)'))
  assert.match(show, /audioSession\.resumeAll\(\);/)
  assert.doesNotMatch(show, /this\._themeBgm\.play\(\)/)
  const audioSession = require('../../pages/play/utils/audio-session.js').createAudioSession({})
  const make = () => ({ paused: false, plays: 0, pause() { this.paused = true }, play() { this.plays += 1; this.paused = false } })
  const station = audioSession.register(make(), { kind: 'ambient' })
  const theme = audioSession.register(Object.assign(make(), { paused: true }), { kind: 'ambient' })
  audioSession.pauseAll()
  audioSession.resumeAll()
  assert.equal(station.plays, 1, '站点配乐续上')
  assert.equal(theme.plays, 0, '被站点配乐让开的主题配乐不被顶上来')
})

test('通关后结局章(含结尾音乐)要播:局已结束时服务端把结局章放在 story.chapter', async () => {
  const { page, requests } = loadPlay()
  page._playOwner = page._playMember()
  page._playLoginContext = page._capturePlayLoginContext()
  page.data.topicId = 990017
  page.data.activityId = 9
  let played = null
  page._playEndingChapter = (chapter) => { played = chapter }
  page._loadLifeEnding(() => {})
  const req = requests[requests.length - 1]
  assert.match(req.url, /journey\/ending/)
  req.success({ code: 200, data: { title: '尾声', code: 'ending1', story: { chapter: { id: 89, name: '尾声', blocks: [{ type: 'text', content: '雨停了。' }], audioUrl: 'https://x.test/upload/end.mp3' } } } })
  await new Promise(resolve => setImmediate(resolve))
  assert.ok(played, '归档结果里的结局章也要当故事流播')
  assert.equal(played.audioUrl, 'https://x.test/upload/end.mp3')
})

test('弹层玩法的配乐交给本页唯一的站点配乐通道', (t) => {
  // AUDIT-SYSTEM:底乐照原型 walk.js ambience 2.5s 淡入、0.8s 淡出后才停 —— 断言音量 / 销毁前先把时钟拨过淡变
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const wxml = read('pages/play/index.wxml')
  assert.match(wxml, /bind:actionfail="onAdvancedActionFail" bind:bgm="onAdvancedBgm" \/>/)
  const { page, audios } = loadPlay()
  page.data.advancedPlay = { show: true, node: { nodeId: 1 } }
  page.onAdvancedBgm({ detail: { music: { audioUrl: 'https://x.test/upload/panel.mp3', loop: true } } })
  assert.equal(audios.length, 1)
  t.mock.timers.tick(2600)
  assert.equal(audios[0].volume, 0.35, '跟页面配乐同一音量档,不是 1.0')
  page.data.themeBgmOn = false
  page.toggleSound()   // 开 → 关以外的分支也覆盖到:先确认关时会停
  page.onAdvancedBgm({ detail: { music: null } })
  t.mock.timers.tick(1000)
  assert.equal(audios[0].destroyed, true)
})

test('作者编辑器:结局章与序章一样不要求节点', () => {
  const policy = require('../../pages/publish/utils/publish/pro-editor-policy.js')
  assert.equal(policy.chapterHasRequiredNodes({ productType: 1 }, { name: '尾声', nodes: [], ending: { fallback: true, kind: 'fallback' } }), true)
  assert.equal(policy.chapterHasRequiredNodes({ productType: 1 }, { name: '序章', nodes: [], opening: true }), true)
  assert.equal(policy.chapterHasRequiredNodes({ productType: 1 }, { name: '第1章', nodes: [] }), false)
})

test('作者编辑器:玩法规则每一步的输入框不随内容换 key(否则每打一个字就重建、键盘收起)', () => {
  const wxml = read('pages/publish/temp/index.wxml')
  assert.match(wxml, /<view class="cg-step" wx:for="\{\{ ruleSteps \}\}" wx:key="index" wx:for-index="si">/)
  assert.doesNotMatch(wxml, /wx:for="\{\{ ruleSteps \}\}" wx:key="\*this"/)
})

test('作者编辑器:还没保存的站点开「到达与引导」不再是一层空白', () => {
  const wxml = read('pages/publish/fabu/runtime-structure-editor.wxml')
  assert.match(wxml, /<block wx:elif="\{\{structureEditor\.kind === 'quests' && !structureEditor\.quest\}\}">\n\s+<cy-inline-error kind="error" wx:if="\{\{structureError\}\}" title="\{\{structureError\}\}" \/>/)
  const js = read('pages/publish/fabu/theme-runtime-structure.js')
  assert.match(js, /先点「完成」保存这个节点，再设置到达与引导/)
})

test('作者编辑器:玩法草稿没有封面时也有占位卡,选中有描边可见', () => {
  const wxml = read('pages/publish/fabu/index.wxml')
  // l-editor(2026-11-10):模板选择改成列表行;选中行有底色 + 勾。
  // AUDIT-1122 L03-177:没封面占位格只属于永远为空的「玩法草稿」栏,随该栏删除
  assert.doesNotMatch(wxml, /storyDraftList|pk-row__pic--blank/)
  assert.match(read('pages/publish/fabu/index.wxss'), /\.pk-row\.is-on \{ background:/)
  const tempWxml = read('pages/publish/temp/index.wxml')
  assert.match(tempWxml, /<view class="cg-audio-name">\{\{formData\.audioFileName\|\|'导览音频'\}\}<\/view>/, '文件名本身带扩展名,不再叠一个 .mp3')
})

test('拍照扫码玩法做完沿可信收尾，通用局回任务结算，不再打开旧凭证页', async () => {
  for (const config of [{qa:{enabled:true,mode:'SHOT'}},{scan:{enabled:true}}]) for (const generic of [false,true]) {
    const {page} = loadPlay(); let arrived=0, legacy=0, refreshed=0;
    page._playOwner=9; page._playLoadEpoch=1; page._isPlayAccountCurrent=()=>true;
    page._boundPlayOwner=()=>9; page._sessionKey=()=> 'run'; page._advancedGameComponent=()=>null;
    page._hasGenericProofFlow=()=>generic; page._routeState=null;
    page.onArriveTap=()=>arrived++; page.startGame=()=>legacy++; page.refreshThemeBackpack=()=>refreshed++;
    page.data.advancedPlay={show:true,node:{nodeId:12,vm:2,advancedConfig:config}};
    await page.onAdvancedReady({detail:{nodeId:12}});
    assert.equal(legacy,0); assert.equal(arrived,generic?0:1); assert.equal(refreshed,generic?1:0);
  }
});

// 2026-12-14 业主「最好能后台播放」:旁白改走微信后台音频(悬浮窗 / 锁屏可控),后台只留这一路;
// 音乐(InnerAudioContext)没有悬浮窗,活跃一局切后台也停,回前台 resumeAll 续上。语音讲解(_audio)照 D-77 继续放。
test('活跃一局切后台:音乐停、回前台续上,语音讲解继续;离开或已结束时都暂停', () => {
  const {page,audios}=loadPlay();
  for (const name of ['_flushAnswerRight','suspendOrientLifecycle','_stopTopbar','_stopThemePoll','_stopZeroHpTimer','_stopStoryDust','_clearPackTimers','_stopShopNpcVoice','_stopLeadPoll','_pauseSessionClock','_persistRunSession']) page[name]=()=>{};
  page._syncStationBgm({audioUrl:'https://x.test/upload/loop.mp3'});
  const music=audios[0]; page.initAudio(); page._audio.play();
  page._runStarted=true; page.onHide();
  assert.equal(music.paused,true,'2026-12-14:音乐不在后台单独放'); assert.equal(music.obeyMuteSwitch,true,'F06:背景音乐跟随静音键'); assert.equal(page._audio.obeyMuteSwitch,false,'旁白不跟随静音键');
  assert.equal(page._audio.paused,false);
  require('../../pages/play/utils/audio-session.js').resumeAll(); assert.equal(music.paused,false,'回前台续上切后台前在放的音乐');
  page._runStarted=false; page.onHide(); assert.equal(music.paused,true); assert.equal(page._audio.paused,true);
  page.destroyAudio(); page._stopStationBgm();
});

// ---- 第十三轮 m3-media-network:弱网 / 失败的媒体不能卡住一局 ----
test('m3:语音出错不把原生 errMsg 弹给玩家;面板仍留「点此重试」', () => {
  const src = read('pages/play/index.js')
  assert.ok(!/const msg = \(err && err\.errMsg\)/.test(src), '不再取原生 errMsg 当提示')
  assert.ok(/audioError: msg \}\);\s*\/\/ z23:不弹 toast/.test(src))   // routes16 z23:旁白 / 结局章静默,面板「点此重试」照旧
})

test('m3:配乐出错最多重试两次(3s/8s),重试用同一个播放器,之后才收掉', () => {
  const timers = []
  const realSet = global.setTimeout
  global.setTimeout = (f, ms) => { timers.push({ f, ms }); return timers.length }
  try {
    const { page, audios } = loadPlay()
    page._syncStationBgm({ audioUrl: 'https://x.test/upload/bgm.mp3' })
    const bgm = audios[0]
    assert.equal(bgm.plays, 1)
    // AUDIT-SYSTEM:淡入的逐步定时器也进了这个队列,按时长挑出重试那一个
    const retry = (ms) => timers.filter((x) => x.ms === ms).pop()
    page._retryBgm(bgm, '_stationBgm', () => page._stopStationBgm())
    assert.ok(retry(3000))
    retry(3000).f()
    assert.equal(bgm.plays, 2, '第一次重试重新播')
    page._retryBgm(bgm, '_stationBgm', () => page._stopStationBgm())
    assert.ok(retry(8000))
    retry(8000).f()
    assert.equal(bgm.plays, 3)
    page._retryBgm(bgm, '_stationBgm', () => page._stopStationBgm())
    timers.filter((x) => x.ms <= 800).forEach((x) => x.f())   // 淡出走完才 destroy
    assert.equal(bgm.destroyed, true, '第三次出错才放弃')
    assert.equal(page._stationBgm, null)
  } finally { global.setTimeout = realSet }
})

test('m3:下一站语音只在 wifi/4g/5g 下预热一首,且不进音频会话', () => {
  const { page, audios } = loadPlay()
  let net = 'wifi'
  global.wx.getNetworkType = (o) => o.success({ networkType: net })
  page.data.nodes = [
    { nodeId: 1, audio: 'https://x.test/a.mp3', done: false },
    { nodeId: 2, audio: 'https://x.test/b.mp3', done: false },
    { nodeId: 3, audio: 'https://x.test/c.mp3', done: false },
  ]
  page._preloadNextStationAudio(page.data.nodes[0])
  assert.equal(audios.length, 1)
  assert.equal(audios[0].src, 'https://x.test/b.mp3')
  assert.equal(audios[0].volume, 0)
  assert.equal(audios[0].plays, 0, '只预热,不播')
  page._preloadNextStationAudio(page.data.nodes[0])
  assert.equal(audios.length, 1, '同一站只预热一次')
  net = '3g'
  page._preloadNextStationAudio(page.data.nodes[1])
  assert.equal(audios.length, 1, '弱网不预热')
})


test('慢旁白在play前显示加载,canplay不冒充已开始播放,play才清加载', () => {
  const { page, audios } = loadPlay();
  page.initAudio(); const audio = audios[0]; audio.play = () => {};
  page.data.chapter = { id: 90, audioUrl: '/profile/slow-narration.mp3' };
  page.playChapterAudio(true);
  assert.equal(page.data.audioNodeId, 'chapter'); assert.equal(page.data.audioLoading, true);
  audio.emit('canplay'); assert.equal(page.data.audioLoading, true);
  audio.emit('play'); assert.equal(page.data.audioLoading, false); assert.equal(page.data.audioPlaying, true);
});

test('销毁后的旧旁白和换局前的回调不覆盖当前音频状态', () => {
  const { page, audios } = loadPlay();
  page.initAudio(); const old = audios[0]; old.emit('play');
  page.destroyAudio(); assert.equal(page._duckSources.has('guide'), false, '销毁不能依赖已失效的异步stop事件清旁白压低');
  page.initAudio();
  page.setData({ audioNodeId: 'chapter', audioLoading: true, audioPlaying: false, audioError: '' });
  old.emit('play'); old.emit('error'); old.emit('canplay');
  assert.equal(page.data.audioLoading, true); assert.equal(page.data.audioError, '');
  page.data.topicId = 88; audios[1].emit('play');
  assert.equal(page.data.audioPlaying, false);
  page.initAudio(); assert.equal(audios.length, 3, '新局取得自己的播放器回调');
});

// ---- 2026-11-25 业主:声音只两个开关 —— 旁白(人声)/ 背景音乐(音乐),互不牵连 ----
test('音频关:站点语音讲解不自动讲;开着时章节配乐片段与站点语音照常', () => {
  // 业主 12-13:旁白与音乐合成一个「音频」开关,页面只存 themeBgmOn —— 关了站点语音讲解不出声
  const { page, audios } = loadPlay()
  page.data.themeBgmOn = false
  page._autoStationVoice({ nodeId: 5, audio: 'https://x.test/upload/station.mp3', done: false })
  assert.equal(audios.length, 0, '音频关 = 站点语音讲解不出声')
  page.data.themeBgmOn = true
  page.data.chapter = { id: 1, audioUrl: 'https://x.test/upload/chapter.mp3' }
  page.playChapterAudio(true)
  assert.equal(audios.length, 1)
  assert.equal(audios[0].plays, 1, '音频开:章节配乐片段照常自动播')
  page._autoStationVoice({ nodeId: 6, audio: 'https://x.test/upload/station.mp3', done: false })
  assert.match(audios[0].src, /station\.mp3$/, '开着旁白时站点语音讲解照常自动讲')
})

test('背景音乐关:章节配乐片段不自动播,点声音钮仍可听', () => {
  const { page, audios } = loadPlay()
  page.data.themeBgmOn = false
  page.data.chapter = { id: 1, audioUrl: 'https://x.test/upload/chapter.mp3' }
  page.playChapterAudio(true)
  assert.equal(audios.length, 0)
  page.playChapterAudio()
  assert.equal(audios[0].plays, 1)
})

test('一个「音频」开关按账号写进本机(play.audioOn.<账号>),旁白与音乐同开同关;旧的音乐关首次播种为关', () => {
  const { page } = loadPlay()
  wx.setStorageSync('play.narrationOn', false)
  page._soundMember = undefined
  page._syncSoundPrefs()
  assert.equal(page.data.themeBgmOn, false, '旧旁白关(管的是配乐片段)→ 音频关')
  assert.equal('narrationOn' in page.data, false, '页面只存一个 themeBgmOn(旁白与音乐同值,死数据字段门禁)')
  const saved = []
  const realSet = wx.setStorageSync
  wx.setStorageSync = (key, value) => { saved.push([key, value]); realSet(key, value) }
  page.toggleSound()
  assert.equal(page.data.themeBgmOn, true)
  page.toggleSound()
  assert.deepEqual(saved, [['play.audioOn.9', true], ['play.audioOn.9', false]])
  const js = read('pages/play/index.js')
  const load = js.slice(js.indexOf('  onLoad(options) {'), js.indexOf('  onLoad(options) {') + 2600)
  assert.match(load, /const sound = soundPrefs\.read\(this\._soundMember\);[\s\S]{0,1200}themeBgmOn: sound\.musicOn,/)
  const wxml = read('pages/play/index.wxml')
  assert.match(wxml, /<view class="drow">[\s\S]{0,300}catchtap="toggleSound" aria-role="switch" aria-checked="\{\{themeBgmOn\}\}" aria-label="音频"/, '一个声音开关在设置抽屉里')
})

test('关「音频」:正在讲的站点语音与章节配乐片段都停下', () => {
  const { page } = loadPlay()
  wx.setStorageSync('play.audioOn.9', true)   // 前提:这个账号开着音频
  page.data.themeBgmOn = true
  page.data.nodes = [{ nodeId: 5 }]
  page._autoStationVoice({ nodeId: 5, audio: 'https://x.test/upload/s.mp3', done: false })
  page.data.audioPlaying = true
  page.toggleSound()
  assert.equal(page._audio.paused, true, '站点语音停下')
  page.toggleSound()
  page.data.chapter = { id: 2, audioUrl: 'https://x.test/upload/n.mp3' }
  page.playChapterAudio(true)
  page.data.audioPlaying = true
  page.toggleSound()
  assert.equal(page._audio.paused, true, '章节配乐片段也停下')
})

function narrate(page, audios) {
  const n = page._narration()
  n.reveal([{ key: 'c1|a', url: 'https://x.test/upload/v.m4a' }])
  return audios[audios.length - 1]
}

test('圣诞颂歌只播预混配音：开章、站点、暂停、切后台及重开音频不另起配乐', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const { page, audios } = loadPlay()
  page.data.carol = true
  page.data.chapterFull = true
  page.data.chapter = { id: 1, audioUrl: 'https://x.test/upload/clip.mp3' }
  page._topicAudioUrl = 'https://x.test/upload/theme.mp3'
  page._startThemeBgm()
  page.playChapterAudio(true)
  const voice = narrate(page, audios)
  page._syncStationBgm({ audioUrl: 'https://x.test/upload/station.mp3' })
  page.data.advancedPlay = { show: true }
  page.onAdvancedBgm({ detail: { music: { audioUrl: page._topicAudioUrl } } })
  t.mock.timers.tick(3000)
  assert.deepEqual(audios.map(a => a.src), ['https://x.test/upload/v.m4a'])
  page.onWalkVoice()
  page._walkingSync = { count: () => 1, update: () => ({ id: 'turn', audioUrl: 'https://x.test/upload/cue.mp3' }) }
  page._onWalkingLocation({})
  page._startThemeBgm()
  page._syncStationBgm({ audioUrl: 'https://x.test/upload/station.mp3' })
  t.mock.timers.tick(3000)
  assert.ok(audios.every(a => a.paused))
  page._runStarted = true
  page.onHide()
  page.onShow()
  assert.equal(page._storyNarration.held(), 'c1|a')
  assert.equal(voice.paused, true)
  page.onWalkVoice()
  assert.equal(voice.plays, 2)
  assert.equal(voice.paused, false)
  page.toggleSound()
  page.toggleSound()
  assert.equal(voice.paused, true)
  assert.equal(audios.length, 1)
  page._storyNarration.destroy()
})

test('圣诞颂歌使用微信后台播放器：锁屏暂停后回前台不抢播，继续仍是同一段', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const { page, audios } = loadPlay()
  const mgr = audioFactory([])()
  let src = ''
  Object.defineProperty(mgr, 'src', { get: () => src, set(v) { src = v; mgr.play() } })
  wx.getBackgroundAudioManager = () => mgr
  page.data.carol = true
  page.data.chapterFull = true
  page._runStarted = true
  page._topicAudioUrl = 'https://x.test/upload/theme.mp3'
  page._startThemeBgm()
  narrate(page, audios)
  page.onHide()
  assert.equal(mgr.paused, false)
  mgr.pause()
  page.onShow()
  assert.equal(mgr.paused, true)
  page.onWalkVoice()
  assert.equal(mgr.plays, 2)
  page.onWalkVoice()
  assert.equal(page._storyNarration.held(), 'c1|a')
  page.onWalkVoice()
  assert.equal(mgr.plays, 3)
  assert.match(mgr.src, /v\.m4a$/)
  assert.equal(audios.length, 0)
  page._storyNarration.destroy()
})

test('旁白 + 音乐都开:配音念时主题配乐与章节配乐片段压低音量(不暂停),念完抬回', () => {
  const { page, audios } = loadPlay()
  // 2026-12-04:#44(412b3d39)起旁白默认关(narrationOn:false / sound-prefs voiceOn 只认存过的 true);本例前提是玩家开着旁白(按账号存过 play.voiceOn.9=true)
  wx.setStorageSync('play.voiceOn.9', true)
  page.data.themeBgmOn = true
  page._topicAudioUrl = 'https://x.test/upload/theme.mp3'
  page._startThemeBgm()
  const theme = audios[0]
  page.data.chapter = { id: 2, audioUrl: 'https://x.test/upload/clip.mp3' }
  page.playChapterAudio(true)
  page.data.audioPlaying = true
  const clip = page._audio
  assert.equal(clip.volume, 1)
  const voice = narrate(page, audios)
  assert.equal(voice.plays, 1, '配音照常念')
  assert.equal(clip.paused, false, '章节配乐片段不暂停')
  assert.equal(theme.paused, false, '主题配乐不暂停')
  assert.ok(clip.volume < 1, '章节配乐片段压低')
  assert.ok(theme.volume < 0.25, '主题配乐压低')
  voice.end()
  assert.equal(clip.volume, 1, '念完抬回')
  assert.equal(page._duckSources.has('storyVoice'), false)
  assert.equal(clip.paused, false)
})

test('背景音乐关 + 旁白开:配音照样单独念', () => {
  const { page, audios } = loadPlay()
  // 2026-12-04:#44(412b3d39)起旁白默认关(narrationOn:false / sound-prefs voiceOn 只认存过的 true);本例前提是玩家开着旁白(按账号存过 play.voiceOn.9=true)
  wx.setStorageSync('play.voiceOn.9', true)
  page.data.themeBgmOn = true
  page.data.themeBgmOn = false
  page._topicAudioUrl = 'https://x.test/upload/theme.mp3'
  page._startThemeBgm()
  assert.equal(audios.length, 0, '音乐关 = 不起主题配乐')
  const voice = narrate(page, audios)
  assert.equal(voice.plays, 1)
  assert.match(voice.src, /v\.m4a$/)
})

test('旁白关:配音不念,音乐不被压低', (t) => {
  // AUDIT-SYSTEM:底乐照原型 walk.js ambience 2.5s 淡入、0.8s 淡出后才停 —— 断言音量 / 销毁前先把时钟拨过淡变
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const { page, audios } = loadPlay()
  page._topicAudioUrl = 'https://x.test/upload/theme.mp3'
  page._startThemeBgm()
  page.data.themeBgmOn = false
  page._soundMember = page._playMember()
  const n = page._narration()
  assert.equal(n.reveal([{ key: 'c1|a', url: 'https://x.test/upload/v.m4a' }]), false)
  assert.equal(audios.length, 1, '没建配音播放器')
  t.mock.timers.tick(2600)
  assert.equal(audios[0].volume, 0.25, '主题配乐保持原音量')
  assert.equal(audios[0].paused, false)
})

test('F06:店铺分身语音回复不自动播放,气泡上点「播放」才出声,再点停止', () => {
  const { page, audios } = loadPlay()
  page.data.shopNpc = Object.assign({}, page.data.shopNpc, { show: true, msgs: [] })
  page._stopThinkBeat = () => {}
  page._pushShopNpcReply('示例站点的回答', undefined, 'https://x.test/upload/reply.mp3')
  assert.equal(audios.length, 0, '回复到了不自动出声')
  assert.equal(page.data.shopNpc.msgs[0].audioUrl, 'https://x.test/upload/reply.mp3')
  page.toggleNpcVoice({ currentTarget: { dataset: { idx: 0 } } })
  assert.equal(audios.length, 1)
  assert.equal(audios[0].plays, 1)
  assert.equal(page.data.shopNpc.voiceId, page.data.shopNpc.msgs[0].id)
  page.toggleNpcVoice({ currentTarget: { dataset: { idx: 0 } } })
  assert.equal(audios[0].destroyed, true)
  assert.equal(page.data.shopNpc.voiceId, 0)
  page._pushShopNpcReply('没有语音的一条', undefined, undefined)
  page.toggleNpcVoice({ currentTarget: { dataset: { idx: 1 } } })
  assert.equal(audios.length, 1, '没语音的那条点了不建播放器')
  const wxml = read('pages/play/index.wxml')
  assert.match(wxml, /wx:if="\{\{item\.audioUrl\}\}" bindtap="toggleNpcVoice" data-idx="\{\{index\}\}"/)
})
