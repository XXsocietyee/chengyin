// i18n dictionary for namespace 'theme-records' (contract: docs/cloud-1209/mp-i18n-contract.md).
// Server content is not here; it arrives localized from the backend when lang=en.
const { register } = require('../../../utils/i18n.js')

const NS = 'theme-records'

register(NS, {
  zh: {
    myPlayHistory: "我的游玩记录",
    playing: "游玩中",
    noPlayHistory: "还没有游玩记录",
    loadingPlayHistory: "正在加载游玩记录",
    reload: "重新加载",
    seeMore: "查看更多",
    result: "本局结果",
    scene: "场景",
    endingsFound: "已发现的结局",
    nextScene: "下次场景：",
    loadingResult: "正在加载本局结果",
    reloadResult: "重新加载本局结果",
    gameReport: "本局战报",
    playAgain: "再玩一次",
    viewNewGame: "查看新一局"
  },
  en: {
    myPlayHistory: "My play history",
    playing: "Playing",
    noPlayHistory: "No play history yet",
    loadingPlayHistory: "Loading play history",
    reload: "Reload",
    seeMore: "See more",
    result: "Result",
    scene: "Scene",
    endingsFound: "Endings found",
    nextScene: "Next scene: ",
    loadingResult: "Loading result",
    reloadResult: "Reload result",
    gameReport: "Game report",
    playAgain: "Play again",
    viewNewGame: "View new game"
  }
})

module.exports = NS
