'use strict';
// proto-1208 theme 车道:发布页画面风格编辑器 —— 一键预设(五个官方主题 + 每种风格一套)、高级分组覆盖全部选项、预览用真组件。
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '../..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const themeLook = require('../../pages/publish/utils/publish/theme-look.js');
const presets = require('../../pages/publish/fabu/look-presets.js');
const editor = require('../../pages/publish/fabu/theme-look-editor.js');

function fakePage(look, chapters) {
  const page = { data: { lookAdv: false, formData: { look: look || '', chapters: chapters || [] } },
    setData(patch) { for (const k of Object.keys(patch)) { const ks = k.split('.'); let o = this.data; while (ks.length > 1) o = o[ks.shift()]; o[ks[0]] = patch[k]; } } };
  Object.assign(page, editor.methods);
  page._refreshLookView();
  return page;
}
const tap = (page, fn, dataset, detail) => page[fn]({ currentTarget: { dataset }, detail });

test('预设:五个官方主题的外观与 SQL 种子一致,另有每种风格一套,圣诞不在其中', () => {
  const sql = read('../sql/draft_20261207_theme_fixes.sql');
  const seeds = {};
  for (const m of sql.matchAll(/look_json='(\{[^']+\})'[^\n]*\n[^\n]*--\s*(\S+)/g)) seeds[m[2]] = JSON.parse(m[1]);
  for (const name of ['一猫三主', '迟到情书', '七封信', '爷爷的画', '旧物罢工']) {
    const p = presets.PRESETS.find((x) => x.label === name);
    assert.ok(p && seeds[name], name);
    const got = presets.presetLook(p), want = themeLook.normalizeLook(seeds[name]);
    for (const k of ['style', 'params', 'palette', 'storyFont', 'transition']) assert.deepEqual(got[k], want[k], name + ' ' + k);
  }
  assert.ok(presets.PRESETS.length >= 9);
  for (const st of themeLook.STYLES) assert.ok(presets.PRESETS.filter((p) => p.look.style === st.value).length >= 2, st.label + ' 至少一套自己的');
  assert.ok(presets.PRESETS.every((p) => String(p.look.palette).toUpperCase() !== 'XMAS'), '圣诞只属于圣诞寻树');
  // 官方主题的陪伴角色 = 原型 data.js EXTRA 的领路角色
  assert.deepEqual(['一猫三主', '迟到情书', '七封信', '爷爷的画', '旧物罢工'].map((n) => presets.PRESETS.find((p) => p.label === n).look.companion), ['CAT', 'POSTMAN', 'CLOCK', 'GRANDPA', 'METER']);
});

test('点预设:整组换掉,作者写的每章天气 / 时段、故事读数、底图保留;再改一项就不再算这套', () => {
  const page = fakePage(JSON.stringify({ style: 'CYBER', gate: 'PAPER', pop: 'SURVIVAL', press: 'PLAIN', map: 'white', times: ['', 'DUSK'], weathers: ['RAIN'], story: { guide: '阿青' } }), [{ name: '一' }, { name: '二' }]);
  tap(page, 'onLookPreset', { key: 'letter' });
  const n = JSON.parse(page.data.formData.look);
  assert.equal(n.style, 'PAPER'); assert.equal(n.palette, 'YELLOW'); assert.equal(n.storyFont, 'SONG'); assert.equal(n.companion, 'POSTMAN');
  for (const k of ['gate', 'pop', 'press']) assert.equal(n[k], undefined, k + ' 回到跟随风格');
  assert.deepEqual(n.times, ['', 'DUSK']); assert.deepEqual(n.weathers, ['RAIN']); assert.equal(n.story.guide, '阿青'); assert.equal(n.map, 'white');
  assert.equal(page.data.lookView.presets.find((p) => p.on).key, 'letter');
  tap(page, 'onLookPick', { kind: 'extra', key: 'pop', value: 'CYBER' });
  assert.equal(page.data.lookView.presets.some((p) => p.on), false);
  // 每套预设套上后都被认出来,且存得下(过后端同一套取值)
  for (const p of presets.PRESETS) {
    tap(page, 'onLookPreset', { key: p.key });
    assert.equal(page.data.lookView.presets.find((x) => x.on).key, p.key, p.label);
  }
});

test('高级:六组覆盖目录里的每一个选项(作者与官方主题同一套工具)', () => {
  const v = editor.view(JSON.stringify({ style: 'PAPER' }), [{ name: '序' }], true);
  assert.deepEqual(v.groups.map((g) => g.label), ['画面', '文字', '弹窗与组件', '天气与时段', '开场与动效', '陪伴']);
  const offered = (key) => v.groups.flatMap((g) => g.rows).filter((r) => r.key === key).flatMap((r) => r.options.map((o) => o.value)).filter(Boolean);
  // theme-settings-1208:旧的每风格参数不再给作者(纸张 = 子类「纸」重复,其余游玩页不读 / 原型没有);老数据照旧读
  for (const p of themeLook.styleOf('PAPER').params) assert.deepEqual(offered(p.key), [], p.key);
  for (const sk of themeLook.SKINS) assert.deepEqual(offered(sk.key), sk.options.map((o) => o[0]), sk.key);
  const all = { map: themeLook.MAPS, storyFont: themeLook.STORY_FONTS, textFx: themeLook.TEXT_FX, weather: themeLook.WEATHERS, tod: themeLook.TIMES, press: themeLook.PRESS, intro: themeLook.INTRO, companion: themeLook.COMPANIONS };   // PAPER 视图:有主题级时段(城市没有)
  for (const k of Object.keys(all)) assert.deepEqual(offered(k), all[k].map((o) => o[0]), k);
  assert.deepEqual(offered('transition'), themeLook.TRANSITIONS.map((t) => t[0]).filter((t) => t !== 'AUTO'));
  const ch = v.groups.find((g) => g.key === 'sky').chapters[0];
  assert.deepEqual(ch.weathers.map((o) => o.value), [''].concat(themeLook.WEATHERS.map((o) => o[0])));
  assert.deepEqual(ch.times.map((o) => o.value), [''].concat(themeLook.TIMES.map((o) => o[0])));
  assert.ok(!JSON.stringify(v.groups).includes('XMAS'));
  for (const st of ['STARDUST', 'CYBER', 'SURVIVAL']) assert.equal(editor.view(JSON.stringify({ style: st }), [{}], true).groups.find((g) => g.key === 'sky').chapters.length, 1, st + ' 也有每章天气 / 时段');
});

test('高级里的点选:分发到对应处理;每章天气 / 时段再点取消;转场与陪伴角色的名字 / 开场白', () => {
  const page = fakePage('', [{ name: '一' }, { name: '二' }]);
  tap(page, 'onLookAdvanced', {});
  assert.equal(page.data.lookAdv, true); assert.equal(page.data.lookView.adv, true);
  tap(page, 'onLookPick', { kind: 'param', key: 'tone', value: 'COOL' });
  tap(page, 'onLookPick', { kind: 'font', key: 'storyFont', value: 'KAI' });
  tap(page, 'onLookPick', { kind: 'fx', key: 'textFx', value: 'ink' });
  tap(page, 'onLookPick', { kind: 'extra', key: 'transition', value: 'WARP' });
  tap(page, 'onLookWeather', { index: 1, value: 'SNOW' });
  tap(page, 'onLookTime', { index: 0, value: 'NIGHT' });
  tap(page, 'onLookStory', { key: 'guide' }, { value: '老周' });
  tap(page, 'onLookStory', { key: 'open', }, { value: '信还在我包里。' });
  let n = JSON.parse(page.data.formData.look);
  assert.equal(n.params.tone, 'COOL'); assert.equal(n.storyFont, 'KAI'); assert.equal(n.textFx, 'ink'); assert.equal(n.transition, 'WARP');
  assert.deepEqual(n.weathers, ['', 'SNOW']); assert.deepEqual(n.times, ['NIGHT']);
  assert.deepEqual(n.story, { guide: '老周', open: '信还在我包里。' });
  assert.equal(page.data.lookView.sky, 'look-time--night', '预览按第一章的时段');
  tap(page, 'onLookWeather', { index: 1, value: 'SNOW' });
  tap(page, 'onLookTime', { index: 0, value: '' });
  tap(page, 'onLookPick', { kind: 'extra', key: 'transition', value: '' });
  tap(page, 'onLookStory', { key: 'guide' }, { value: ' ' });
  n = JSON.parse(page.data.formData.look);
  assert.equal(n.weathers, undefined); assert.equal(n.times, undefined); assert.equal(n.transition, 'AUTO'); assert.deepEqual(n.story, { open: '信还在我包里。' });
});

test('预览:玩家页同名的卡 / 按钮 / 弹簧,答对记号同一套值,真弹窗按当前外观弹', () => {
  const wxml = read('pages/publishkit/components/look-preview/index.wxml');
  assert.match(wxml, /<view class="lp__kit lk-card">/);
  assert.match(wxml, /class="lp__go lk-btn lk-btn--primary \{\{plain \? 'is-plain' : ''\}\}" bindtap="onPop" bindtouchstart="\{\{press\.down\}\}"[^>]*data-press-rm="\{\{reducedMotion \|\| plain\}\}"/);
  assert.match(wxml, /<view class="lp__frame lpv \{\{cls\}\} \{\{sky\}\}">/);
  assert.match(read('pages/publishkit/components/look-preview/index.js'), /styleIsolation: 'apply-shared'/);
  assert.equal(read('pages/publish/fabu/look-tokens.wxss'), require('../../scripts/gen-shared-copies.js').expectedCopy('pages/publish/fabu/look-tokens.wxss', 'pages/play/look-tokens.wxss'), '.lk-card / .lk-btn 由玩家页那份生成');
  const flow = read('pages/play/flow.wxss'), lp = read('pages/publishkit/components/look-preview/index.wxss');
  for (const k of ['stardust', 'paper', 'survival', 'cyber']) {
    const play = new RegExp('^\\.look--' + k + '\\{ (--pk-ans-r:[^}]+)\\}', 'm').exec(flow)[1].trim();
    assert.ok(lp.includes('.lp__opt--' + k + ' { ' + play + ' }'), k + ' 答对记号与玩家页同值');
  }
  const sheet = read('pages/publish/fabu/look-sheet.wxml');
  // 真组件 = 游玩页底部卡 proto-sheet(游玩工具 / 背包同一个,已在主包里,不增加主包体积)
  assert.match(sheet, /<view class="pk-lookhost \{\{lookView\.cls\}\}" wx:if="\{\{lookPop\}\}">\s*<proto-sheet show="\{\{lookPop\}\}" out="\{\{lookPopOut\}\}" look="\{\{lookView\.cls\}\}"/);
  assert.equal(JSON.parse(read('pages/publish/fabu/index.json')).usingComponents['proto-sheet'], '/components/proto-pop/sheet/index');
  const page = fakePage(JSON.stringify({ style: 'CYBER', pop: 'PAPER' }));
  tap(page, 'onLookPopTry', {});
  assert.equal(page.data.lookPop, true);
  assert.match(page.data.lookView.cls, /look--cyber/); assert.match(page.data.lookView.cls, /look-pop--paper/);
  tap(page, 'onLookPopClose', {});
  assert.equal(page.data.lookPopOut, true, '先跑收回');
  tap(page, 'closeLookEditor', {});
  assert.equal(page.data.lookPop, false);
});
