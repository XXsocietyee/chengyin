const { wait, within, openDie, rollMany, meter, loadImage, openPet, petArt } = require('./kit');
const { frames, line } = require('./stats');

const FONT = require('./font.js');
const PETS = ['peng', 'douya', 'gudu', 'mashu', 'mian'];
const dprOf = (h, want) => Math.min(want, 1365 / h);
const avg = (l) => (l.length ? Math.round((l.reduce((a, b) => a + b, 0) / l.length) * 10) / 10 : 0);

// 每一项：{ id, name, run(host) → 一行结果 }。host = { W, H, dpr, mount(types) → 画布们, unmount(), say(字) }
const suite = [
  {
    id: 'gl', name: '显卡',
    async run(h) {
      const [c] = await h.mount(['gl']);
      const gl = c.getContext('webgl');
      if (!gl) return '拿不到 WebGL';
      const info = gl.getExtension('WEBGL_debug_renderer_info');
      return [
        `求导扩展 ${gl.getExtension('OES_standard_derivatives') ? '有' : '没有'}`,
        `最大贴图 ${gl.getParameter(gl.MAX_TEXTURE_SIZE)}`,
        `精度 ${gl.getShaderPrecisionFormat(gl.FRAGMENT_SHADER, gl.HIGH_FLOAT).precision}`,
        info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : '显卡名拿不到',
      ].join('，');
    },
  },
  {
    id: 'size', name: '画布能多大',
    async run(h) {
      const out = [];
      for (const n of [1024, 1365, 1366, 2048]) {
        let two = '不行';
        let three = '不行';
        try {
          const [a] = await h.mount(['2d']);
          a.width = n; a.height = n;
          const x = a.getContext('2d');
          x.fillStyle = '#f00';
          x.fillRect(0, 0, n, n);
          if (x.getImageData(n - 2, n - 2, 1, 1).data[0] > 200) two = '行';
        } catch (e) { two = `不行(${e.message || e.errMsg})`; }
        try {
          const [b] = await h.mount(['gl']);
          b.width = n; b.height = n;
          const gl = b.getContext('webgl', { preserveDrawingBuffer: true });
          gl.viewport(0, 0, n, n);
          gl.clearColor(1, 0, 0, 1);
          gl.clear(gl.COLOR_BUFFER_BIT);
          const px = new Uint8Array(4);
          gl.readPixels(n - 2, n - 2, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
          if (px[0] > 200) three = gl.drawingBufferWidth === n ? '行' : `被缩成 ${gl.drawingBufferWidth}`;
        } catch (e) { three = `不行(${e.message || e.errMsg})`; }
        out.push(`${n}：二维${two}、WebGL ${three}`);
      }
      return out.join('；');
    },
  },
  ...[[2, 20], [1, 6]].map(([want, times]) => ({
    id: `die${want}`, name: want === 2 ? '骰子单独滚 20 次' : '骰子降清晰度滚 6 次', sec: want === 2 ? 90 : 40,
    async run(h) {
      const [c] = await h.mount(['gl']);
      const m = meter(c);
      const d = openDie(c, h.W, h.H, { dpr: dprOf(h.H, Math.min(want, h.dpr)) });
      await wait(900);
      const first = frames(m.cut());
      d.cost.splice(0);
      await rollMany(d.die, times);
      const s = frames(m.stop());
      const cpu = avg(d.cost);
      const size = `${c.width}×${c.height}`;
      d.scene.free();
      return `${line(s)}；每帧脚本 ${cpu} 毫秒；画布 ${size}；刚打开最慢 ${first.worst} 毫秒`;
    },
  })),
  {
    id: 'both', name: '骰子和宠物两块画布，滚 20 次', sec: 100,
    async run(h) {
      const [a, b] = await h.mount(['2d', 'gl']);
      const art = petArt('peng', 'idle');
      const img = await loadImage(a, art.url);
      const r = dprOf(h.H, h.dpr);
      const p = openPet(a, h.W, h.H, r, img, art);
      const m = meter(b);
      const d = openDie(b, h.W, h.H, { dpr: dprOf(h.H, Math.min(2, h.dpr)) });
      await wait(900);
      m.cut();
      await rollMany(d.die, 20);
      const s = frames(m.stop());
      p.stop();
      d.scene.free();
      return `${line(s)}；两块都是 ${a.width}×${a.height} 上下`;
    },
  },
  {
    id: 'open', name: '进出十次', sec: 70,
    async run(h) {
      let warn = 0;
      let lost = 0;
      const onWarn = () => { warn += 1; };
      wx.onMemoryWarning(onWarn);
      const each = [];
      for (let i = 0; i < 10; i += 1) {
        h.say(`第 ${i + 1} 次`);
        const t = Date.now();
        const [c] = await h.mount(['gl']);
        const m = meter(c);
        const d = openDie(c, h.W, h.H, { dpr: dprOf(h.H, Math.min(2, h.dpr)), onLost: () => { lost += 1; } });
        const ready = Date.now() - t;
        await rollMany(d.die, 1);
        const s = frames(m.stop());
        each.push({ fps: s.fps, ready });
        d.scene.free();
        await h.unmount();
        await wait(250);
      }
      wx.offMemoryWarning(onWarn);
      return `帧数 ${each.map((e) => e.fps).join(' ')}；打开用时 ${each.map((e) => e.ready).join(' ')} 毫秒；内存警告 ${warn} 次；画布丢 ${lost} 次`;
    },
  },
  ...PETS.map((pet) => ({
    id: `pet-${pet}`, name: `宠物 ${pet}`, sec: 55,
    async run(h) {
      let warn = 0;
      const onWarn = () => { warn += 1; };
      wx.onMemoryWarning(onWarn);
      const [c] = await h.mount(['2d']);
      const out = [];
      for (const act of ['idle', 'walk']) {
        const art = petArt(pet, act);
        const t = Date.now();
        const img = await loadImage(c, art.url);
        const ms = Date.now() - t;
        const p = openPet(c, h.W, h.H, dprOf(h.H, h.dpr), img, art);
        // 最右一格在 2048 以外：画得出来，说明大图没被砍
        const x = p.ctx;
        x.clearRect(0, 0, 60, 60);
        x.drawImage(img, 7 * art.w, 0, art.w, art.h, 0, 0, 60, 60);
        const seen = x.getImageData(0, 0, 60, 60).data.filter((v, i) => i % 4 === 3 && v > 100).length > 180;
        const m = meter(c);
        await wait(6000);
        out.push(`${act} ${img.width}×${img.height} ${seen ? '画得出' : '画不出'}，下载 ${ms} 毫秒，${frames(m.stop()).fps} 帧`);
        p.stop();
      }
      wx.offMemoryWarning(onWarn);
      return `${out.join('；')}；内存警告 ${warn} 次`;
    },
  })),
  {
    id: 'font', name: '手写体',
    async run(h) {
      const loaded = await within(new Promise((resolve) => {
        wx.loadFontFace({
          family: 'ProbeHand', source: `url("${FONT}")`, global: true, scopes: ['webview', 'native', 'skyline'],
          success: () => resolve('加载成功'), fail: (e) => resolve(`加载失败 ${e.errMsg}`),
        });
      }), 15000);
      const [c] = await h.mount(['2d']);
      const x = c.getContext('2d');
      const ink = (family) => {
        c.width = 300; c.height = 80;
        x.font = `48px ${family}`;
        x.fillText('等她来拿', 10, 56);
        return Array.from(x.getImageData(0, 0, 300, 80).data).filter((v, i) => i % 4 === 3 && v > 128).length;
      };
      const a = ink('ProbeHand, sans-serif');
      const b = ink('sans-serif');
      return `${loaded}；画布里${a !== b ? '用上了' : '没用上'}（${a} 对 ${b}）；普通文字在下一屏看`;
    },
  },
  {
    id: 'pkg', name: '分包按需取', sec: 45,
    async run(h) {
      const once = async () => {
        const t = Date.now();
        await within(require.async('../pkg/entry.js'), 20000);
        return Date.now() - t;
      };
      const first = await once();
      const again = await once();
      const t = Date.now();
      await within(h.showBox(), 20000);
      return `第一次 ${first} 毫秒，第二次 ${again} 毫秒，组件换上去 ${Date.now() - t} 毫秒`;
    },
  },
  {
    id: 'shake', name: '倾斜和摇晃',
    async run(h) {
      const count = async (start, on, off, stop, read) => {
        let n = 0;
        let top = 0;
        const f = (e) => { n += 1; top = Math.max(top, read(e)); };
        const started = await new Promise((resolve) => { start({ interval: 'game', success: () => resolve(''), fail: (e) => resolve(e.errMsg) }); });
        if (started) return started;
        on(f);
        await wait(4000);
        off(f);
        stop({});
        return `每秒 ${Math.round(n / 4)} 次，最大 ${Math.round(top * 10) / 10}`;
      };
      h.say('现在摇几下手机');
      const a = await count(wx.startAccelerometer, wx.onAccelerometerChange, wx.offAccelerometerChange, wx.stopAccelerometer, (e) => Math.hypot(e.x, e.y, e.z));
      h.say('现在左右倾斜手机');
      const b = await count(wx.startDeviceMotionListening, wx.onDeviceMotionChange, wx.offDeviceMotionChange, wx.stopDeviceMotionListening, (e) => Math.abs(e.gamma));
      return `摇：${a}；倾斜：${b}`;
    },
  },
];

module.exports = { suite };
