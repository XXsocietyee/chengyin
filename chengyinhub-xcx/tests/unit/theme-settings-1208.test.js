// theme-settings-1208:发布页「画面风格」对齐原型外观模型 —— 4 种外观 × 各自 5 个子类(配色 / 纸 / 天气 / 时段)+ 字体。
// 原型:prototype/web/src/world/panel.js P_LOOKS / P_PALS、palettes.js PAL_LABELS / PAL_ORDER、weather.js(红档 = 雨)、panel.js .cp__palh。
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const XCX = path.resolve(__dirname, '../..');
const read = (p) => fs.readFileSync(path.join(XCX, p), 'utf8');
const look = require('../../pages/play/utils/theme-look.js');
const editor = require('../../pages/publish/fabu/theme-look-editor.js');

const PROTO = {
  STARDUST: { head: '配色', labels: ['黑', '松绿', '红', '黄', '白'] },
  PAPER: { head: '纸', labels: ['宣纸', '红格信笺', '旧纸', '牛皮纸', '乌金笺'] },
  SURVIVAL: { head: '天气', labels: ['晴', '雪', '雷暴', '雨', '雾'] },
  CYBER: { head: '时段', labels: ['白天', '阴天', '黎明', '黄昏', '夜晚'] },
};

function fakePage(raw, chapters) {
  const page = { data: { formData: { look: raw || '', chapters: chapters || [{ name: '一' }] }, lookAdv: false },
    setData(patch) { for (const k of Object.keys(patch)) { const ks = k.split('.'); let o = this.data; while (ks.length > 1) o = o[ks.shift()]; o[ks[0]] = patch[k]; } } };
  Object.assign(page, editor.methods);
  page._refreshLookView();
  return page;
}
const tap = (page, m, dataset) => page[m]({ currentTarget: { dataset } });

test('子类行:每种外观自己的行名与顺序(原型 PAL_ORDER / .cp__palh),圣诞不在其中', () => {
  for (const st of Object.keys(PROTO)) {
    const v = editor.view(JSON.stringify({ style: st, palette: 'DEFAULT' }));
    assert.equal(v.palHead, PROTO[st].head, st);
    assert.deepEqual(v.palettes.map((p) => p.label), PROTO[st].labels, st);
    assert.equal(v.hasPalettes, true);
    assert.ok(!v.palettes.some((p) => p.value === 'XMAS'));
  }
  // 原型 weather.js 把末世红档从沙尘暴改成雨(mp.html 5476)
  assert.equal(look.paletteLabel('SURVIVAL', 'RED'), '雨');
});

test('look-sheet.wxml 不读 arr.length;行名读 palHead', () => {
  const sheet = read('pages/publish/fabu/look-sheet.wxml');
  assert.doesNotMatch(sheet, /\.length/, 'DevTools 视图层取不到 arr.length');
  assert.match(sheet, /wx:if="\{\{lookView\.hasPalettes\}\}"/);
  assert.match(sheet, /<text>\{\{lookView\.palHead\}\}<\/text>/);
  assert.doesNotMatch(sheet, /主题配色/);
});

test('不再有重复 / 打架的控件:旧每风格参数不给作者;末世无主题级天气、城市无主题级时段', () => {
  for (const st of Object.keys(PROTO)) {
    const v = editor.view(JSON.stringify({ style: st }), [{}], true);
    const keys = v.groups.flatMap((g) => g.rows).map((r) => r.key);
    for (const p of look.styleOf(st).params) assert.ok(!keys.includes(p.key), st + ' 不给 ' + p.key);
    assert.equal(keys.includes('weather'), st !== 'SURVIVAL', st + ' weather');
    assert.equal(keys.includes('tod'), st !== 'CYBER', st + ' tod');
    assert.ok(keys.includes('storyFont'));
  }
  const page = fakePage(JSON.stringify({ style: 'PAPER', tod: 'DUSK', weather: 'RAIN' }));
  tap(page, 'onLookStyle', { value: 'CYBER' });
  assert.equal(JSON.parse(page.data.formData.look).tod, undefined, '换到城市:时段由子类管');
  tap(page, 'onLookPalette', { value: 'YELLOW' });
  tap(page, 'onLookStyle', { value: 'SURVIVAL' });
  const s = JSON.parse(page.data.formData.look);
  assert.equal(s.weather, undefined, '换到末世:天气由子类管');
  assert.equal(s.params.climate, 'CLEAR', '换到末世时 climate 与子类(黄 = 晴)一致');
});

test('20 种外观 × 子类 + 每种字体:编辑器点选 → 存 → 重新读回 → 游玩页类名', () => {
  const fonts = look.STORY_FONTS.map((f) => f[0]);
  for (const st of Object.keys(PROTO)) {
    editor.paletteRow(st).forEach((p, i) => {
      const font = fonts[i % fonts.length];
      const page = fakePage('');
      tap(page, 'onLookStyle', { value: st });
      tap(page, 'onLookPalette', { value: p.value });
      tap(page, 'onLookPick', { kind: 'font', key: 'storyFont', value: font });
      const saved = page._lookPayload();
      assert.ok(saved, st + '/' + p.value + ' 存了');
      // 重新打开(= 从后端读回 detail.look)
      const back = fakePage(saved);
      assert.equal(back.data.lookView.styles.find((s) => s.on).value, st);
      assert.equal(back.data.lookView.palettes.find((x) => x.on).label, PROTO[st].labels[i]);
      const fontRow = back.data.lookView.groups.find((g) => g.key === 'text').rows[0];
      assert.equal(fontRow.options.find((o) => o.on).value, font);
      const cls = look.lookClass(saved);
      assert.match(cls, new RegExp('look--' + st.toLowerCase() + '\\b'));
      assert.match(cls, new RegExp('look-palette--' + p.value.toLowerCase() + '\\b'));
      assert.match(cls, new RegExp('story-font--' + font.toLowerCase() + '\\b'));
    });
  }
});

test('后端 ThemeLook.java 与前端同一取值域(风格 / 子类 / 字体)', () => {
  const java = read('../chengyinhub-system/src/main/java/com/chengyinhub/business/util/ThemeLook.java');
  const set = (name) => (java.match(new RegExp(name + ' = set\\(([^)]*)\\)')) || [, ''])[1].match(/"([^"]+)"/g).map((x) => x.slice(1, -1));
  assert.deepEqual(set('STORY_FONTS').sort(), look.STORY_FONTS.map((f) => f[0]).sort());
  assert.deepEqual(set('PALETTES').sort(), look.PALETTES.map((p) => p[0]).concat([look.XMAS]).sort());
  for (const st of Object.keys(PROTO)) assert.match(java, new RegExp('s\\.put\\("' + st + '"'));
});

test('字体:HAND 叫「跟随风格」(原型每种外观自己的正文字);纸本只在跟随时强制楷体,作者选的字能生效', () => {
  assert.equal(look.STORY_FONTS.find((f) => f[0] === 'HAND')[1], '跟随风格');
  assert.equal(editor.fontCls('PAPER', 'HAND'), 'look-font--KAI');
  assert.equal(editor.fontCls('CYBER', 'HAND'), 'look-font--HEI');
  assert.equal(editor.fontCls('PAPER', 'SONG'), 'look-font--SONG');
  const css = read('pages/play/index.wxss');
  assert.match(css, /\.play\.look--paper\.story-font--hand \.chfull\.is-proto \.chfull__para:not\(\.chfull__para--wide\) \{ font-family: ("CyWenKai", )?"Kaiti SC"/);
  assert.doesNotMatch(css, /\.play\.look--paper \.chfull\.is-proto \.chfull__para:not\(\.chfull__para--wide\) \{[^}]*font-family/, '纸本不再无条件压掉作者的字体');
  for (const f of ['song', 'kai', 'hei', 'bold']) assert.match(css, new RegExp('\\.story-font--' + f + ' \\.cy-story-hand \\{[^}]*font-family'));
  const sheet = read('pages/publish/fabu/look-sheet.wxml');
  assert.match(sheet, /x\.kind === 'font' \? item\.cls : ''/);
});

test('数组以 {0:…} 对象形式到达时照常读(每章时段 / 天气、视角人物)', () => {
  const n = look.normalizeLook({ style: 'PAPER', times: { 0: 'DAWN', 2: 'night' }, weathers: { 0: '', 1: 'SNOW' }, story: { povs: { 0: '阿婆', 1: '邮差' } } });
  assert.deepEqual(n.times, ['DAWN', '', 'NIGHT']);
  assert.deepEqual(n.weathers, ['', 'SNOW']);
  assert.deepEqual(n.story.povs, ['阿婆', '邮差']);
  assert.equal(look.normalizeLook({ style: 'PAPER', times: { a: 'DAWN' } }).times, undefined);   // 数组变成的对象一定带 0 号键;没有 0 号键的对象不当数组
});

test('老主题存的 look_json 渲染不变(官方五个主题的类名逐字相同)', () => {
  const expect = {
    '{"style":"PAPER","params":{"paper":"KRAFT"},"transition":"AUTO","storyFont":"SONG","palette":"YELLOW"}': 'look--paper look-paper--kraft look-grain--medium look-stamp--verified story-font--song look-palette--yellow',
    '{"style":"PAPER","params":{"paper":"XUAN"},"transition":"AUTO","storyFont":"HAND","palette":"BLUE"}': 'look--paper look-paper--xuan look-grain--medium look-stamp--verified story-font--hand look-palette--blue',
    '{"style":"SURVIVAL","params":{"climate":"RAIN"},"transition":"AUTO","storyFont":"KAI","palette":"BLUE","times":["NOON","DUSK","NIGHT"]}': 'look--survival look-climate--rain look-volatility--shifting look-edge--hp story-font--kai look-palette--blue',
    '{"style":"CYBER","params":{"neon":"YELLOW_CYAN"},"transition":"AUTO","storyFont":"HEI","palette":"DEFAULT"}': 'look--cyber look-neon--yellow_cyan look-current--mid look-glitch--transition story-font--hei look-palette--default',
    '{"style":"STARDUST","params":{"tone":"WARM"},"transition":"AUTO","storyFont":"HAND","palette":"DEFAULT"}': 'look--stardust look-density--normal look-drift--slow look-tone--warm story-font--hand look-palette--default',
  };
  for (const raw of Object.keys(expect)) assert.equal(look.lookClass(raw), expect[raw]);
  // 只打开编辑器不写
  const page = fakePage(Object.keys(expect)[0]);
  assert.equal(page.data.formData.look, Object.keys(expect)[0]);
});

test('theme-look.js 两份副本都由 play 那份生成;没有角色闸门', () => {
  for (const p of ['pages/publish/utils/publish/theme-look.js', 'pages/publishkit/utils/publish/theme-look.js']) assert.equal(read(p), require('../../scripts/gen-shared-copies.js').expectedCopy(p, 'pages/play/utils/theme-look.js'), p);
  const ed = read('pages/publish/fabu/theme-look-editor.js') + read('pages/publish/fabu/look-sheet.wxml');
  assert.doesNotMatch(ed, /isAdmin|isOfficial|roleKey|hasRole|userType/);
});

test('游玩页对 20 种外观 × 子类都有实际渲染:配色令牌、纸本五纸、末世五天气、城市五时段底图', () => {
  const tokens = read('pages/play/look-tokens.wxss');
  const world = require('../../pages/play/utils/proto-world.js');
  const city = require('../../pages/play/utils/city-bg.js');
  for (const st of Object.keys(PROTO)) {
    for (const p of editor.paletteRow(st)) {
      assert.ok(tokens.includes('.look--' + st.toLowerCase() + '.look-palette--' + p.value.toLowerCase()), st + '/' + p.value + ' 令牌');
      const n = Object.assign(look.normalizeLook({ style: st, palette: p.value }), { legacy: false });
      if (st === 'PAPER') assert.ok(world.PAPER[p.value], '纸 ' + p.label);
      if (st === 'SURVIVAL') assert.ok(world.WX[world.WEATHER_OF[p.value]], '天气 ' + p.label);
      if (st === 'CYBER') assert.match(city.cityBgFor(n, 0), new RegExp('city-' + p.value.toLowerCase() + '-0\\.jpg$'), '时段 ' + p.label);
      if (st !== 'CYBER') assert.equal(world.handles(n), true);
    }
  }
  // 末世五档的天气名与游玩页画的天气一致(原型 WEATHER_OF:黄晴 蓝雪 默认雷暴 红雨 白雾)
  assert.deepEqual(editor.paletteRow('SURVIVAL').map((p) => world.WEATHER_OF[p.value]), ['clear', 'snow', 'storm', 'rain', 'fog']);
});
