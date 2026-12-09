const { createDust } = require('./dust.js')

// 宿主只做两件事:量出票面与小票位的位置交进来,然后等结果。
// play() 兑现 true = 尘全部落位;false = 没播成(画布拿不到 / 中途被打断 / 页面走了),
// 宿主两种情况都直接落到终态,所以这里任何失败都不抛。
Component({
  data: { active: false },
  lifetimes: {
    detached() { this.stop() },
  },
  methods: {
    /**
     * @param {{from:{x:number,y:number,w:number,h:number}, to:{x:number,y:number,w:number,h:number}}} geo 视口坐标(px)
     * @returns {Promise<boolean>}
     */
    play(geo) {
      this.stop()
      const epoch = this._epoch = (this._epoch || 0) + 1
      return new Promise((resolve) => {
        this._resolve = resolve
        this.setData({ active: true }, () => {
          if (epoch !== this._epoch) return
          this.createSelectorQuery().select('#pm').fields({ node: true, size: true }).exec((res) => {
            const item = res && res[0]
            if (epoch !== this._epoch) return
            if (!item || !item.node || !item.width) return this._finish(false)
            const cv = this._cv = item.node
            const info = (wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync()) || {}
            // 整屏画布按 3x 开是 9 倍像素,一两秒的尘用不着;2x 已经看不出颗粒
            const dpr = Math.min(2, info.pixelRatio || 2)
            const W = item.width, H = item.height
            cv.width = Math.round(W * dpr)
            cv.height = Math.round(H * dpr)
            const ctx = cv.getContext('2d')
            ctx.scale(dpr, dpr)
            const dust = createDust({ from: geo.from, to: geo.to, width: W })
            let last = 0, headed = false
            const frame = (now) => {
              if (epoch !== this._epoch) return
              const dt = last ? now - last : 16
              last = now
              dust.step(dt)
              ctx.clearRect(0, 0, W, H)
              dust.draw(ctx)
              // 第一批尘落进小票位:宿主让小票显形
              if (!headed && dust.absorbed > 0.18) { headed = true; this.triggerEvent('head') }
              if (dust.done) return this._finish(true)
              this._raf = cv.requestAnimationFrame(frame)
            }
            this._raf = cv.requestAnimationFrame(frame)
          })
        })
      })
    },

    stop() {
      if (this._resolve) this._finish(false)
    },

    _finish(ok) {
      this._epoch = (this._epoch || 0) + 1
      if (this._cv && this._raf) this._cv.cancelAnimationFrame(this._raf)
      this._cv = null
      this._raf = 0
      const resolve = this._resolve
      this._resolve = null
      if (this.data.active) this.setData({ active: false })
      if (resolve) resolve(ok)
    },
  },
})
