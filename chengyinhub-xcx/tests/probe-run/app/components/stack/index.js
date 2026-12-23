const { openDie } = require('../../lib/kit');

const LINES = [
  '登记簿上有它。捡到的地方那一栏，有两个字叫水洇开了。',
  '你插上电，声音清楚了一点。带子断过，接的时候乱了。',
  '阁楼上有一只箱子，装着剩下的东西。她的地址应该就在里面。',
  '对岸那盏灯灭了一下，又亮了。她看见这边了。',
];

Component({
  data: { lines: LINES, hits: 0, hx: 0, hy: 0 },
  lifetimes: {
    ready() {
      const q = this.createSelectorQuery();
      q.select('#pic').fields({ node: true, size: true });
      q.select('#die').fields({ node: true, size: true });
      q.exec(([pic, die]) => {
        this.paint(pic);
        this.box = die;
        this.play = openDie(die.node, die.width, die.height, { dpr: Math.min(2, wx.getWindowInfo().pixelRatio, 1365 / die.height) });
        const at = this.play.die.at();
        this.setData({ hx: at.x - 90, hy: at.y - 90 });
      });
    },
    detached() { if (this.play) this.play.scene.free(); this.gone = true; },
  },
  methods: {
    paint({ node, width, height }) {
      const r = wx.getWindowInfo().pixelRatio;
      node.width = width * r; node.height = height * r;
      const c = node.getContext('2d');
      c.scale(r, r);
      let t = 0;
      const loop = () => {
        if (this.gone) return;
        t += 1;
        for (let y = 0; y < 10; y += 1) for (let x = 0; x < 10; x += 1) {
          c.fillStyle = (x + y + Math.floor(t / 30)) % 2 ? '#d8a552' : '#2b5a7a';
          c.fillRect(x * 30, y * 30, 30, 30);
        }
        node.requestAnimationFrame(loop);
      };
      loop();
    },
    hit() { this.setData({ hits: this.data.hits + 1 }); this.triggerEvent('hit', { n: this.data.hits }); },
    at(e) { const p = e.touches[0] || e.changedTouches[0]; return { x: p.clientX, y: p.clientY, t: e.timeStamp }; },
    down(e) {
      if (!this.play || this.rolling) return;
      const p = this.at(e);
      this.play.die.reset();
      this.play.die.grab();
      this.play.die.carry(p);
      this.path = [p];
    },
    move(e) {
      if (!this.path) return;
      const p = this.at(e);
      const o = this.path[this.path.length - 1];
      this.play.die.spin(p.x - o.x, p.y - o.y);
      this.play.die.carry(p);
      this.path = [...this.path.slice(-5), p];
    },
    async up() {
      if (!this.path) return;
      const [a] = this.path;
      const b = this.path[this.path.length - 1];
      const ms = Math.max(16, b.t - a.t);
      this.path = null;
      this.rolling = true;
      const { die } = this.play;
      die.throw([(b.x - a.x) / ms, (b.y - a.y) / ms]);
      await new Promise((r) => { setTimeout(r, 400); });
      // 试验页没有服务器，这里自己给一个数
      await die.land(1 + (Date.now() % 20));
      if (this.gone) return;
      const at = die.at();
      this.setData({ hx: at.x - 90, hy: at.y - 90 });
      this.rolling = false;
      this.triggerEvent('rolled');
    },
  },
});
