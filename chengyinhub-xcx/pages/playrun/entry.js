// 故事页按需取这个分包的入口：require.async('../playrun/entry.js')。没开掷骰的主题不会取。
// 舞台挂载时自己取接口、时钟和触感。这里只在调用方读取对应能力时执行同包模块。
module.exports = {
  get createRunApi() { return require('./core/run-api.js').createRunApi; },
  get canvasClock() { return require('./core/clock.js').canvasClock; },
  get haptic() { return require('./core/haptic.js'); },
  diceVisit: require('./story/dice-visit.js'),
  createHost: require('./story/host.js').createHost,
  asksOf: require('./story/place.js').asksOf,
  createLook: require('./story/look.js').createLook,
  get icons() { return require('./story/icons.js').icons; },
  behind: require('./components/scene-pic/scene.js').behind,
  wallet: require('./story/wallet.js'),
  get playOf() { return require('./story/passport-play.js').playOf; },
  way: require('./story/way.js').methods,
  panelItems: require('./components/panel-items/index.js'),
  bag: (...a) => ({ ...require('./story/bag.js').methods(...a), ...require('./story/book-panel.js').methods }),
  panelRun: require('./components/panel-run/index.js'),
  reading: require('./story/reading.js'),
  voice: require('./story/voice.js'),
  quizSound: require('./story/quiz-sound.js'),
  canvasHost: require('./core/canvas-host.js'),
  visit: require('./core/visit.js'),
  // 角落里的宠物和它的顶栏要的：名字和句子、东西叫什么、地的颜色、图的地址（pages/play/utils/dice-pet.js）
  petKit: {
    pets: require('./components/run-pet/pets.js'),
    things: require('./components/run-pet-mode/lines.js'),
    get ink() { return require('./components/run-pet-mode/ink.js'); },
    tones: (look, pal) => require('./components/scene-pic/scene.js').tones(look, look === 'stardust' ? 'default' : pal),   // 星尘站在星空里，五种配色都是黑的
    art: require('./skins/assets-manifest.js'),
    paper: (id) => require('./components/run-pet-mode/art.js').src(null, 'c:' + id, 'pic'),
  },
};
