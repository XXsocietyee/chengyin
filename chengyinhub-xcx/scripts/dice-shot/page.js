'use strict';
// 生成一张自带脚本的网页：手机大小的框，里面跑组件自己的 demo.js。
const fs = require('node:fs');
const path = require('node:path');
const { bundle } = require('./bundle.js');
const { compile } = require('./compile.js');

const RUN = path.resolve(__dirname, '../../pages/playrun');
const own = (f) => fs.readFileSync(path.join(__dirname, f), 'utf8');

// demo.js 写 scenes；只写了 states（一组属性）的也认：当成 component 场景
function SCENES(demo) {
  if (demo.scenes) return demo.scenes;
  const out = {};
  Object.entries(demo.states || demo.STATES || {}).forEach(([k, v]) => {
    const one = { component: true, at: demo.at || [0, 1200] };
    if (Array.isArray(v)) { // 一条条塞给 data
      one.props = { data: v[0] };
      one.steps = v.slice(1).flatMap((d) => [{ wait: 900 }, { props: { data: d } }]);
    } else if (v.props) { one.props = v.props; one.steps = (v.call || []).map((c) => ({ call: c })); } else one.props = v;
    out[k] = one;
  });
  return out;
}

function boot() {
  const errors = [];
  if (!Object.keys(SCENES(DEMO)).length) throw new Error('demo.js 里没有 scenes，也没有 states');
  window.SHOT = {
    scenes: Object.keys(SCENES(DEMO)),
    info(k) {
      const s = SCENES(DEMO)[k];
      if (!s) throw new Error(`demo.js 里没有场景 ${k}，有：${Object.keys(SCENES(DEMO)).join('、')}`);
      if (!s.component && !s.mount) throw new Error(`场景 ${k} 要写 component: true 或 mount(env)`);
      const steps = (s.steps || []).map((x) => (x.shot ? { shot: x.shot } : { say: JSON.stringify(x) }));
      return { at: s.at || (steps.some((x) => x.shot) ? [] : [0]), steps, proto: s.proto || null };
    },
    async open(o) {
      if (this.live) { if (this.live.free) this.live.free(); if (this.clock) this.clock.free(); }
      this.live = null;
      const W = o.w || 390;
      const H = o.h || 844;
      const box = document.getElementById('phone');
      box.innerHTML = '';
      const skin = SKINS.skin(o.look, o.pal);
      box.style.cssText = `width:${W}px;height:${H}px;background:${skin.bg};color:${skin.ink};${SKINS.skinVars(o.look, o.pal)}`;
      const scene = SCENES(DEMO)[o.scene];
      this.steps = scene.steps || [];
      this.t = 0;
      if (scene.component) {
        if (!window.PACK) throw new Error('这个目录没有 index.wxml，场景不能写 component: true');
        this.clock = null;
        const vt = makeVTime(false);
        this.vt = vt;
        this.live = await openComponent({ box, W, H, vt, name: o.scene, look: o.look, pal: o.pal, pet: o.pet || 'peng', reduced: !!o.reduced, force: o.force || [] });
        this.steps = this.live.steps;   // 和开场同一份 demo：有的场景里带着假服务器
        return;
      }
      this.vt = null;
      this.clock = CLOCK.fakeClock();
      this.live = (await scene.mount({
        W, H, dpr: 2, look: o.look, pal: o.pal, pet: o.pet || 'peng', reduced: !!o.reduced, clock: this.clock, skin, root: box,
        canvas(w, h, x, y) { const c = document.createElement('canvas'); c.style.cssText = `position:absolute;left:${x || 0}px;top:${y || 0}px;width:${w}px;height:${h}px`; box.appendChild(c); return c; },
        text(t, css) { const d = document.createElement('div'); d.textContent = t; d.style.cssText = `position:absolute;${css || ''}`; box.appendChild(d); return d; },
      })) || {};
    },
    async to(ms) { await this.run(ms - this.t); this.t = Math.max(this.t, ms); },
    async run(ms) {
      if (this.vt) { if (ms > 0) await this.vt.adv(ms); await this.live.ready(); return; }
      for (let left = ms; left > 0; left -= 200) { this.clock.adv(Math.min(200, left)); await new Promise((r) => { setTimeout(r, 0); }); }
    },
    async step(i) {
      const s = this.steps[i];
      if (this.vt) { await this.live.step(s); return; }
      if (s.wait === undefined) throw new Error('mount 场景的 steps 只认 wait 和 shot，要点要拖请用 component: true');
      await this.run(s.wait);
    },
    report() {
      const l = this.live && this.live.log;
      return l ? { errors: errors.concat(l.errors), warn: [...l.warn], events: l.events, calls: l.calls } : { errors, warn: [], events: [], calls: [] };
    },
  };
}

function buildPage(dir, loose) {
  const parts = [
    bundle(path.join(dir, 'demo.js'), 'DEMO'),
    bundle(path.join(RUN, 'core/clock.js'), 'CLOCK'),
    bundle(path.join(RUN, 'skins/index.js'), 'SKINS'),
  ];
  let notes = [];
  let problems = [];
  if (fs.existsSync(path.join(dir, 'index.wxml'))) {
    const demo = fs.readFileSync(path.join(dir, 'demo.js'), 'utf8');
    if (/\bcomponent\s*:\s*true/.test(demo) || /\bstates\b/i.test(demo) || !/\bmount\b/.test(demo)) {
      const r = compile(dir, loose);
      ({ notes, problems } = r);
      parts.push(own('vtime.js'), bundle(path.join(__dirname, 'wxss.js'), 'WXSS'), own('runtime-wx.js'), own('runtime.js'), r.code);
    }
  }
  parts.push(`${SCENES}\n(${boot})();`);
  const safe = parts.map((s) => `<script>${s.replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--')}</script>`);
  return {
    notes,
    problems,
    html: `<!doctype html><meta charset="utf-8"><style>body{margin:0;background:#777}#phone{position:relative;overflow:hidden;font-family:-apple-system,"PingFang SC","Noto Sans CJK SC",sans-serif}</style><div id="phone"></div>${safe.join('\n')}`,
  };
}

module.exports = { buildPage };
