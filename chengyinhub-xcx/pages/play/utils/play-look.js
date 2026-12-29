const protoWorld = require('./proto-world.js');
const { badgeLook } = require('./cast-play.js');
// 主题画面风格在玩家页的两个入口(theme-look.js 读 / look-transition 转场)。从 index.js 抽出:
// 那个文件的 UI 门禁基线按行号登记,新方法放这里,index.js 只留单行挂钩,行号不动。
const themeLook = require('./theme-look.js');
const { LEGACY_ALIAS } = require('../../../utils/chapter-atmosphere.js');
const mapStyle = require('../../../utils/map-style.js');
const storyResume = require('./story-resume.js');
const readingMotion = require('./reading-motion.js');
const lookColors = require('./look-colors.js');
const cityBg = require('./city-bg.js');
const { haptic } = require('../../../utils/motion.js');
const paperFont = require('./paper-font.js');
const { isCarol } = require('../../../utils/xmas-gate.js');
const { holdAccelerometer } = require('../../../utils/play-shake.js');
const PF = require('./perf-flags.js');   // 阅读面效果构建期开关(textfx / bgfx)
const { motionScale } = require('../../../utils/motion-scale.js');   // 慢放:页根写 --mk,故事正文的显形时长 × 它
const motionAsk = require('./motion-ask.js');
const TYPED_MAX = 400;
const FLY_HOLD_MS = 700;
const BG_FADE_MS = 350;
/** 同一批显形逐条错开(秒,写进 --d):阅读面 read-stagger 档。 */
const READ_STAGGER_S = readingMotion.READ_STAGGER_MS / 1000;
/** 抬手前这么久内还在滚 = 这是一次拖动 / 惯性,不是点。 */
const READ_TAP_SCROLL_MS = 150;
/** 段落显形还在进行的窗口:最近一次显形开始后这么久内的点击只落定文字(见 skipReveal / onStoryTap)。
 *  业主定原型优先(2026-12-07):纸本一笔一笔、星尘对焦都超过原来的 900ms,点一下在写完之前只落定、不翻页。 */
const REVEAL_BUSY_MS = 2600;

/** CG-ALL-23:一段正文的「打字身份」= 章 id + 段序 + 文字摘要。文字改了就是另一段,会重新逐字打一遍。 */
function typedKey(chapterId, i, text) {
  let h = 0;
  const str = String(text || '');
  for (let k = 0; k < str.length; k += 1) h = (h * 31 + str.charCodeAt(k)) | 0;
  return String(chapterId == null ? '' : chapterId) + ':' + i + ':' + str.length + ':' + (h >>> 0).toString(36);
}
const PUNCT = /^[,.!?;:，。！？；：、」』）)…—]$/;
/** L01-037:逐字特效的上限 —— 每章前 CHAR_FX_HEAD 段照旧逐字;之后超过 CHAR_FX_MAX_LEN 字的段改整段浮现。 */
const CHAR_FX_HEAD = 3, CHAR_FX_MAX_LEN = 120;
// 1.06(12-17 实测上海圣诞颂歌一章 150 段逐字 = 5899 个字节点,每次 setData 160ms,真机点不动):每章逐字总量封顶,超出的段整段浮现
const CHAR_FX_BUDGET = 400;
const GLYPH = 'ｱｲｳｴｵｶｷｸｹｺ01#%&*<>/=+';
/** r17-L07:解码每拍除还原的那个字外,最多再换几个乱码字(保留闪动感,单次 setData 只有几十字节)。 */
const DECODE_FLICKER = 3;
/** 原型 intro.js revealText / paper.js paperWrite:跟随外观(作者没单选动效)时,每种外观只有一种显形 ——
 *  星尘一行一行对焦、纸本一笔一笔写、末世在玻璃上凝出来、城市打字。作者在 look_json 里单选了 textFx 的仍用它选的。
 *  mist 只是显示用的类名(.tfx--mist),不进 look_json。 */
const LOOK_FX = { STARDUST: 'gather', PAPER: 'type', SURVIVAL: 'mist', CYBER: 'type' };
/** 一行大约多少字(正文 31rpx、栏宽 634rpx):星尘按行错开对焦用,量不到真实折行时的近似。 */
const LINE_CHARS = 20;
/** 弹簧取样(原型 spring.js spring2:x 用 k / c,y 用 0.78k / 0.88c,步长 1/240s),每 1/60s 取一帧,给 this.animate 当关键帧。 */
function springSamples(k, c) {
  const out = []; let x = 0, y = 0, vx = 0, vy = 0;
  for (let i = 0; i < 600; i += 1) {
    vx += (-k * (x - 1) - c * vx) / 240; vy += (-k * 0.78 * (y - 1) - c * 0.88 * vy) / 240; x += vx / 240; y += vy / 240;
    if (i % 4 === 3) out.push([x, y]);
    if (Math.abs(x - 1) + Math.abs(y - 1) + Math.abs(vx) + Math.abs(vy) < 0.002) break;
  }
  out.push([1, 1]);
  return out;
}
function pageGone(page) { return !page || page._playDisposed || page._unloaded || page._detached; }

function methods() {
  // 写成 const 对象再返回:台账 / 处理器门禁(xcx-scan)只扫模块里 `const X = {` 的键
  const api = {
    /** parity-20261207 原型 showBrief(出发前):有外观的主题,开场页换成原型的「出发前」版式 —— 眉标「出发前 · 午后」、
     *  大标题、副标题、一排读数(分钟 / 公里 / 站 / 章)、第一站;没外观(老主题)仍是封面版。只放拿得到的真读数。 */
    _introBrief() {
      const look = this._look, rmAsk = motionAsk.ask();   // r17-L20 P1-4:没存过动效偏好就在出发前问一次(utils/motion-ask.js);建议打开时本局先按减少
      if (rmAsk && rmAsk.on && !this.data.reducedMotion) this.setData({ reducedMotion: true });
      if (!look || look.legacy || !look.style) return { brief: false, rmAsk };
      const nodes = this.data.nodes || [], meta = this._topicMeta || {}, first = nodes[0] || null;
      const chapters = (this.data.chapterCards || []).filter((c) => c && !c.opening && !c.ending).length;
      const stats = [
        meta.totalTime ? { v: String(Math.round(meta.totalTime / 60)), k: '分钟' } : null,
        meta.totalMileage ? { v: String(meta.totalMileage), k: '公里' } : null,
        nodes.length ? { v: String(nodes.length), k: '站' } : null,
        chapters ? { v: String(chapters), k: '章' } : null,
      ].filter(Boolean);
      const times = (look.times || []).map((t) => String(t).toLowerCase());
      const when = { noon: '正午', dusk: '黄昏', night: '入夜' }[times[0]] || '午后';
      // 末世:原型出发前的底是本配色的天气天色(weather.js WX[WEATHER_OF[pal]].sky),与雾门同一组色
      const sky = String(look.style).toUpperCase() === 'SURVIVAL' ? protoWorld.WX[protoWorld.WEATHER_OF[String(look.palette || '').toUpperCase()] || 'storm'].sky : null;
      const base = { brief: true, sky: sky ? 'background:linear-gradient(180deg,' + sky.join(',') + ');' : '', kick: '出发前 · ' + when + (meta.city ? ' · ' + meta.city : ''), stats, firstName: first ? String(first.name || '') : '', firstAddr: first && !first.addressHidden ? String(first.address || '') : '' };
      // parity2:原型 showBrief 的读数(年 / 视角 / 领路角色)与路线清单的 km;顺手去取路线清单、画背景
      if (this._flyPrep) this._flyPrep();
      base.rmAsk = rmAsk;
      return Object.assign(base, this._briefExtra ? this._briefExtra(look, base) : {});
    },
    /** 开了掷骰没有出发页:只留它顺手做的两件 —— 动效偏好没问过的先照建议、去取路线图 */
    _introSkip() {
      const look = this._look, ask = motionAsk.ask(), brief = !!(look && !look.legacy && look.style);
      if (ask && ask.on && !this.data.reducedMotion) this.setData({ reducedMotion: true });
      if ((brief || (this.data.dice || {}).on) && this._flyPrep) this._flyPrep();   // 开了掷骰的没配外观也有路线图
      return { show: false, brief };
    },
    // BUG-17 2026-12-20:远景画布逐帧(_protoWorldFrame / _wxLive / _fallWx)早已没有调用方(index.wxml 无远景画布),删掉;playkit 活天气模块随之不再随包
    /** 读不懂的值回落默认(星尘 + 光圈 + 手写),老主题外观不变。 */
    _applyLook(raw, run) {
      // 没配过风格的老主题:标 legacy,星尘的新银河不套上去,原来的浮尘与场景光照旧
      const look = Object.assign(themeLook.normalizeLook(raw), raw ? {} : { legacy: true });
      if (run?.enabled === true && !this.data.carol && !isCarol(this.data.topicId) && !themeLook.isXmas(look)) look.dice = true;   // 开了掷骰:主色跟掷骰那一层(look-colors.js、look-tokens.wxss 的 look-dice)
      const was = this._lookKey;
      this._look = look;
      this._lookKey = JSON.stringify(look);
      if (this._skyReset) this._skyReset();   // Skyline:外观换了,背景层节点重建,下次量完重挂 worklet
      // lookOn:选过风格的主题,故事流才铺章节 / 主题配色的底(老主题保持纯黑故事背景)
      this.setData({ mk: motionScale(), lookPlain: look.press === 'PLAIN', lookClass: badgeLook(themeLook.lookClass(look) + (look.dice ? (/\blook-palette--/.test(themeLook.lookClass(look)) ? '' : ' look-palette--default') + ' look-dice' : ''), this.data.castUnread, this.data.carol), lookTransition: themeLook.resolveTransition(look), lookOn: !look.legacy, ...(look.dice && was === this._lookKey && this.data.worldFit ? {} : { ...(this.data.worldFit ? { worldFit: '' } : {}), lookCity: cityBg.cityBgFor(look, 0), lookCityVideo: PF.has('bgfx') ? '' : cityBg.cityVideoFor(look), lookCityCredit: cityBg.CREDIT, lookWorld: protoWorld.handles(look), lookDepth: protoWorld.depthOf(look), ...(look.dice ? { lookCity: '', lookCityVideo: '' } : {}) }), lookSheet: !look.legacy && String(look.style).toUpperCase() === 'PAPER', lookGlass: !look.legacy && String(look.style).toUpperCase() === 'SURVIVAL' && !(look.dice && was === this._lookKey && this.data.worldFit), worldBg: look.dice && was === this._lookKey ? this.data.worldBg || '' : '', wfxKind: PF.has('wfx') ? '' : protoWorld.particlesFor(look, themeLook.chapterLook(look, 0).weather), wfxDots: (this._diceDots || protoWorld.dotsFor)(protoWorld.particlesFor(look, themeLook.chapterLook(look, 0).weather)), lookStar: !look.legacy && String(look.style).toUpperCase() === 'STARDUST' && String(look.palette || '').toUpperCase() !== 'XMAS' && !this.data.reducedMotion });   // parity-20261207 lookWorld:阅读面背景走原型 World(utils/proto-world.js)   // xfer-20261207 城市街景静帧(OSS)
      if (this._skyIco) this._skyIco();   // Skyline:图标是预上色的 SVG,外观换了重算颜色(story-sky.js)
      if (!look.dice) paperFont.ensurePaperFont(this.data.lookClass);   // 掷骰字体由 _diceBoot 核对本局后加载
      this._applyMapLook(look);
      this._syncCityFrame();
    },
    onCityVideoError() { this._cityVideoFailed = true; if (this.data.lookCityVideo) this.setData({ lookCityVideo: '' }); },
    /** 城市静帧按章轮换(第 i 章取 i % 3 帧)。routes16 E2 §3:路线有自己的章节图 / 封面就铺自己的(霓虹的罩层 / 配色照旧),
     *  东京静帧只做兜底;东京循环片与 CC 署名只跟东京图出现 */
    _syncCityFrame() {
      const look = this._look, d = this.data || {};
      if (!look || look.legacy || look.style !== 'CYBER' || look.dice) return;   // 开了掷骰的铺场景图，不许露封面
      const own = cityBg.ownBgFor(this._stationImageCtx, (d.chapter || {}).id);
      const url = own || cityBg.cityBgFor(look, cityBg.frameForChapter(d.chapterCards, (d.chapter || {}).id));
      const patch = { lookCity: url, lookCityCredit: own ? '' : cityBg.CREDIT, lookCityVideo: own || this._cityVideoFailed || PF.has('bgfx') ? '' : cityBg.cityVideoFor(look) };
      const bgChanged = patch.lookCity !== d.lookCity;
      if (Object.keys(patch).some((k) => patch[k] !== d[k])) {
        this.setData(patch);
        if (bgChanged) this._fadeChapterBg('.look-city');
      }
    },
    /** 章节背景切换:只做 opacity 交叉淡入(减弱动态时跳过)。 */
    _fadeChapterBg(selector) {
      const d = this.data || {};
      if (d.reducedMotion || typeof this.animate !== 'function' || this.renderer === 'skyline') return;
      this.animate(selector || '.look-tint', [{ opacity: 0 }, { opacity: 1 }], BG_FADE_MS, () => {
        if (!pageGone(this) && typeof this.clearAnimation === 'function') this.clearAnimation(selector || '.look-tint', { opacity: true }, () => {});
      });
    },
    /** 故事地图飞入:铺好(全景)后停一拍,平移到下一站再拉近一级;平面 */
    _mapFlyIn() {
      const d = this.data || {}, n = d.nextNode, lat = n && Number(n.lat), lng = n && Number(n.lng);
      this._flyPlan = d.reducedMotion || d.teamFollowKey || !lat || !lng ? null : { lat, lng };
    },
    onStoryMapUpdated() {
      if (this.onRoadRegion) this.onRoadRegion();
      const plan = this._flyPlan;
      if (!plan) return;
      this._flyPlan = null;
      clearTimeout(this._flyTimer);
      this._flyTimer = setTimeout(() => {
        const on = () => !pageGone(this) && this.data.storyMap, map = on() && this.selectComponent('#storyMap'), ctx = map && map.getMapContext();
        if (!ctx || !ctx.moveToLocation) return;
        try {
          ctx.moveToLocation({ latitude: plan.lat, longitude: plan.lng, complete: () => { if (on() && ctx.getScale) ctx.getScale({ success: (r) => { if (on()) map.zoomTo(Math.round(r.scale) + 1); } }); } });
        } catch (e) { /* 老基础库 */ }
      }, FLY_HOLD_MS);
    },
    /** 第九轮 m4 第 2 项:底图按外观选(纸本 paper、夜城 2077、其余 black)。layer-style 不能运行时改:
     *  第一次外观落定才放地图出来;同一页里外观真变了,先撤地图、下一拍按新样式重建,不在旧图上改属性。 */
    _applyMapLook(look) {
      const kind = mapStyle.kindForLook(look), next = mapStyle.mapStyleFor(kind), tone = mapStyle.mapToneFor(kind);
      const d = this.data || {};
      const same = d.fmSubkey === next.subkey && d.fmLayerStyle === next.layerStyle;
      const patch = { fmSubkey: next.subkey, fmLayerStyle: next.layerStyle, fmTone: tone, fmPalette: (look && !look.legacy && look.palette) || '', fmStyleReady: true };
      if (same || !d.fmStyleReady) { this.setData(patch); return; }
      this.setData({ fmStyleReady: false });
      const later = typeof wx !== 'undefined' && wx.nextTick ? wx.nextTick : (fn) => setTimeout(fn, 0);
      later(() => { if (!this._playDisposed) this.setData(patch); });
    },
    /** 阅读面保留章色；没配或无效时沿用主题。 */
    _themePalette(chapterPreset) {
      const look = this._look;
      if (look && !look.legacy && !this.data.carol && !themeLook.isXmas(look)) {
        const value = String(chapterPreset || '').trim().toUpperCase();
        const palette = LEGACY_ALIAS[value] || value;
        if (themeLook.PALETTES.some(pair => pair[0] === palette)) return palette;
      }
      return (look && look.palette) || chapterPreset;
    },
    /** 第 i 章的时间段 + 天气类(theme-look chapterLook:章节设了用章节的,否则用主题的 tod / weather)。
     *  proto-1208 theme 车道:所有风格都有(原先只有末世的时间段);老主题(没配风格)不加。 */
    _chapterTime(i) {
      const look = this._look;
      if (!look || look.legacy) return '';
      const c = themeLook.chapterLook(look, i);
      return (c.tod ? ' look-time--' + c.tod.toLowerCase() : '') + (c.weather ? ' look-wx--' + c.weather.toLowerCase() : '');
    },
    /** 当前章节的天气(读章节类里的 look-wx--*,与 _chapterTime 同源);没设 = ''。 */
    _chapterWeather() {
      const d = this.data || {};
      const tone = !d.carol && d.chapterFull && d.storyTone;
      const m = /look-wx--(\w+)/.exec(String(tone || (d.chapter || {}).atmosphereClass || ''));
      return m ? m[1].toUpperCase() : '';
    },
    /** 换章后字后漂浮物跟着本章天气换(最多每 300ms 看一次)。 */
    _syncChapterWx(now) {
      const d = this.data;
      const look = d.chapterFull && !d.carol && this._storyBase === this._look && this._storyLook || this._look;
      if (!look || look.legacy || now - (this._wxSyncAt || 0) < 300) return;
      this._wxSyncAt = now;
      const kind = protoWorld.particlesFor(look, this._chapterWeather());
      if (kind === ((this.data || {}).wfxKind || '')) return;
      this._wxKind = '';
      if (PF.has('wfx')) return;
      this.setData({ wfxKind: kind, wfxDots: (this._diceDots || protoWorld.dotsFor)(kind) }, () => { if (this._skyDots) this._skyDots(); });   // Skyline:漂浮物 worklet 重挂(story-sky.js)
    },
    /** 雷暴打闪:字跟着亮一下(远景画布已经整屏闪过);同一道闪只照一次。 */
    _lookLightUp(flashAt) {
      if (!flashAt || flashAt === this._litAt) return;
      this._litAt = flashAt;
      this.setData({ lookLit: true });
      clearTimeout(this._litTimer);
      this._litTimer = setTimeout(() => { if (!pageGone(this)) this.setData({ lookLit: false }); }, 420);
    },
    /** 故事正文第 i 段的文字动效(选过风格的主题才有):fx = 动效名;逐字类再给 chars(标点粘在前一个字上,不会单独掉到行首)。 */
    _textFx(item, i) {
      const look = this._look;
      if (i === 0) { this._textSeq = -1; this._textChars = 0; }   // 每章从第一段重新数(轮换只数正文段;逐字总量也从头数)
      if (!look || look.legacy || !item || item.kind !== 'text' || !item.text || PF.has('textfx')) return {};
      this._textSeq = (this._textSeq == null ? -1 : this._textSeq) + 1;
      const st = String(look.style || '').toUpperCase(), follow = !look.textFx && LOOK_FX[st];
      const fx = follow || themeLook.textFxFor(look, this._textSeq);
      // CG-ALL-23:这一局里已经逐字打出过的段,再进故事流(如完成第 1 站后)直接显示全文
      const tk = typedKey((this.data && this.data.chapter || {}).id, i, item.text);
      if (this._isTyped(tk)) return {};
      if (fx !== 'mist' && !themeLook.textFxChars(fx)) return { fx, typedKey: tk };
      // L01-037(业主 2026-11-24 默认 A):逐字特效只给每章前几段或较短的段,其余长段改用整段「浮现」,长章节不再每个字一个节点
      if (this._textSeq >= CHAR_FX_HEAD && Array.from(item.text).length > CHAR_FX_MAX_LEN) return { fx: 'rise', typedKey: tk };
      if (this._textSeq >= CHAR_FX_HEAD && (this._textChars || 0) >= CHAR_FX_BUDGET) return { fx: 'rise', typedKey: tk };
      const parts = Array.from(item.text).reduce((acc, ch) => { if (acc.length && PUNCT.test(ch)) acc[acc.length - 1] += ch; else acc.push(ch); return acc; }, []);
      // 纸本的笔在逗号后停一拍、句号后停更久(原型 paperWrite:， 120ms、。 230ms)。--i 是累计笔划,CSS 乘 46ms。
      const pen = fx === 'type' || fx === 'ink' || fx === 'drop';
      // 原型的节奏(--i 的单位是 CSS 里那一步的毫秒数:type / ink / drop 46ms,gather 14ms,mist 1ms):
      //   纸本 paperWrite 滑进屏时 speed 2.4 → 每字 50/√2.4 ≈ 32ms × (0.78~1.28),标点 × 0.45 后再停 120 / 230ms ÷ √2.4;
      //   城市 revealText:每字 18~52ms、标点 120ms,÷ 1.8;星尘:整行一起对焦,行间 max(140, 字数 × 14 ÷ 1.6)ms;
      //   末世:整段 span = min(1400, 500 + n × 9) ÷ 1.4,每字在 0.45 顺序 + 0.55 随机里凝出来。
      this._textChars = (this._textChars || 0) + parts.length;
      const n = parts.length, span = Math.min(1400, 500 + n * 9) / 1.4, lineGap = Math.max(140, LINE_CHARS * 14 / 1.6);
      let acc = 0, ms = 0;
      const chars = parts.map((ch, k) => {
        const a = Math.random() * 6.283, dist = 30 + Math.random() * 50;
        const stop = /[。！？…]/.test(ch), pause = /[，、；：,.]/.test(ch);
        let i = pen ? acc : k, w = 0;
        // motion-story 1/4:笔在这个字里走多久(--w,ms)—— 原型 paperWrite 每行一条 clip,关键帧逐字推进、字内先快后落;这里每字一条 clip 走 w
        if (follow && st === 'PAPER') { i = ms / 46; w = 32.3 * (stop || pause ? 0.45 : 0.78 + Math.random() * 0.5); ms += w + (stop ? 148 : pause ? 77 : 0); }
        else if (follow && st === 'CYBER') { i = ms / 46; ms += (stop || pause ? 120 : 18 + Math.random() * 34) / 1.8; }
        else if (follow && st === 'STARDUST') i = Math.floor(k / LINE_CHARS) * lineGap / 14;
        else if (fx === 'mist') i = (k / n) * span * 0.45 + Math.random() * span * 0.55;
        const rec = { k, i: typeof i === 'number' && i % 1 ? +i.toFixed(2) : i, ch, r: Math.random().toFixed(3), dx: (Math.cos(a) * dist).toFixed(1), dy: (Math.sin(a) * dist).toFixed(1), w: +w.toFixed(1) };
        acc += pen ? (stop ? 6 : pause ? 4 : 1) : 1;
        return rec;
      });
      // 末世:整段从模糊里清出来的时长 = span + 500(原型 revealText survival 的 --mist)
      return fx === 'mist' ? { fx, typedKey: tk, chars, mist: Math.round(span + 500) } : { fx, typedKey: tk, chars };
    },
    /** 本局读过(打完)的段:内存一份 + 续玩存储一份(按账号 + 局号隔离,预览不存)。 */
    _typedSet() {
      const scope = this._runSessionScope ? this._runSessionScope() : null;
      const owner = scope ? [scope.memberId, scope.topicId, scope.routeSessionId].join('|') : '';
      if (!this._typed || this._typedOwner !== owner) {   // 换了一局 / 换了账号:不带上一局的已读
        const saved = this.data && this.data.isPreview ? [] : (storyResume.read(scope).typed || []);
        this._typed = new Set(Array.isArray(saved) ? saved : []);
        this._typedOwner = owner;
      }
      return this._typed;
    },
    _isTyped(key) { return !!key && this._typedSet().has(key); },
    _markTyped(key) {
      if (!key) return;
      const set = this._typedSet();
      if (set.has(key)) return;
      set.add(key);
      if (this.data && this.data.isPreview) return;
      const list = Array.from(set).slice(-TYPED_MAX);
      storyResume.patch(this._runSessionScope ? this._runSessionScope() : null, { typed: list });
    },
    /** 解码:这一段刚滑进屏幕时,单字先显示成乱码,再一个一个解出来(原型夜城 revealText:普通字约 36ms,标点 120ms)。
     *  r17-L07(c5 P0-1):第一拍整段写一次乱码,之后每拍只按路径写刚还原的那个字 + 至多 DECODE_FLICKER 个乱码换字,
     *  不再每 36ms 把整段 chars[] 重发一遍(120 字一段原来约 1MB 过桥,O(n²))。官方 setData 指引:避免频繁、单次数据要小、列表用路径更新
     *  (developers.weixin.qq.com/miniprogram/dev/framework/performance/tips/runtime_setData.html)。
     *  页面切后台(onHide → _settleDecode)不再空转:直接落定原文。 */
    _decodeLine(i) {
      const key = 'chapterParas[' + i + '].chars', para = (this.data.chapterParas || [])[i];
      if (!para || !para.chars || this.data.reducedMotion) return;
      this._decodeReal = this._decodeReal || {};
      // 原文记一份:上一轮还没还原完就又滑进来 / 点一下即走完,都按它落定,不把乱码当原文
      const kept = this._decodeReal[i], real = kept && kept.text === para.text ? kept.real : para.chars.map((c) => c.ch);
      this._decodeReal[i] = { text: para.text, real };
      clearTimeout((this._decodeTimers || {})[i]); this._decodeTimers = this._decodeTimers || {};
      const n = real.length, glyph = () => GLYPH[(Math.random() * GLYPH.length) | 0];
      const tick = (k) => {
        if (pageGone(this)) { delete this._decodeTimers[i]; return; }
        const paraNow = (this.data.chapterParas || [])[i];
        // 段被重建(换章 / 文字变了 / 字数变了):路径写会落到别的段上,停手
        if (!paraNow || !paraNow.chars || paraNow.text !== para.text || paraNow.chars.length !== n) { delete this._decodeTimers[i]; return; }
        let patch;
        if (k === 0) patch = { [key]: paraNow.chars.map((c) => Object.assign({}, c, { ch: glyph(), raw: true })) };
        else {
          patch = { [key + '[' + (k - 1) + '].ch']: real[k - 1], [key + '[' + (k - 1) + '].raw']: false };
          for (let f = 0; f < DECODE_FLICKER && k + f < n; f += 1) patch[key + '[' + (k + ((Math.random() * (n - k)) | 0)) + '].ch'] = glyph();
        }
        this.setData(patch);
        if (k < n) {
          const wait = /[，。、；：！？…]/.test(real[k] || '') ? 120 : 36;
          this._decodeTimers[i] = setTimeout(() => tick(k + 1), wait);
        } else delete this._decodeTimers[i];
      };
      tick(0);
    },
    /** 正在解码的段全部落定原文、停掉计时(点一下即走完 / 页面切后台共用)。返回落定了几段。 */
    _settleDecode() {
      const timers = this._decodeTimers || {}, ids = Object.keys(timers);
      ids.forEach((i) => {
        clearTimeout(timers[i]);
        const para = (this.data.chapterParas || [])[i];
        const kept = (this._decodeReal || {})[i], real = kept && para && kept.text === para.text ? kept.real : null;
        if (para && para.chars && real) this.setData({ ['chapterParas[' + i + '].chars']: para.chars.map((c, j) => Object.assign({}, c, { ch: real[j], raw: false })) });
      });
      this._decodeTimers = {};
      this._decodeReal = {};   // c5 P2-3:原文只在解码途中有用,落定后不再留着
      return ids.length;
    },
    /** 章节图点开看大图(原型 core.js lightbox):图从它在正文里的位置长出来(弹簧 k230 / c20),落定后才出图说。
     *  返回 true = 这一下点在章节图上、已接走。先记下小图的位置,大图载入后(onHeroPicLoad)量它的落点再起弹簧;减少动态效果时直接显示。 */
    openHeroPic(e) {
      const ds = (e && e.target && e.target.dataset) || {};   // 由正文面的 onStoryTap 转进来:点中的是带 data-hero 的那张图才算
      if (!ds.hero || !this.data.lookOn) return false;
      if ((this.data.heroBox || {}).show) return true;
      const show = (from) => { this._heroFrom = from || null; this.setData({ heroBox: { show: true, on: false, url: ds.hero, cap: String(ds.cap || '') } }); };
      if (typeof wx === 'undefined' || !wx.createSelectorQuery) { show(null); return true; }
      const y = e && e.detail && Number(e.detail.y);   // proto/read-r7:正文里不止一张图,从点中的那一张长出来
      const seen = this._sky ? Object.keys(this._skySeen || {}) : null;   // Skyline:只量在屏行里的图(列表项按需渲染,story-sky.js)
      let hq = wx.createSelectorQuery();
      if (seen) seen.forEach((id) => { hq = hq.select('#' + id + ' .hero').boundingClientRect(); }); else hq = hq.selectAll('.hero').boundingClientRect();
      hq.exec((res) => {
        const rs = seen ? (res || []).filter(Boolean) : (res && res[0]) || [], hit = rs.find((r) => r && y >= r.top && y <= r.bottom);
        // routes16 五轮(安卓真机:从票夹重进、恢复滚动后点章末「轻点 · 去下一站」却打开了上面那张证据图):恢复滚动后渲染层的点中目标会停在旧位置。
        // 点的那一处其实没有任何图 = 目标过期:不开大图,按章末那一行走(没到章末 onStoryDone 自己不动)
        if (!hit && y === y && rs.length) return this.onStoryDone();   // y === y:有点按坐标(不是 NaN)
        show(hit || rs[0]);
      });
      return true;
    },
    onHeroPicLoad() {
      const box = this.data.heroBox || {};
      if (!box.show || box.on) return;
      if (this._heroGrow && this._heroGrow(this._heroFrom)) return;
      const from = this._heroFrom, still = !!this.data.reducedMotion || !from || !from.width || typeof this.animate !== 'function' || this.renderer === 'skyline' || typeof wx === 'undefined' || !wx.createSelectorQuery;
      if (still) { this.setData({ 'heroBox.on': true }); return; }
      wx.createSelectorQuery().select('.lbx__img').boundingClientRect().exec((res) => {
        const to = res && res[0];
        if (pageGone(this) || !(this.data.heroBox || {}).show) return;
        if (!to || !to.width) { this.setData({ 'heroBox.on': true }); return; }
        const dx = from.left + from.width / 2 - (to.left + to.width / 2), dy = from.top + from.height / 2 - (to.top + to.height / 2), s0 = from.width / to.width;
        const q = springSamples(230, 20), last = q.length - 1;
        const frames = [{ offset: 0, translateX: dx, translateY: dy, scale: [s0, s0] }].concat(q.map((p, i) => {
          const s = s0 + (1 - s0) * p[0];
          return { offset: (i + 1) / (last + 1), translateX: +(dx * (1 - p[0])).toFixed(1), translateY: +(dy * (1 - p[1])).toFixed(1), scale: [+s.toFixed(4), +s.toFixed(4)] };
        }));
        this.setData({ 'heroBox.on': true });
        this.animate('.lbx__img', frames, Math.round((last + 1) * 1000 / 60), () => {
          if (!pageGone(this)) this.clearAnimation('.lbx__img', { translateX: true, translateY: true, scale: true }, () => {});
        });
      });
    },
    closeHeroPic() {
      if (!(this.data.heroBox || {}).show) return;
      this.setData({ 'heroBox.on': false });
      clearTimeout(this._heroTimer);
      this._heroTimer = setTimeout(() => { if (!pageGone(this)) this.setData({ heroBox: { show: false, on: false, url: '', cap: '' } }); }, this.data.reducedMotion ? 0 : 320);
    },
    /** AU-B2 留白仪式中切到后台再回来:onHide 已经停了加速度计和计时,这里按当时的方式接上 ——
     *  手动模式继续数,感应模式重新听「正面朝下」;已读的秒数不清零。 */
    _resumeFaceDownRitual() {
      const st = this.data.faceDown;
      if (!st || !st.show || st.done || this._faceDownAccel || this._faceDownTimer) return;
      if (st.fallbackMode) { this.setData({ 'faceDown.active': true }); this._tickFaceDown(); return; }
      if (st.active) this.setData({ 'faceDown.active': false });
      if (typeof wx === 'undefined' || typeof wx.onAccelerometerChange !== 'function') return;
      const onAccel = (res) => {
        const cur = this.data.faceDown;
        if (!cur || !cur.show || cur.done || cur.fallbackMode) return;
        const down = Number(res && res.z) > 0.72;
        if (down === this._faceDownDown) return;
        this._faceDownDown = down;
        this.setData({ 'faceDown.active': down });
        if (down) this._tickFaceDown();
        else if (this._faceDownTimer) { clearInterval(this._faceDownTimer); this._faceDownTimer = null; }
      };
      // routes16 perf 第六轮:走共用的引用计数(返回的是释放函数)。原来存的是监听本身,_stopFaceDownRitual 把它当释放调 → 监听和传感器永远不关,闭包挂住整页
      try { this._faceDownAccel = holdAccelerometer(wx, onAccel); } catch (e) { /* 感应起不来:仍可点「手动开始」 */ }
    },
    /** 「导航去这里」的那一下轻震(原型 core.js openInMaps vibrate(10));三处入口共用。 */
    _navHaptic() { haptic({ type: 'light', reducedMotion: this.data.reducedMotion }); },
    /** z23 过关屏系统返回 = 继续故事(主题挑战 / 试玩由 onAdvancedReady 照常收);true = 已接走 */
    _passBackContinue() {
      const ap = this.data.advancedPlay || {}, pk = this.data.playKit || {};
      if (!ap.show || !ap.node) return false;
      if (pk.kit) return !!pk.readyForBase && (this.continueStoryGame(), true);
      const ag = this._advancedGameComponent();
      return !!ag && ag.continueBase();
    },
    /** AU-06 故事页返回(原型 core.js leaveConfirm):先问一句,选「回到主题」才离开;进度本来就按站存着。 */
    openLeaveConfirm() {
      // 真机 Q107e:章间路线卡在最上面时直接问(原型 vmLeg 返回 → 暂停确认)。底下上一章的玩法还挂着,
      // 走下面两条会「继续故事 / 收玩法」—— 骑行中(_legHold)都是空操作,返回键与左上 ‹ 就什么也不做
      const rf = this.data.routeFly, leg = !!(rf && rf.show && rf.card && rf.card.leg);
      if (!leg && this._passBackContinue && this._passBackContinue()) return;   // z23
      if (!leg && this.data.chapterFull && this.data.playKit.show && this.data.playKit.card) { this.closePlayKit(); return; }   // 真机 Q104a:故事流里出入口卡(拍照审核 · 打开相机)时左上是故事返回 = 收回入口卡回故事,不问要不要离开
      if (!leg && this._diceBack && this._diceBack()) return;   // 掷骰那几屏开着:先回故事
      // 真机 z53 Q110b:走完了、收尾层盖着整页 —— 不再问离开(确认框在它底下,颂歌局 _queueCarol 直接吞掉),返回就回票夹
      if (this.data.showFinish && (this.data.carol || (this.data.xmasFinale || {}).show)) { this.goBackDetail(); return; }
      if (!leg && !this.data.carol && (this.data.dice || {}).on && ((this._runPanels || {}).run || {}).phase === 'DONE') { this.goBackDetail(); return; }   // 这一局走完了：没有「接着走」可说，直接回
      if (this.data.carol && this._queueCarol && this._queueCarol('leave')) return;
      // 真机 Q108f(z50 安卓 Skyline):确认框开了却压在路线飞越底下(看着「没反应」,返回只记一次)。
      // Skyline 下先把路线卡收起(状态留着),确认框必在最上;取消 / 返回关确认框时原样放回,路线卡的返回守卫随之重挂
      if (leg && this.data.sky) { this._legStash = Object.assign({}, rf); this.setData({ 'routeFly.show': false, 'leavePop.show': true, 'leavePop.keep': true }); return; }
      this.setData({ 'leavePop.show': true, 'leavePop.keep': true });
    },
    closeLeaveConfirm() {
      if (!(this.data.leavePop || {}).show) return;
      const legBack = this._legStash; this._legStash = null;
      if (legBack) { this.setData({ 'leavePop.show': false, 'leavePop.keep': false, routeFly: legBack }); return; }   // Q108f:放回路线卡(确认框直接卸,不等退场)
      if (!this.data.carol) { this.setData({ 'leavePop.show': false }); setTimeout(() => { if (!pageGone(this) && !(this.data.leavePop || {}).show) this.setData({ 'leavePop.keep': false }); }, this.data.reducedMotion ? 0 : 280); return; }
      this.setData({ 'leavePop.show': false, 'leavePop.closing': true });
      setTimeout(() => {
        if (!pageGone(this)) this.setData({ 'leavePop.closing': false, 'leavePop.keep': !!(this.data.leavePop && this.data.leavePop.show) });
      }, this.data.reducedMotion ? 0 : 250); // proto-pop OUT_MS
    },
    /** 「留在故事里」：故事收着的（底下只有一层地图）就打开 */
    _storyAgain() {
      const d = this.data;
      if (!d.carol && d.order === 'read' && !d.chapterFull && !d.showFinish && (d.chapterParas || []).length) this.openChapterFull();
    },
    /** 掷骰故事页的上下渐隐遮罩还挂着 */
    _masked() { const d = this.data; return !!(d.sky && d.chapterFull && d.dice?.on && !d.carol && !d.leavePop.leaving); },
    /** 退页前先卸遮罩：等视图回执再让一帧才走，别让遮罩跟着页面一起退场。true = 这次先别走 */
    _unmaskExit() {
      if (!this._masked()) return false;
      this.setData({ 'leavePop.show': false, 'leavePop.leaving': true }, () => {
        // 逻辑层没有帧回调时，按 60Hz 留足 17ms。
        const back = () => { if (!this._playLeft && !pageGone(this)) this.goBackDetail(); };
        if (typeof requestAnimationFrame === 'function') requestAnimationFrame(back);
        else setTimeout(back, 17);
      });
      return true;
    },
    onLeaveConfirm(e) {
      const leave = !!(e && e.detail && Number(e.detail.value) === 1);
      if (leave && this.data.leavePop.leaving) return;
      if (leave && this._fbLeave) this._fbLeave();   // 没走完就离开 = node_abandon{via:'leave'}
      // 选了离开:同一次 setData 标 leaving,故事页返回守卫不在关确认框的那一拍重新挂上去吃掉 navigateBack
      if (leave) { if (!this._masked()) this.setData({ 'leavePop.show': false, 'leavePop.leaving': true }); } else { this.closeLeaveConfirm(); this._storyAgain(); }
      if (leave && typeof this.goBackDetail === 'function') this.goBackDetail();
    },
    /** 点一下即走完(2026-11-21 业主「读得快的人会着急」):显形 / 逐字 / 解码途中点正文,
     *  在屏的段直接落定、全文可见(.is-read-skip 去掉过渡);不拦这次点击本身(按钮照常响应)。
     *  挂在故事流 scroll-view 的 touchend 上(不是 tap:正文面不是按钮,不该有按压态);
     *  刚滚过(手指拖动 / 惯性)的那次抬手不算点。下一次滚动(_resumeReveal)恢复动效,新滑进来的段照常显形。 */
    skipReveal() {
      if (this._releaseChapterEntrance && this._releaseChapterEntrance()) { this._tapSettledAt = Date.now(); return; }   // AUDIT-PLAY 1.4:这一下只放开章首入场,不往前翻
      this._storyTouchAt = Date.now();   // kit-aim:玩家动过故事流后不再自动对准玩法卡
      if (this._storyAt && Date.now() - this._storyAt < READ_TAP_SCROLL_MS) {
        // 章名已朝旧位置起飞，正文又滑走了：收掉浮字，露出随正文滚动的章名。
        const fly = this.data.dice && this.data.dice.fly;
        if (fly && fly.fly && fly.fly.to && this._wayDone) this._wayDone();
        return;
      }
      const timers = this._decodeTimers || {};
      // 点屏继续(onStoryTap)要知道这一下是不是「只把正在显形的字落定」:是的话这次点不再往前翻
      const busy = Object.keys(timers).length > 0 || (this._revealAt && Date.now() - this._revealAt < REVEAL_BUSY_MS);
      this._tapSettledAt = busy && !this.data.readSkip ? Date.now() : 0;
      this._settleDecode();
      if (!this.data.readSkip) this.setData({ readSkip: true });
      if (this._penT) this._penSkip();   // 掷骰纸本:等着写的几段也一起出来
    },
    _resumeReveal() {
      if (this.data.readSkip) this.setData({ readSkip: false });
    },
    /** 故事流开 / 关时调:记下故事流在不在屏上,状态栏颜色统一由 _syncStatusBar 按最上面那层面来定。 */
    _storyStatusBar(on) {
      this._storyOn = !!on;
      // 章节门还在屏上时收起故事流(返回卡包):这一刻 data 里门还没撤,记下「正在离开」,门不再算浅底面
      this._storyLeaving = !on;
      this._syncStatusBar();
    },
    /** 章节门挂上时调(showChapterGate):门在屏上、故事流还没开始。 */
    _gateStatusBar() {
      this._storyLeaving = false;
      this._syncStatusBar();
    },
    /** 状态栏 / 胶囊前景色:最上面那层整屏面是浅底就黑字,否则白字(look-colors.statusBarLight 一处判定)。
     *  开场页、章节门、故事流、相册、本局完成、完成页开关时都调这一个;颜色没变不重复调微信 API。 */
    _syncStatusBar() {
      const d = this.data || {}, gate = d.chapterGate || {};
      const light = lookColors.statusBarLight({
        pet: this._petLight,   // 宠物模式里按地面顶上的明暗（dice-pet.js）
        look: this._look, chapterPreset: (d.chapter || {}).atmospherePreset,
        intro: !!(d.storyIntro || {}).show, ending: !!(d.previewEnding || {}).show, finish: !!d.showFinish,
        stats: !!(d.startState || {}).show, boot: !!d.bootStage, album: !!(d.album || {}).show,
        gate: !!d.chapterFull && !!gate.show && !this._storyLeaving, held: !!gate.held,
        story: !!this._storyOn, chapterFull: !!d.chapterFull,
      });
      if (light === !!this._barLight || typeof wx === 'undefined' || typeof wx.setNavigationBarColor !== 'function') return;
      this._barLight = light;
      wx.setNavigationBarColor({ frontColor: light ? '#000000' : '#ffffff', backgroundColor: light ? '#ffffff' : '#000000' }); /* ds-ok 微信 API 只收这两个字面色 */
    },
    /** 用风格的转场盖住画面,在完全盖住时执行 swap(换内容),再揭开;转场层不在 / 减动效时直接执行。 */
    _withLookTransition(swap) {
      if (this._lookQuiet) { swap(); return; }   // STORY-FLOW 1211:章末溶解已放过的换章不再盖转场(chapter-dissolve.run 置位)
      const tx = typeof this.selectComponent !== 'function' ? null : this.selectComponent('#lookTx');   // 减弱动态也交给转场层:它只做一次短淡入淡出(2026-12-10 业主)
      if (!tx) { swap(); return; }
      tx.run(swap);
    },
  };
  return api;
}

/** L01-008 / L01-146(业主 2026-11-24 默认 A):低端手机(微信 benchmarkLevel 1–19,与 chapter-flip 粉尘降档同一口径)。
 *  只在这类手机上去掉剧情显形的模糊、外圈地环静止;取不到等级(iOS / DevTools 为 -1 或缺省)按非低端,观感不变。 */
function readLiteDevice() {
  try {
    const info = (wx.getDeviceInfo ? wx.getDeviceInfo() : (wx.getSystemInfoSync ? wx.getSystemInfoSync() : null)) || {};
    const level = Number(info.benchmarkLevel);
    return level > 0 && level < 20;
  } catch (e) { return false; }
}

/** AUDIT-PLAY 1.5 章首入场放开前等多久(原型 intro.js:70-74):章名 200ms 出现,第一段按外观显形 d 毫秒,放开在 300 + min(d, 900) 之后。
 *  d 按原型 revealText 的节奏估:纸本逐行写 46ms/字,夜城打字 ≈35ms/字+200;星尘(≥900)与末世凝珠(≥1077)总是封顶 900;超过 90 字快 1.8 倍。 */
function cinHoldMs(fam, n) {
  const k = n > 90 ? 1.8 : 1;
  return 300 + Math.min(900, fam === 'paper' ? n * 46 / k : fam === 'cyber' ? n * 35 / k + 200 : 900);
}
module.exports = { methods, typedKey, READ_STAGGER_S, readLiteDevice, CHAR_FX_HEAD, CHAR_FX_MAX_LEN, CHAR_FX_BUDGET, LOOK_FX, springSamples, cinHoldMs, FLY_HOLD_MS, BG_FADE_MS };
