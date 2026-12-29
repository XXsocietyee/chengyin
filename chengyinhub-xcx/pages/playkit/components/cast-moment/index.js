// cy-cast-moment · 角色时刻(r17-L10 #15,D7=B):正文之外的脚本化消息条 / 留言卡。
// 一个组件,四种外观各一套 class(cm--stardust / paper / survival / cyber,跟 theme-look STYLES)。
// ★ 不仿系统来电:不铺满屏、不用红绿圆钮和电话图标,只是主题里的一张卡,「听」「稍后」两个文字按钮。
Component({
  properties: {
    moment: { type: Object, value: null },
  },
  observers: {
    moment(m) {
      clearTimeout(this._t);
      if (m && m.go) clearInterval(this._pet);
      if (m && m.id && m.id !== this._storyId && (m.kind === 'find' || m.kind === 'notice')) {
        clearInterval(this._pet);
        this._storyId = m.id;
        const bits = [];
        if (m.kind === 'find' && !m.reduced) {
          for (let i = 0; i < 32; i++) {
            const a = i * Math.PI / 16, r = 290 + Math.random() * 440;
            bits.push({ i, color: [m.colors.a, m.colors.ink, '#f0592b', '#3f9d86'][i % 4], /* ds-ok */
              x: Math.round(Math.cos(a) * r), y: Math.round(Math.sin(a) * r + 170) });
          }
        }
        this.setData({ entered: m.reduced, bits, sprite: '' }, () => {
          if (!this._gone && this._storyId === m.id) this.setData({ entered: true, flight: '' });
        });
        if (m.pet && typeof require.async === 'function') {
          require.async('../../../playrun/skins/assets-manifest.js').then(art => {
            if (this._gone || this._storyId !== m.id) return;
            const s = art.petArt('peng', 'cheer', 'small');
            this._cols = s.cols;
            this._frames = s.frames;
            this.setData({ sprite: s.url, x: 0, y: 0 });
          }).catch(() => {});
        }
      }
      if (m && m.show && m.kind === 'msg') this._t = setTimeout(() => this.triggerEvent('close'), 6000);   // 消息条停 6 秒
    },
  },
  detached() { this._gone = true; clearTimeout(this._t); clearInterval(this._pet); },
  methods: {
    aim() {
      const m = this.data.moment;
      if (!m || m.go || !m.target || m.reduced) return;
      const find = m.kind === 'find';
      this.createSelectorQuery().select(find ? '.got' : '.notice').boundingClientRect(r => {
        if (this._gone || !r || this._storyId !== m.id) return;
        const x = m.target.x - r.left - r.width / 2, y = m.target.y - r.top - r.height / 2;
        this.setData({ flight: 'transform:translate(' + x + 'px,' + y + 'px) ' + (find ? 'scale(.22) rotate(24deg)' : 'scale(.08)') });
      }).exec();
    },
    onCheer() {
      clearInterval(this._pet);
      if (this._gone || !this.data.moment || this.data.moment.go || this.data.moment.reduced) return;
      let i = 0;
      this._pet = setInterval(() => {
        const cols = this._cols, frames = this._frames;
        if (!cols || !frames) return;
        i = (i + 1) % frames;
        this.setData({ x: i % cols, y: Math.floor(i / cols) });
      }, 90);
    },
    onCue() { this.triggerEvent('answer', { id: this.data.moment.id }); },
    onBody() { if (this.data.moment && this.data.moment.kind === 'msg') this.triggerEvent('close'); },
    onClose() { this.triggerEvent('close'); },
    onAnswer() { this.triggerEvent('answer'); },
  },
});
