'use strict';
/* lead-sheet:带队局在掷骰主题里的「等待放行」「队伍集合中」。发 map(返回地图)、arrive(我到了)、start(开始行程)、back(返回键) */
Component({
  properties: {
    lead: { type: Object, value: {} },
    hold: { type: Boolean, value: false },
    look: { type: String, value: '' },
    reducedMotion: { type: Boolean, value: false },
  },
  methods: {
    onMap() { this.triggerEvent('map'); },
    onBack() { this.triggerEvent('back'); },
    onAct(e) { this.triggerEvent(e.detail.t === '我到了' ? 'arrive' : 'start'); },
  },
});
