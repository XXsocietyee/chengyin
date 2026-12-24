// 发布页「画面风格」(2026-10-30 业主,对齐原型 v7;proto-1208 theme 车道:预设 + 高级):预览常驻;一键预设 → 风格 → 主题配色 → 高级
// (画面 / 文字 / 弹窗与组件 / 天气与时段 / 开场与动效 / 陪伴)。任何作者与官方主题同一套工具,圣诞(XMAS)除外。
// 主题配色 = 原章节配色提到主题层(同五档),每种风格把五档映射成自己的底色。
// 存在 formData.look(JSON 字符串),保存时随 payload.look 上送,后端 ThemeLook 严格校验。
const themeLook = require('../utils/publish/theme-look.js');
const { PRESETS: ATMOSPHERES, normalizeAtmosphere } = require('../../../utils/chapter-atmosphere.js');
const presets = require('./look-presets.js');

const SWATCH = { STARDUST: 'look-sw--stardust', PAPER: 'look-sw--paper', SURVIVAL: 'look-sw--survival', CYBER: 'look-sw--cyber', XMAS: 'look-sw--xmas' };
// xfer-20261207:第 5 种外观「圣诞」= 星尘 + 配色 XMAS(业主决定 4)。作者看到的是第 5 个风格块,存的仍是 STARDUST + palette XMAS;
// 选了圣诞就没有配色行(一种外观一套配色,同原型 xmas.js)。
const XMAS_TILE = { value: 'XMAS', label: '圣诞' };

// 还没设主题配色的老主题:预览先按第一章的章节配色画,点了才写进主题
function effectivePalette(n, chapters) {
  if (n.palette) return n.palette;
  const first = (chapters || []).find((c) => !c.opening) || (chapters || [])[0];
  return normalizeAtmosphere(first && first.atmospherePreset);
}

// theme-settings-1208:子类行按原型顺序(theme-look PALETTE_LABELS 键序 = 原型 PAL_ORDER,圣诞除外);行名照原型 panel.js .cp__palh。
// 城市照 palettes.js(小程序城市底图是 city-bg.js 的五个时段,不是原型 city.js 后来覆盖的三处街景)。
const PALETTE_HEADS = { STARDUST: '配色', PAPER: '纸', SURVIVAL: '天气', CYBER: '时段' };
function paletteRow(style) {
  const t = themeLook.PALETTE_LABELS[style] || themeLook.PALETTE_LABELS.STARDUST;
  return Object.keys(t).filter((v) => v !== themeLook.XMAS).map((v) => ({ value: v, label: t[v] }));
}
// 字体格的样字:HAND =「跟随风格」,显示该外观在阅读页实际用的正文字(纸本楷体,其余系统黑体;play/index.wxss .story-font--hand)
function fontCls(style, v) { return 'look-font--' + (v === 'HAND' ? (style === 'PAPER' ? 'KAI' : 'HEI') : v); }
const FOLLOW = { value: '', label: '跟随风格' };
const FOLLOW_THEME = { value: '', label: '跟随主题' };
/** 一行可选项:first = 「跟随」格(值为空);没有 first 时默认值是 list 第一项。kind = 点选时走哪个处理(见 onLookPick)。 */
function row(n, kind, key, label, list, first, current) {
  const cur = current !== undefined ? current : n[key];
  return { kind, key, label, options: (first ? [first] : []).map((o) => ({ value: o.value, label: o.label, on: !cur }))
    .concat(list.map((o) => ({ value: o[0], label: o[1], cls: kind === 'font' ? fontCls(n.style, o[0]) : '', on: (cur || (first ? '' : list[0][0])) === o[0] }))) };
}
// theme-settings-1208:原型的外观模型 = 4 种外观 × 各自 5 个子类(配色 / 纸 / 天气 / 时段)+ 字体。
// 旧的每风格参数(浮尘 / 飘动 / 光色、纸张 / 纸纹 / 印章、天气 / 变化 / 屏幕边缘、霓虹 / 电流 / 故障)早于子类模型:
// 纸张与子类「纸」重复、末世天气与子类「天气」重复,其余在游玩页已不读(proto-world 接管星尘 / 纸本 / 末世的背景)或原型里没有。
// 编辑器不再给作者这些控件;老主题存的 params 照旧读(normalizeLook),游玩页渲染不变。末世的 climate 仍跟着子类同步(index.wxss 的暗角读它)。
// 城市的子类就是时段,所以城市不再显示主题级「时段」行(同末世不显示主题级「天气」行)。
// 「高级」分组(proto-1208 theme 车道):画面 / 文字 / 弹窗与组件 / 天气与时段 / 开场与动效 / 陪伴。每一项与玩家页同一份取值,点选即生效。
function groups(n, chapters) {
  const skin = (k) => { const sk = themeLook.SKINS.find((x) => x.key === k); return row(n, 'extra', k, sk.label, sk.options, FOLLOW); };
  const story = n.story || {};
  return [
    { key: 'scene', label: '画面', rows: [row(n, 'extra', 'map', '底图', themeLook.MAPS, FOLLOW)] },
    { key: 'text', label: '文字', rows: [row(n, 'font', 'storyFont', '字体', themeLook.STORY_FONTS),
      row(n, 'fx', 'textFx', '文字动效', themeLook.TEXT_FX, FOLLOW)] },
    { key: 'parts', label: '弹窗与组件', rows: ['gate', 'pop', 'bag', 'answer'].map(skin).concat([row(n, 'extra', 'press', '按压', themeLook.PRESS)]) },
    { key: 'sky', label: '天气与时段', rows: (n.style === 'SURVIVAL' ? [] : [row(n, 'extra', 'weather', '天气', themeLook.WEATHERS, FOLLOW)])
      .concat(n.style === 'CYBER' ? [] : [row(n, 'extra', 'tod', '时段', themeLook.TIMES, FOLLOW)]),
      // 每章天气 / 时段:任何风格都有;空 = 跟随上面的主题天气 / 时段,再点一次取消
      chapters: (chapters || []).map((c, i) => ({ index: i, name: c.name || ('第 ' + (i + 1) + ' 章'),
        weathers: row(n, 'cw', 'weathers', '天气', themeLook.WEATHERS, FOLLOW_THEME, (n.weathers || [])[i] || '').options,
        times: row(n, 'ct', 'times', '时段', themeLook.TIMES, FOLLOW_THEME, (n.times || [])[i] || '').options })) },
    { key: 'motion', label: '开场与动效', rows: [row(n, 'extra', 'intro', '开场云层', themeLook.INTRO),
      row(n, 'extra', 'transition', '转场', themeLook.TRANSITIONS.filter((t) => t[0] !== 'AUTO'), FOLLOW, n.transition === 'AUTO' ? '' : n.transition)] },
    { key: 'pal', label: '陪伴', rows: [row(n, 'extra', 'companion', '陪伴角色', themeLook.COMPANIONS, FOLLOW_THEME)],
      guide: story.guide || '', open: story.open || '' },
  ];
}

/** 主题开没开掷骰:开了的末世整页用橙,预览和色板跟着玩家页走。 */
function diceOn(form) {
  try { const run = JSON.parse(form.journeyRules || '{}').diceRun; return !!run && run.enabled === true; } catch (_) { return false; }
}

function view(raw, chapters, adv, dice) {
  const n = themeLook.normalizeLook(raw), style = themeLook.styleOf(n.style), palette = effectivePalette(n, chapters);
  const label = (list, v) => (list.find((x) => x[0] === v) || [, ''])[1];
  const xmas = themeLook.isXmas(n);
  const preset = presets.matchPreset(n);
  const c0 = themeLook.chapterLook(n, 0);
  return {
    look: Object.assign({}, n, { palette }, dice ? { dice: true } : {}),
    dice: !!dice,
    // 真组件(proto-sheet)用的外观类:与玩家页根节点同一份 lookClass
    cls: themeLook.lookClass(Object.assign({}, n, { palette })) + (dice ? ' look-dice' : ''),
    themed: !!n.palette,
    xmas,
    adv: !!adv,
    styleKey: n.style.toLowerCase(),
    // 一键预设:五个官方主题的外观 + 每种风格一套;色卡 = 该套的风格 × 配色底色,字 = 该套的字体
    presets: presets.PRESETS.map((p) => { const l = presets.presetLook(p); return { key: p.key, label: p.label, styleKey: l.style.toLowerCase(), pal: l.palette.toLowerCase(), font: fontCls(l.style, l.storyFont), on: p.key === preset }; }),
    styles: themeLook.STYLES.map((s) => ({ value: s.value, label: s.label, sw: SWATCH[s.value], on: s.value === n.style && !xmas }))
      // parity-20261207 业主:圣诞只属于圣诞寻树(官方 31 条路线,SQL 写入 look),不给作者选;已经是圣诞的主题才显示这一块(只读当前状态)
      .concat(xmas ? [{ value: XMAS_TILE.value, label: XMAS_TILE.label, sw: SWATCH.XMAS, on: true }] : []),
    // 子类行:每种外观自己的行名与顺序(原型 PAL_ORDER / .cp__palh);圣诞没有子类行。
    // hasPalettes 在 JS 里算好:本项目 WXML 里 {{arr.length}} 在视图层取不到(DevTools 实测渲染为空、判为假)
    palHead: PALETTE_HEADS[n.style],
    palettes: xmas ? [] : paletteRow(n.style).map((p) => ({ value: p.value, label: p.label, note: n.style === 'STARDUST' ? ATMOSPHERES.find((x) => x.value === p.value).note : '', className: 'atmosphere-swatch--' + p.value.toLowerCase(), on: p.value === palette })),
    hasPalettes: !xmas,
    fonts: themeLook.STORY_FONTS.map((f) => ({ value: f[0], label: f[1], on: f[0] === n.storyFont })),
    groups: groups(n, chapters),
    // 预览:第一章实际的时段 / 天气(章节设了用章节的)
    sky: (c0.tod ? 'look-time--' + c0.tod.toLowerCase() : '') + (c0.weather ? ' look-wx--' + c0.weather.toLowerCase() : ''),
    summary: (xmas ? XMAS_TILE.label : style.label + ' · ' + themeLook.paletteLabel(n.style, palette)) + ' · ' + label(themeLook.STORY_FONTS, n.storyFont),
  };
}

const data = { lookSheetShow: false, lookAdv: false, lookPop: false, lookPopOut: false, lookView: view(null) };

const methods = {
  _refreshLookView() { this.setData({ lookView: view(this.data.formData.look, this.data.formData.chapters, this.data.lookAdv, diceOn(this.data.formData)) }); },
  openLookEditor() { this._refreshLookView(); this.setData({ lookSheetShow: true, 'mounted.look': true }); },
  closeLookEditor() { clearTimeout(this._lookPopT); this.setData({ lookSheetShow: false, lookPop: false, lookPopOut: false }); },
  _patchLook(fn) {
    const n = themeLook.normalizeLook(this.data.formData.look);
    fn(n);
    const raw = themeLook.serializeLook(n);
    this.setData({ 'formData.look': raw, lookView: view(raw, this.data.formData.chapters, this.data.lookAdv, diceOn(this.data.formData)) });
  },
  // 一键预设:整组换成这套(作者写的每章天气 / 时段、故事读数、底图保留)
  onLookPreset(e) {
    const key = e.currentTarget.dataset.key;
    this._patchLook((n) => { const next = presets.applyPreset(n, key); Object.keys(n).forEach((k) => delete n[k]); Object.assign(n, next); });
  },
  onLookAdvanced() { this.setData({ lookAdv: !this.data.lookAdv, 'lookView.adv': !this.data.lookAdv }); },
  // 预览卡上点「确认」:用真的游玩页底部卡(components/proto-pop/sheet)按当前外观弹一次;关时先跑收回(out)再卸载
  onLookPopTry() { clearTimeout(this._lookPopT); this.setData({ lookPop: true, lookPopOut: false }); },
  onLookPopClose() {
    if (!this.data.lookPop) return;
    this.setData({ lookPopOut: true });
    clearTimeout(this._lookPopT);
    this._lookPopT = setTimeout(() => this.setData({ lookPop: false, lookPopOut: false }), 320);
  },
  // 换风格:参数换成新风格的默认,主题配色与字体保留;转场回到跟随风格
  onLookStyle(e) {
    const v = e.currentTarget.dataset.value;
    if (v === XMAS_TILE.value) {
      if (!themeLook.isXmas(themeLook.normalizeLook(this.data.formData.look))) return;   // 圣诞不可由作者选上(见 view)
      this._patchLook((n) => { if (n.style !== 'STARDUST') { n.style = 'STARDUST'; n.params = {}; } n.palette = themeLook.XMAS; n.transition = 'AUTO'; });
      return;
    }
    // 从圣诞换回别的风格:配色回黑(XMAS 只属于星尘,同原型 restyle)
    this._patchLook((n) => {
      if (n.palette === themeLook.XMAS) n.palette = 'DEFAULT';
      if (n.style !== v) { n.style = v; n.params = {}; }
      if (v === 'SURVIVAL') { delete n.weather; n.params.climate = themeLook.SURVIVAL_PALETTE_CLIMATE[n.palette]; }   // 末世的天气 = 子类
      if (v === 'CYBER') delete n.tod;          // 城市的时段 = 子类
      n.transition = 'AUTO';
    });
  },
  onLookParam(e) { const d = e.currentTarget.dataset; this._patchLook((n) => { n.params[d.key] = d.value; }); },
  // 末世的子类就是天气:选子类时 climate 跟着换成对应天气(编辑器不再单独给 climate 控件,两者不会打架)
  onLookPalette(e) {
    const v = e.currentTarget.dataset.value;
    this._patchLook((n) => { n.palette = v; if (n.style === 'SURVIVAL' && themeLook.SURVIVAL_PALETTE_CLIMATE[v]) n.params.climate = themeLook.SURVIVAL_PALETTE_CLIMATE[v]; });
  },
  // 通用外观项:空值 = 跟随(删掉这一项);「开场云层 开」「按压 回弹」是默认,也删掉,存最短;转场空 = AUTO
  onLookExtra(e) {
    const d = e.currentTarget.dataset;
    this._patchLook((n) => {
      if (d.key === 'transition') { n.transition = d.value || 'AUTO'; return; }
      if (d.value && !(d.key === 'intro' && d.value === 'ON') && !(d.key === 'press' && d.value === 'SPRING')) n[d.key] = d.value; else delete n[d.key];
    });
  },
  onLookFont(e) { const v = e.currentTarget.dataset.value; this._patchLook((n) => { n.storyFont = v; }); },
  onLookTextFx(e) { const v = e.currentTarget.dataset.value; this._patchLook((n) => { if (v) n.textFx = v; else delete n.textFx; }); },
  // 高级里的一行:按 data-kind 交给对应处理
  onLookPick(e) {
    const kind = e.currentTarget.dataset.kind;
    if (kind === 'param') return this.onLookParam(e);
    if (kind === 'font') return this.onLookFont(e);
    if (kind === 'fx') return this.onLookTextFx(e);
    return this.onLookExtra(e);
  },
  _chapterPick(field, i, value) {
    this._patchLook((n) => { const t = (n[field] || []).slice(); while (t.length <= i) t.push(''); t[i] = !value || t[i] === value ? '' : value; n[field] = t; });
  },
  // 每章时段 / 天气:按章节顺序,再点一次取消(= 跟随主题)
  onLookTime(e) { const d = e.currentTarget.dataset; this._chapterPick('times', Number(d.index), d.value); },
  onLookWeather(e) { const d = e.currentTarget.dataset; this._chapterPick('weathers', Number(d.index), d.value); },
  // 陪伴角色的名字 / 开场白(look.story.guide / open,与出发前页同一份)
  onLookStory(e) {
    const key = e.currentTarget.dataset.key, max = key === 'guide' ? 12 : 80, v = String((e.detail && e.detail.value) || '').slice(0, max);
    this._patchLook((n) => { const st = Object.assign({}, n.story || {}); if (v.trim()) st[key] = v; else delete st[key]; n.story = st; });
  },
  /** 保存 payload 用：与默认相同时上送空串（= 默认风格）。 */
  _lookPayload() { return themeLook.serializeLook(this.data.formData.look); },
};

module.exports = { data, methods, view, diceOn, groups, fontCls, paletteRow, PALETTE_HEADS };
