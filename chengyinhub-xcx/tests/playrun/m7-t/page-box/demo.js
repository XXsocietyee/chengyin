const S = require('../../../../../contract/dice-run/samples.json')
const p = (text) => ({ kind: 'text', text }), done = (name, n) => ({ kind: 'stopdone', name, nodeId: 9000 + n }), next = (name, n) => ({ kind: 'game', name, nodeId: 9000 + n })
const OPEN = [p('旧书店的架子顶上，放着一台没人来领的录音机。'), next('旧书店', 1)]
const ROAD = [done('柜台', 3), p('架子顶上轻轻响了一声，有张纸条飘下来，落在阿蓬头上。'), next('渡口', 4)]
const END = [done('窗台', 8), p('你把录音机抱到窗台上，喇叭朝着河。')]
const sc = (props, go, more) => ({ component: true, props, at: [400], proto: { go, wait: 1200, ...more } })
module.exports = { scenes: {
  '1-没拿到': sc({ run: null, paras: OPEN, lost: true }, ['start', '']),
  '2-开局': sc({ run: S['还没掷开局'], paras: OPEN, lost: true }, ['start', '']),
  '3-分点': sc({ run: S['开局赢，等分点'], paras: OPEN, lost: true }, ['start', '18'], { cast: true, wait: 3000 }),
  '4-路上': sc({ run: S['路上可以掷'], paras: ROAD, lost: true }, ['mid', '']),
  '5-重掷': sc({ run: S['路上没过，问要不要重掷'], paras: ROAD, lost: true }, ['mid', '6']),
  '6-支线': sc({ run: S['路上险胜'], paras: ROAD }, ['side', '']),
  '7-恢复': sc({ run: S['没体力了'], paras: ROAD, lost: true }, ['zero', '']),
  '8-结尾': sc({ run: S['结尾可以掷'], paras: END, lost: true }, ['end', '']),
  '9-纪念': sc({ run: S['遗憾'], paras: S['遗憾'].ending.lines.map(p), ending: true }, ['fin', '']),
} }
