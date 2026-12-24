'use strict'
// 测合上用的壳：一本看过的护照停在盖好章的那一页，手上有一张票，左右两张露出来的那一截也有
Component({
  properties: { look: { type: String, value: 'stardust' } }, data: { data: null },
  lifetimes: { attached() { globalThis.SHUT = this } },
  methods: {
    begin(o) { const g = getApp().globalData; if (o.near) g.enterTicket = { near: o.near, row: { cmsTopic: { name: o.data.ticket.title } } }; this.setData({ data: o.data }) },
    at() { const b = this.selectComponent('#book'), f = b && b._job && b._job.film; return { ready: !!(b && b.data.ready && f && f.idle), at: f ? f.place : null } },
    shut() { this.selectComponent('#book')._job.film.press() },
    pic() { return (getApp().globalData.walletPic || {}).path || '' },
  },
})
