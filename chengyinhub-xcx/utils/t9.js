// 仅 memlab。每次冷启动读一次，切组后须新进程采样。
const KEY = 'cy_t9'
const modes = ['D', 'E', 'F', 'G', 'H']
let mode
function read() {
  if (!mode) {
    const v = typeof wx !== 'undefined' && wx.getStorageSync?.(KEY)
    mode = modes.includes(v) ? v : 'D'
  }
  return mode
}
function choose(page) {
  wx.showActionSheet({
    itemList: ['D 完整开场', 'E 无骰子 GL', 'F 无阿蓬帧图', 'G 无背景和地面', 'H 无提前预热', 'A / B 空白页'],
    success({ tapIndex: i }) {
      if (i === 5) return wx.showActionSheet({
        itemList: ['A Skyline', 'B WebView'],
        success: ({ tapIndex }) => wx.navigateTo({ url: tapIndex ? '/pages/t9/web' : '/pages/t9/sky' })
      })
      wx.setStorageSync(KEY, modes[i])
      mode = wx.getStorageSync(KEY)
      page.setData({ t9: mode })
      wx.showToast({ title: 'T9 ' + mode + ' 下轮冷启动', icon: 'none' })
    }
  })
}
module.exports = { read, choose, is: group => group === read() }
