// 故事页按需取这个分包的入口：require.async('../playrun/entry.js')。没开掷骰的主题不会取。
module.exports = {
  createRunApi: require('./core/run-api.js').createRunApi,
  canvasClock: require('./core/clock.js').canvasClock,
  haptic: require('./core/haptic.js'),
  createHost: require('./story/host.js').createHost,
  createBackdrop: require('./story/backdrop.js').createBackdrop,
  canvasHost: require('./core/canvas-host.js'),
  visit: require('./core/visit.js'),
};
