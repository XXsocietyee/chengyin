// 发布页「画面风格」(2026-10-30 业主,对齐原型 v7):预览常驻;风格 → 这种风格自己的参数 →(末世)每章时间段 → 主题配色 → 故事字体。
// 主题配色 = 原章节配色提到主题层(同五档),每种风格把五档映射成自己的底色;转场跟随风格,作者不选。
// 存在 formData.look(JSON 字符串),保存时随 payload.look 上送,后端 ThemeLook 严格校验。
const themeLook = require('../utils/publish/theme-look.js');
const { PRESETS: ATMOSPHERES, normalizeAtmosphere } = require('../../../utils/chapter-atmosphere.js');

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

const FOLLOW = { value: '', label: '跟随风格' };
function extraRows(n) {
  const row = (key, label, list, first) => ({ key, label, options: (first ? [first] : []).map((o) => ({ value: o.value, label: o.label, on: !n[key] }))
    .concat(list.map((o) => ({ value: o[0], label: o[1], on: (n[key] || (first ? '' : list[0][0])) === o[0] }))) });
  return themeLook.SKINS.map((sk) => row(sk.key, sk.label, sk.options, FOLLOW))
    .concat(n.style === 'SURVIVAL' ? [] : [row('weather', '天气', themeLook.WEATHERS, FOLLOW)])
    .concat([row('tod', '时段', themeLook.TIMES, FOLLOW), row('intro', '开场云层', themeLook.INTRO), row('press', '按压', themeLook.PRESS),
      row('companion', '陪伴角色', themeLook.COMPANIONS, { value: '', label: '跟随主题' })]);
}

function view(raw, chapters) {
  const n = themeLook.normalizeLook(raw), style = themeLook.styleOf(n.style), palette = effectivePalette(n, chapters);
  const label = (list, v) => (list.find((x) => x[0] === v) || [, ''])[1];
  const xmas = themeLook.isXmas(n);
  return {
    look: Object.assign({}, n, { palette }),
    themed: !!n.palette,
    xmas,
    styleKey: n.style.toLowerCase(),
    styles: themeLook.STYLES.map((s) => ({ value: s.value, label: s.label, sw: SWATCH[s.value], on: s.value === n.style && !xmas }))
      // parity-20261207 业主:圣诞只属于圣诞寻树(官方 31 条路线,SQL 写入 look),不给作者选;已经是圣诞的主题才显示这一块(只读当前状态)
      .concat(xmas ? [{ value: XMAS_TILE.value, label: XMAS_TILE.label, sw: SWATCH.XMAS, on: true }] : []),
    params: style.params.map((p) => ({ key: p.key, label: p.label, options: p.options.map((o) => ({ value: o[0], label: o[1], on: n.params[p.key] === o[0] })) })),
    // 五档在每种风格里叫法不同(纸本 = 纸名,末世 = 天气,夜城 = 时段);圣诞没有配色行
    palettes: xmas ? [] : ATMOSPHERES.map((a) => ({ value: a.value, label: themeLook.paletteLabel(n.style, a.value), note: n.style === 'STARDUST' ? a.note : '', className: a.className, on: a.value === palette })),
    fonts: themeLook.STORY_FONTS.map((f) => ({ value: f[0], label: f[1], on: f[0] === n.storyFont })),
    // 文字动效:跟随风格(按风格的池子逐段轮换)或选成一种
    textFxs: [{ value: '', label: '跟随风格', on: !n.textFx }].concat(themeLook.TEXT_FX.map((t) => ({ value: t[0], label: t[1], on: t[0] === n.textFx }))),
    // 末世:每章一个时间段(按章节顺序),再点一次取消
    times: n.style !== 'SURVIVAL' ? [] : (chapters || []).map((c, i) => ({ index: i, name: c.name || ('第 ' + (i + 1) + ' 章'),
      options: themeLook.TIMES.map((t) => ({ value: t[0], label: t[1], on: !!n.times && n.times[i] === t[0] })) })),
    // xfer-20261207 HOME:通用外观项(任何主题可配,圣诞不在其中)。每行第一格「跟随风格 / 跟随主题」= 不设。
    extras: extraRows(n),
    // 样张:弹窗材质 + 答对记号 + 按压,按「实际会用哪一款」(设了用设的,否则跟随风格)画,点选即变
    sample: { pop: themeLook.skinOf(n, 'pop').toLowerCase(), answer: themeLook.skinOf(n, 'answer').toLowerCase(), plain: n.press === 'PLAIN' },
    summary: (xmas ? XMAS_TILE.label : style.label + ' · ' + themeLook.paletteLabel(n.style, palette)) + ' · ' + label(themeLook.STORY_FONTS, n.storyFont),
  };
}

const data = { lookSheetShow: false, lookView: view(null) };

const methods = {
  _refreshLookView() { this.setData({ lookView: view(this.data.formData.look, this.data.formData.chapters) }); },
  openLookEditor() { this._refreshLookView(); this.setData({ lookSheetShow: true, 'mounted.look': true }); },
  closeLookEditor() { this.setData({ lookSheetShow: false }); },
  _patchLook(fn) {
    const n = themeLook.normalizeLook(this.data.formData.look);
    fn(n);
    const raw = themeLook.serializeLook(n);
    this.setData({ 'formData.look': raw, lookView: view(raw, this.data.formData.chapters) });
  },
  // 换风格:参数换成新风格的默认,主题配色与字体保留;转场始终跟随风格
  onLookStyle(e) {
    const v = e.currentTarget.dataset.value;
    if (v === XMAS_TILE.value) {
      if (!themeLook.isXmas(themeLook.normalizeLook(this.data.formData.look))) return;   // 圣诞不可由作者选上(见 view)
      this._patchLook((n) => { if (n.style !== 'STARDUST') { n.style = 'STARDUST'; n.params = {}; } n.palette = themeLook.XMAS; n.transition = 'AUTO'; });
      return;
    }
    // 从圣诞换回别的风格:配色回黑(XMAS 只属于星尘,同原型 restyle)
    this._patchLook((n) => { if (n.palette === themeLook.XMAS) n.palette = 'DEFAULT'; if (n.style !== v) { n.style = v; n.params = {}; } if (v === 'SURVIVAL') delete n.weather; n.transition = 'AUTO'; });
  },
  onLookParam(e) { const d = e.currentTarget.dataset; this._patchLook((n) => { n.params[d.key] = d.value; }); },
  // 末世的配色就是天气色:选配色时天气参数跟着换成对应天气(作者之后仍可单独改天气)
  onLookPalette(e) {
    const v = e.currentTarget.dataset.value;
    this._patchLook((n) => { n.palette = v; if (n.style === 'SURVIVAL' && themeLook.SURVIVAL_PALETTE_CLIMATE[v]) n.params.climate = themeLook.SURVIVAL_PALETTE_CLIMATE[v]; });
  },
  // 通用外观项:空值 = 跟随(删掉这一项);「开场云层 开」「按压 回弹」是默认,也删掉,存最短
  onLookExtra(e) {
    const d = e.currentTarget.dataset;
    this._patchLook((n) => { if (d.value && !(d.key === 'intro' && d.value === 'ON') && !(d.key === 'press' && d.value === 'SPRING')) n[d.key] = d.value; else delete n[d.key]; });
  },
  onLookFont(e) { const v = e.currentTarget.dataset.value; this._patchLook((n) => { n.storyFont = v; }); },
  onLookTextFx(e) { const v = e.currentTarget.dataset.value; this._patchLook((n) => { if (v) n.textFx = v; else delete n.textFx; }); },
  onLookTime(e) {
    const d = e.currentTarget.dataset, i = Number(d.index);
    this._patchLook((n) => { const t = (n.times || []).slice(); while (t.length <= i) t.push(''); t[i] = t[i] === d.value ? '' : d.value; n.times = t; });
  },
  /** 保存 payload 用：与默认相同时上送空串（= 默认风格）。 */
  _lookPayload() { return themeLook.serializeLook(this.data.formData.look); },
};

module.exports = { data, methods, view };
