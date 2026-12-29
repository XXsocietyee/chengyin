'use strict';
const test = require('node:test');
const A = require('node:assert/strict');
const path = require('node:path');
const { createEnv } = require('./lib/host.js');
const { LEG } = require('./lib/player.js');
const { PETS, FUR, sizeOf, speakAs } = require('../../../pages/playrun/components/run-pet/pets.js');
const { SAY } = require('../../../pages/playrun/components/run-pet-mode/lines.js');
const rig = require('../m7-f/rig.js');
const { flat, find } = require('../m7-f/wxml-tree.js');
const { samples, nodes } = require('../m7-f/story.js');
const items = require('../../../pages/playrun/components/panel-items');
const { methods } = require('../../../pages/playrun/story/bag.js');
const ids = Object.keys(PETS);
const root = path.resolve(__dirname, '../../..');

async function mount(t, pet) {
  const env = createEnv({ root, size: { w: 390, h: 844 } });
  const data = { inStory: true, chat: true, leg: null, seed: 1 };
  const inst = env.make('pages/playrun/components/run-pet-mode/index',
    { show: true, look: 'stardust', pet: 'peng', run: { pet }, data });
  const wait = ms => env.clock.wait(ms), s = inst.self, ground = s.selectComponent('#pet');
  t.after(() => { inst.destroy(); A.deepEqual(env.errors, []); });
  await wait(3000);
  const get = (key, v) => inst.find(n => n.at[key] === v)[0];
  const chat = () => {
    const input = get('data-id', 'chat'); inst.tap(input);
    return input.at;
  };
  const ask = () => {
    const a = chat();
    s[a.bindinput]({ detail: { value: '？' } });
    inst.tap(get('catchtap', 'chatSend'));
    return inst.events.filter(e => e.d?.type === 'pet.chat').at(-1).d.payload;
  };
  return { env, data, inst, s, ground, get, chat, ask, wait };
}
for (const [i, pet] of ids.entries()) {
  const name = PETS[pet].name;
  test('L5-318/843 ' + name + ' 路上、输入、到站的实绘身高和中心', async t => {
    const { inst, data, s, ground, chat, get, wait } = await mount(t, pet);
    function check(px, left) {
      const b = ground.box();
      // 每只在同一格里画，去掉不同头顶的透明边，还原绘图标尺。
      A.equal(Math.round(b.h / sizeOf(pet).top), px);
      A.ok(Math.abs(b.x - 390 * left) < .5, b.x + ' / ' + left);
    }
    check(232, .5);
    A.equal(ground._s.view.hor, 200 + 494 * .20);
    const input = chat();
    s[input.bindkeyboardheightchange]({ detail: { height: 300 } });
    await wait(3200);
    A.equal(ground._s.view.hor, 200 + 494 * .44);
    check(150, .30);
    A.ok(ground.box().bottom - s.data.sink <= 844 - 300 - 52);
    inst.tap(get('catchtap', 'chatFold'));
    inst.props({ data: { ...data, leg: { ...LEG('fit'), arrived: true, got: true } } });
    await wait(4500);
    check(186, .29);
  });
  test('L5-777/782/785/788 ' + name + ' 换局不能接着说上一只的话', async t => {
    const old = ids[(i + 1) % ids.length];
    const { inst, s, ground, get, ask, wait } = await mount(t, old);
    const first = ask();
    A.equal(first.pet, old);
    inst.props({ run: { pet } });
    await wait(700);
    s.heard(first.id, { ok: true, ai: true, line: '上一只的回话' });
    await wait(80);
    A.notEqual(ground.data.line, '上一只的回话');
    A.equal(ground.data.pet, pet);
    for (let k = 0; k < 4; k++) {
      const input = get('data-id', 'chat').at;
      A.equal(input.placeholder, '跟' + name + '说点什么…');
      A.equal(input['aria-label'], '跟' + name + '说');
      const next = ask();
      A.equal(next.pet, pet);
      await wait(700);
      s.heard(next.id, { ok: false, why: 'off' });
      const friend = pet === 'douya' ? '阿蓬' : '豆芽';
      if (k === 3) A.equal(ground.data.line, '我记住了，回头讲给' + friend + '听');
      await wait(4200);
    }
  });
  test('L5-843/844 ' + name + ' 摸头反应、气泡和比大小的点', async t => {
    const { inst, data, ground, get, wait } = await mount(t, pet);
    const b = ground.box();
    inst.tap(get('bindtouchstart', 'onDown'), { x: b.x, y: b.top + b.h * .1 });
    await wait(80);
    A.equal(ground.data.line, speakAs(SAY.head[0], pet).replace(/。$/, ''));
    A.ok(ground.__i.find(n => String(n.at.class).includes('rg__say')).length === 1);
    inst.props({ data: { ...data, leg: { ...LEG('dice'), arrived: true, got: true } } });
    await wait(2400); inst.tap(get('bindtap', 'tapPart'));
    const dots = inst.find(n => String(n.at.class).includes('is-him'))[0];
    A.equal(dots.at.style || '', pet === 'peng' ? '' : '--him:' + FUR[pet]);
    A.ok(inst.find(n => String(n.at['aria-label']).includes(name)).length);
  });
}

test('L5-819/820 同一线索抽屉，换局后署名、头像和开局或路上的来源一起换', () => {
  const p = rig.page({ nodes: nodes(0), dice: { on: true }, clueDrawer: { show: true } });
  Object.assign(p, methods(items, { toast: A.fail }));
  const run = Object.values(samples).find(r => r.stat && r.clue && r.tally && r.answers.length === 1);
  for (const pet of ids) for (const ok of [true, false]) {
    const { name } = PETS[pet];
    p._bagLive({ ...run, pet, start: { ...run.start, ok } });
    const sheet = rig.sheetOf(p.data.clueDrawer.rows).tree();
    A.equal(flat(find(sheet, 'ls-i')[0]), name[1]);
    A.equal(flat(find(sheet, 'ls-d')[0]), name + (ok ? ' · 开局' : ' · 路上'));
    A.equal(flat(find(sheet, 'ls-t')[0]), run.clue);
  }
});
