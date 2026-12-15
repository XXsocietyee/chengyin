// 同分包复用开通动效的待机段。分包未加载时由通行证页的本地钥匙占位。
const fr = require('../../reveal/frames.js')

Component({
  properties: { reduced: Boolean },
  data: { fr },
  lifetimes: {
    ready() { this.triggerEvent('ready') }
  }
})
