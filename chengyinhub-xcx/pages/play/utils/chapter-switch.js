'use strict';
const { colorsFor } = require('./look-colors.js');
const { PALETTES, isXmas } = require('./theme-look.js');
const storyPrint = require('./story-print.js');

// 只换阅读面的配色，不改正在玩的章节、地图或题目。上一层等新底铺上再退。
function paint(p, id) {
  const d = p.data, base = p._look;
  id = require('../../../utils/play-reading').title(p, id);
  const card = (d.chapterCards || []).find(c => String(c.id) === String(id)) || d.chapter;
  const raw = String(card.storyPalette || card.atmospherePreset || '').toUpperCase();
  const palette = PALETTES.some(pair => pair[0] === raw) ? raw : base.palette || 'DEFAULT';
  const cls = 'atmosphere--' + palette.toLowerCase() + String(card.atmosphereClass || '').replace(/atmosphere--\w+/, '');
  const isCur = String(id) === String((d.chapter || {}).id);
  const barTitle = d.dice && d.dice.on && !d.carol ? (isCur ? '' : storyPrint.text(card.title || card.name || '')) : '';
  const hasBar = (d.storyBarTitle || '') !== barTitle;
  if (d.storyTone === cls && p._storyBase === base) {
    if (hasBar) p.setData({ storyBarTitle: barTitle });
    return;
  }
  const old = p._toneTopic === d.topicId && p._storyLook;
  p._toneTopic = d.topicId;
  p._storyBase = base;
  p._storyLook = { ...base, palette };
  const fade = old && !d.reducedMotion && d.storyTone !== cls;
  const layer = fade ? { bg: colorsFor(old).bg, url: d.worldBg || d.lookCity || '', out: false } : null;
  clearTimeout(p._fadeT);
  const look = p._storyLook;
  const current = () => !p._playDisposed && !p.data.carol && p._storyLook === look;
  const patch = { storyTone: cls, storyFade: layer };
  if (hasBar) patch.storyBarTitle = barTitle;
  p.setData(patch, () => {
    if (!current()) return;
    if (d.dice && d.dice.on && p._diceLook) p._diceLook.laid();
    if (!fade) return;
    p._fadeT = setTimeout(() => {
      if (!current()) return;
      p.setData({ 'storyFade.out': true });
      p._fadeT = setTimeout(() => { if (current()) p.setData({ storyFade: null }); }, 1300);
    }, 34);
  });
}
function clear(p) {
  clearTimeout(p._fadeT);
  if (p._toneIO) p._toneIO.disconnect();
  p._toneIO = p._toneKey = p._storyBase = p._storyLook = null;
  if (!p._playDisposed && (p.data.storyTone || p.data.storyBarTitle)) {
    const patch = { storyTone: '', storyFade: null };
    if (p.data.storyBarTitle) patch.storyBarTitle = '';
    p.setData(patch);
  }
}
function watch(p, height) {
  const d = p.data;
  if (!p._look || p._look.legacy || d.carol || !d.chapterFull || p._playDisposed || isXmas(p._look)) return;
  const prior = d.chapterPrior || [], id = d.chapter.id;
  const key = JSON.stringify([d.topicId, id, height, prior.map(c => c.id)]);
  if (p._toneKey === key && p._storyBase === p._look) return;
  if (p._toneIO) p._toneIO.disconnect();
  p._toneIO = null;
  p._toneKey = key;
  paint(p, id);
  if (!prior.length || !height || !p.createIntersectionObserver) return;
  const io = p._toneIO = p.createIntersectionObserver({ observeAll: true });
  const y = Math.round(height * 240 / 844);
  // 只看每章末尾那条空档：还在阅读线下面的第一章就是正在读的；都过了线才是正在走的章
  // 真机：滑出屏幕的那条报空坐标，所以看得见的那条顺带定下前后各章
  const ends = prior.map(() => ({ under: false, seen: false }));
  io.relativeTo('.chfull__scroll', { top: 100000, bottom: y + 1 - height }).observe('.chprior__end', r => {
    if (io !== p._toneIO || p._playDisposed || p.data.carol || !p.data.chapterFull ||
        p.data.topicId !== p._toneTopic || (p.data.chapter || {}).id !== id || !r || !r.id) return;
    const n = prior.findIndex(c => 'chapter-over-' + c.id === r.id);
    if (n < 0) return;
    const b = r.boundingClientRect, line = r.relativeRect, seen = r.intersectionRatio > 0;
    const under = !seen && !!b && !!line && line.bottom > 0 && b.top >= line.bottom;
    ends[n] = { under, seen };
    if (seen || under) ends.forEach((e, k) => { if (k < n && seen) e.under = false; else if (k > n && !e.seen) e.under = true; });
    const at = prior[ends.findIndex(e => e.under)];
    paint(p, at ? at.id : id);
  });
}
module.exports = { watch, clear, paint };
