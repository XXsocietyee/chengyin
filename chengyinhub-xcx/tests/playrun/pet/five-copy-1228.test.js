const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { createEnv } = require('./lib/host.js');
const { PETS, FUR, SAY, speakAs, sizeOf } = require('../../../pages/playrun/components/run-pet/pets.js');
const { cut } = require('../../../pages/playrun/components/run-pet-mode/ai.js');
const { unheard } = require('../../../pages/playrun/components/run-pet-mode/lines.js').SAY;

const root = path.resolve(__dirname, '../../..');
const ids = Object.keys(PETS);

test('I04 五只都能换，同一动作各有自己的话', () => {
  assert.equal(ids.length, 5);
  assert.equal(new Set(ids.map(id => speakAs(SAY.head[1], id))).size, 5);
  assert.equal(sizeOf('peng').paper, .985);
  assert.equal(FUR.peng, '#ff9a3c');
});

for (const pet of ids) for (const inStory of [false, true]) test((inStory ? '故事内' : '宠物模式') + ' · ' + pet + ' · 打开、再打开、听不懂和比分', async t => {
  const env = createEnv({ root, size: { w: 390, h: 844 } });
  const inst = env.make('pages/playrun/components/run-pet-mode/index', {
    show: true, look: 'stardust', pet: 'peng',
    run: { v: 1, enabled: true, pet, stat: { hp: 4, sta: 6, luck: 2 }, deeds: [], gifts: [] },
    data: { inStory, anchor: 1, chat: true, leg: null }
  });
  t.after(() => inst.destroy());
  const { self } = inst, name = PETS[pet].name, other = PETS[pet === 'douya' ? 'peng' : 'douya'];
  const expected = ['嗯，我听着呢。', '这个我得边走边想。', '你比上一个跟我走的人会聊天。', '我记住了，回头讲给' + other.name + '听。'];
  assert.equal(cut(unheard[3], 8).map(line => speakAs(line, pet)).join(''), expected[3]);
  await env.clock.wait(3500);
  for (const [i, why] of ['error', 'off', 'limit', 'net', 'error'].entries()) {
    inst.tap(inst.find(n => n.at['data-id'] === 'chat')[0]);
    const input = inst.find(n => n.tag === 'input')[0].at;
    assert.equal(input.placeholder, '跟' + name + '说点什么…');
    assert.equal(input['aria-label'], '跟' + name + '说');
    self.chatInput({ detail: { value: '？' } });
    self.chatSend();
    const sent = inst.events.filter(q => q.n === 'act' && q.d.type === 'pet.chat');
    assert.equal(sent.length, i + 1);
    assert.equal(sent[i].d.payload.pet, pet);
    await env.clock.wait(700);
    self.heard(sent[i].d.payload.id, { ok: false, why });
    const bubble = self.selectComponent('#pet').data;
    const text = expected[i % 4];
    assert.equal(bubble.line, inStory ? text.slice(0, -1) : text);
    assert.equal(bubble.tag, '');
    await env.clock.wait(5500);
  }
  self.setData({ face: 'play', prog: { on: 0, of: 1, him: 1, dots: [{ i: 0 }] } });
  const dots = inst.find(n => String(n.at.class).includes('is-him'))[0];
  assert.equal(dots.at.style || '', pet === 'peng' ? '' : '--him:' + FUR[pet]);
  assert.deepEqual(env.errors, []);
});
