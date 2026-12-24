'use strict';
// 单独跑：接 contract/dice-run/rules.js 包的假服务器，机器人照占位替身的按钮走，每 400 毫秒一步。只给截图工具用，不进包。
const flow = require('./engine/flow.js');
const wire = require('./engine/wire.js');
const { dress } = require('./engine/dress.js');
const { moves, lines } = require('./test/moves.js');
const { createRunApi } = require('../../core/run-api.js');
const { createHost } = require('./test/demo-host.js');

const STEP = 400;
const tick = () => new Promise((r) => { setTimeout(r, 0); });

function play(env, o) {
  const host = createHost({ stops: 4, dice: o.dice, points: o.points });
  let s;
  let v;
  let api;
  let busy = 0;
  const trail = [];
  const go = (ev) => {
    const r = flow.next(s, ev);
    s = r.state;
    v = r.view;
    if (trail[trail.length - 1] !== v.scene) trail.push(v.scene);
    draw();
    if (!r.ask) return;
    const mine = api;
    busy += 1;
    wire.run(mine, r.ask).then((res) => { busy -= 1; if (mine === api) go({ type: 'answer', id: r.ask.id, res }); });
  };
  const open = () => {
    const mine = createRunApi({ send: host.send, topicId: 4, onRun: (run) => { if (mine === api) go({ type: 'run', run }); } });
    api = mine;
    s = flow.create({ pet: env.pet });
    go({ type: 'begin' });
  };
  const page = (name, payload) => go({ type: 'page', name, payload });

  function draw() {
    env.root.innerHTML = '';
    const css = 'position:absolute;left:32px;right:32px;text-align:center;';
    const { run } = s;
    const st = run && run.stat;
    env.text(st ? `生命 ${st.hp}  体力 ${st.sta}  幸运 ${st.luck}` : '', `${css}top:64px;font-size:16px`);
    if (v.scene === 'story') env.text(run.road.over ? '路走完了' : `第 ${run.road.now} 站`, `${css}top:340px;font-size:22px`);
    const front = v.parts.slice().reverse().find((p) => p.name !== 'run-pet' && run && moves(p.name, dress(p, run), run).length);
    const say = v.still ? [v.still.num, v.still.text, ...(v.still.rows || []).map((r) => `${r.name} ${r.n}`)].filter(Boolean) : front ? lines(front.name, front.data, run) : [];
    env.text(say.join('\n'), `${css}top:260px;font-size:24px;line-height:1.7;white-space:pre-line`);
    const btns = v.still ? [v.still.btn, v.still.btn2] : front ? moves(front.name, dress(front, run), run).map((m) => m.text) : [];
    btns.filter(Boolean).forEach((t, i) => env.text(t, `left:75px;width:240px;top:${560 + i * 64}px;height:50px;line-height:50px;border-radius:25px;text-align:center;font-size:16px;box-sizing:border-box;border:1px solid var(--pr-acc);${i ? '' : 'background:var(--pr-acc);color:var(--pr-bg)'}`));
    if (v.notice) env.text(v.notice.text + (v.notice.btn ? `　${v.notice.btn}` : ''), 'left:16px;right:16px;top:100px;height:52px;line-height:52px;padding:0 20px;border-radius:26px;background:var(--pr-card);font-size:16px');
  }

  function step() {
    if (busy) return;
    if (v.notice && v.notice.btn) { host.net = ''; go({ type: 'press', on: 'notice', do: v.notice.do }); return; }
    if (v.still) { go({ type: 'press', on: 'still', do: v.still.do }); return; }
    const leave = v.timers.find((t) => ['leave', 'free', 'star', 'due', 'rest'].includes(t.do)); // 机器人不看演出，要等的直接到点
    if (leave) { go({ type: 'tick', key: leave.key }); return; }
    const { run } = s;
    const front = v.parts.slice().reverse().find((p) => p.name !== 'run-pet' && moves(p.name, dress(p, run), run).length);
    if (v.scene === 'passport') return;
    if (front) {
      const list = moves(front.name, dress(front, run), run);
      const m = list[o.accept && list[1] && list[1].name === 'accept' ? 1 : 0];
      const p = m.name === 'points' && o.points ? o.points : m.payload;
      if (m.name === 'kitaction') { host.stop(run.road.now, !o.wrong); page('stopped'); return; }
      go(m.on === 'act' ? { type: 'act', name: m.name, payload: p } : { type: 'done', part: front.name, detail: m.detail });
      return;
    }
    if (v.scene === 'read') { page('ending-bottom'); return; }
    if (run.side && !run.side.done) page('question', { stop: 0 });
    else if (run.canRoll) page('open-roll', { kind: run.canRoll });
    else page('question', { stop: run.road.now, kit: {} });
  }

  open();
  let n = 0;
  const loop = () => env.clock.wait(STEP).then((ok) => {
    if (!ok) return;
    n += 1;
    if (o.down && o.down.includes(n)) host.net = 'down';
    if (o.back && o.back.includes(n)) host.net = '';
    if (o.kill && o.kill.includes(n)) open(); else step();
    loop();
  });
  loop();
  return { trail, now: () => ({ s, v }), free() { api = null; } };
}

const SCENES = {
  全赢: { dice: [20, 20, 20] },
  全输: { dice: [3, 2, 4, 2], wrong: true },
  归零: { dice: [4, 20, 20], points: { hp: 1, sta: 2, luck: 3 }, wrong: true },
  断网: { dice: [15, 16, 18], down: [1, 14], back: [16] },
  重进: { dice: [12, 3, 20, 20], points: { hp: 5, sta: 6, luck: 1 }, kill: [2, 5, 9, 16, 21, 28, 33] },
};

const scenes = {};
Object.keys(SCENES).forEach((name) => {
  scenes[name] = { at: [0, 800, 2400, 24000], async mount(env) { const p = play(env, SCENES[name]); await tick(); return p; } };
});

module.exports = { scenes };
