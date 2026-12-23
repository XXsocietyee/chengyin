// 故事页按需取这个分包的入口：require.async('../playrun/entry.js')。没开掷骰的主题不会取。
module.exports = {
  createRunApi: require('./core/run-api.js').createRunApi,
  canvasClock: require('./core/clock.js').canvasClock,
  canvasHost: require('./core/canvas-host.js'),
  visit: { open: require('./core/visit.js').open },
};
