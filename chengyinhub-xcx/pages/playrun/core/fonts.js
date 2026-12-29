// 手写字体：出发页就开始叫，叫几次都行，同一个字体只装一次。没下到用系统字体，不拦着做题。
const { loadFont, canUnzip, hasFace } = require('./assets.js');
const { FONT_BASE, fonts } = require('../skins/assets-manifest.js');
const pen = require('../components/q-kit/pen.js');

const PAPER_ONLY = ['CyWenKai']; // 毛笔字每个主题都写，文楷只有纸本用
const of = (look) => fonts.filter((f) => look === 'paper' || !PAPER_ONLY.includes(f.name));

// 回一个数组：装上的给字体名，没装上的给 null
function loadFonts(look) {
  const pages = typeof getCurrentPages === 'function' && getCurrentPages();
  const page = pages && pages[pages.length - 1];
  if (!page?.data?.dice?.on || !page._readFrame || page.data.carol || page._fontReleased) return install(look);
  // 分包入口、故事总控、舞台都来取。只排一份，一律不反过来卡住开局或正文。
  if (page._fontJob) return page._fontJob;
  if (look === 'paper') {
    // 用已注册给当前渲染器的字。初次铺章选定，同一章重铺不换。
    const base = page.data.pfCls || '';
    let chapter, cls;
    page._chapterFont = id => {
      if (cls === undefined || chapter !== id) {
        chapter = id;
        cls = hasFace('CyWenKai') ? base : base + ' pf-wait-kai';
      }
      return cls;
    };
  }
  const ready = new Promise(resolve => {
    page._fontFrame = () => {
      const d = page.data, scene = d.dice.scene;
      const reading = ['boot', 'read', 'off', 'story'].includes(scene);
      if (reading && (d.order !== 'read' || !d.chapterFull || !d.chapterParas?.length ||
          d.chWait || d.chEnter || d.loading || d.bootHold || d.enterIn?.on || d.dice.veil ||
          d.storyIntro?.show || d.routeFly?.show || d.chapterGate?.show || !(d.kitReady || d.kitGrace))) return;
      // WebView 可能先铺段落，滚到位才由观察器露字。纯图片章没有首行可等。
      if (reading && d.chapterParas.some(p => p.kind === 'text' && p.text) &&
          !d.chapterParas.some(p => p.kind === 'text' && p.in && p.text)) return;
      page._fontFrame = null;
      // 续玩等进场动画结束，再让出一帧。开局不等正文。
      setTimeout(resolve, reading ? 32 : 0);
    };
    if (page.data.dice.scene !== 'boot') page._fontFrame();
  });
  page._fontJob = ready.then(() => {
    page._fontReleased = true;
    return page._playDisposed || page._playLeft || !page.data.dice.on ? [] : install(look);
  });
  return page._fontJob;
}

function install(look) {
  const clock = typeof getApp === 'function' && getApp()?.globalData?._firstClock;
  if (clock) clock.mark('fonts');
  const job = Promise.all(of(look).map((f) => loadFont({ family: f.name, base: FONT_BASE, path: f.files[0].file, bytes: f.files[0].bytes })));
  if (clock) job.then(names => clock.mark(names.every(Boolean) ? 'fontsReady' : 'fontFallback'), () => clock.mark('fontFallback'));
  return job;
}

// ---------- 题里画在画布上的手写字：字体没到先空着，到了再写 ----------
const WAIT = 2500; // 最多等多久（毫秒）。怎么定的见 docs/dice-audit/q-face/字体.md
let now = {}, turn = 0, sub = false, tired = false;
// 这台手机能不能自己描字；不能就没什么好等的
const able = () => typeof wx !== 'undefined' && canUnzip(wx);

/**
 * 各题开题时叫。ask 是哪一道题，again 重新排一遍字。回一个数，放进开题的 key 里，字体到了它会变。
 * 同一道题只等一回：等到了重排一次；等不到就用后面的字体，这一题里不再换，下一题再用上。
 */
function hold(ask, look, again) {
  if (ask === now.ask && look === now.look) {
    if (now.again) now.again = again;
    return turn;
  }
  clearTimeout(now.timer);
  now.again = null;
  const mine = now = { ask, look };
  const lack = () => of(look).map((f) => f.name).filter((n) => !pen.has(n));
  pen.shut([]); pen.wait([]); sub = false;
  if (!lack().length || !able()) return turn;
  const end = (late) => {
    if (now !== mine || mine.end) return;
    mine.end = true; clearTimeout(mine.timer);
    const no = lack(), blank = pen.blank();
    pen.wait([]); pen.shut(no); sub = no.includes(fonts[0].name); tired = tired || late;
    const redraw = mine.again;
    mine.again = null;
    if (blank) { turn += 1; redraw(); }
  };
  loadFonts(look).then(() => end(false));
  if (tired) { mine.end = true; pen.shut(lack()); sub = lack().includes(fonts[0].name); return turn; } // 这次打开已经白等过一回，不再让每道题都等
  mine.again = again;   // 只在等字时留着重排回调，不能一直挂住上一题
  pen.wait(lack());
  mine.timer = setTimeout(() => end(true), WAIT);
  if (mine.timer.unref) mine.timer.unref();
  return turn;
}
/** 普通文字写的毛笔字（选字的候选字）跟着画布一起：'blank' 先空着，'sub' 用后面的字体，'' 照常 */
const brush = () => { if (now.timer && !now.end && !pen.has(fonts[0].name)) { pen.miss(); return 'blank'; } return sub ? 'sub' : ''; };

module.exports = { loadFonts, hold, brush, WAIT };
