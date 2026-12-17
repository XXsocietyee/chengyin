'use strict';
/**
 * 章节配音(2026-11-25):正文段 / 章节卡带 voice 时读到就念;整页一个播放器,两段不重叠。
 * 2026-12-14 业主「最好能后台播放」:播放器是 wx.getBackgroundAudioManager,离开小程序 / 锁屏接着念,
 * 悬浮窗与锁屏可暂停、继续;拿不到(或注入 createAudio)才走 InnerAudioContext。
 *  - reveal(list):进视口的配音段,每段(按 key)只念一次;新段顶掉正在念的,一屏多段按序接着念。关着时也记已读;暂停着只排队,点继续才念(2026-12-14 审计)。
 *  - hide():切后台(后台播放器照常念;InnerAudioContext 停下,resumeHidden() 续)。pause() / resume():边走边听的旁白钮。
 *  - stop() / setOn(false) / destroy():停下,后台播放器 stop(),悬浮窗消失。
 *  - sync():回前台对齐真实状态。悬浮窗 / 来电暂停 = 暂停可续,不当念完、不接下一段、不抢回来。
 *  - duck(on):在念 true,停 / 暂停 false(页面压低音乐)。onChange(key):正在念的段('' = 没在念)。meta():悬浮窗标题 / 封面。
 *  - onHeld(key)(2026-12-14 业主:边走边听变播放器):手上那段旁白的 key(在念或暂停着);停掉 / 念完 ''。
 */
// 后台播放器全局一个:事件只挂一次,转给持有它的控制器(新页面实例接手)
const bg = { api: null, mgr: null, owner: null, live: '' };   // live:播放器上那段文件(停了 / 念完清空)
const fileOf = (u) => String(u || '').split('?')[0];
function bgManager(api) {
  if (bg.api !== api) Object.assign(bg, { api, mgr: null, owner: null, live: '' });
  if (bg.mgr || typeof api.getBackgroundAudioManager !== 'function') return bg.mgr;
  try {
    const m = api.getBackgroundAudioManager();
    ['Play', 'Pause', 'Stop', 'Ended', 'Error'].forEach((ev) => m['on' + ev](() => bg.owner && bg.owner(ev)));
    bg.mgr = m;
  } catch (e) {}
  return bg.mgr;
}
const https = (u) => (/^https?:\/\//.test(u) ? u.replace(/^http:/, 'https:') : '');
/** 悬浮窗 / 锁屏:标题 = 章名,专辑 / 歌手 = 主题名,封面 = 章节封面(没有用主题封面)。 */
function narrMeta(d) {
  const x = d || {};
  const ch = x.chapter || {};
  const t = String(x.topicName || '').trim() || '城瘾';
  return { title: String(ch.name || '').trim() || t, epname: t, singer: t, coverImgUrl: https(ch.cover) || https(x.topicCover) };
}

function createStoryNarration(opts) {
  const o = opts || {};
  const api = o.wx || (typeof wx !== 'undefined' ? wx : {});
  const background = o.createAudio ? null : bgManager(api);
  let mgr = background;
  let mix = '', fading = null;
  const createAudio = o.createAudio || (() => api.createInnerAudioContext());
  const duck = typeof o.duck === 'function' ? o.duck : () => {};
  const onChange = typeof o.onChange === 'function' ? o.onChange : () => {};
  const meta = typeof o.meta === 'function' ? o.meta : () => ({});
  const onHeld = typeof o.onHeld === 'function' ? o.onHeld : () => {};
  let shown = '';
  let had = '';
  const tell = () => {
    const k = current ? current.key : '', h = (current || pausedItem || {}).key || '';
    if (h !== had) { had = h; try { onHeld(h); } catch (e) {} }
    if (k !== shown) { shown = k; try { onChange(k); } catch (e) {} }
  };
  let on = o.on !== false;
  let ctx = null;
  let current = null;
  let queue = [];
  let pausedItem = null;
  let pausedQueue = [];
  let hidPaused = false;
  let switching = false;
  let ducked = false;
  let muteSet = false;
  const seen = new Set();

  function setDuck(v) {
    if (ducked === v) return;
    ducked = v;
    try { duck(v); } catch (e) {}
  }
  // 2026-12-14 审计:段的 onEnd(放开 corridor 压低)只调一次;念完、被顶掉、悬浮窗关闭 / 停止都要调
  function fin(it) {
    const f = it && it.onEnd;
    if (typeof f === 'function') { it.onEnd = null; try { f(); } catch (e) {} }
  }
  function next() {
    if (!current) return;
    const it = current;
    current = null;
    fin(it);
    playNext();
    tell();
  }
  function clear(keep) {   // keep:暂停可续,正在念的与排队的留着
    if (keep && !current) return;   // pause 同步触发 onPause 时，回调已经保存了暂停的段落及队列
    if (keep) { pausedItem = current; pausedQueue = queue.slice(); } else { fin(current); fin(pausedItem); pausedItem = null; pausedQueue = []; }
    queue = [];
    current = null;
    setDuck(false);
    tell();
  }
  function restore() {
    current = pausedItem;
    queue = pausedQueue.slice();
    pausedItem = null;
    pausedQueue = [];
    hidPaused = false;
    setDuck(true);
    tell();
  }
  // 后台播放器事件(悬浮窗 / 锁屏 / 来电,也有自己操作的回声):换段途中的暂停 / 停止是换 src 的回声,不算
  function onBg(ev) {
    if (ev === 'Play') {
      switching = false;
      if (!current && pausedItem && fileOf(mgr.src) === fileOf(pausedItem.url)) restore();
    } else if (ev === 'Pause') {
      if (!switching && current) clear(true);
    } else if (ev !== 'Stop' || !switching) {
      switching = false;
      bg.live = '';
      if (ev !== 'Stop') next(); else if (current || pausedItem) clear(false);
    }
  }
  function noMute() {   // iOS 静音键开着照样念
    if (muteSet || typeof api.setInnerAudioOption !== 'function') return;
    muteSet = true;
    try { api.setInnerAudioOption({ obeyMuteSwitch: false }); } catch (e) {}
  }
  function ensure() {
    if (ctx) return ctx;
    noMute();
    ctx = createAudio();
    try { ctx.obeyMuteSwitch = false; } catch (e) {}
    const playingCtx = ctx;
    const ended = () => { if (ctx === playingCtx && !mgr) next(); };
    if (typeof ctx.onEnded === 'function') ctx.onEnded(ended);
    if (typeof ctx.onError === 'function') ctx.onError(ended);
    return ctx;
  }
  const owned = () => !!mgr && bg.owner === onBg;
  function load(item) {
    if (!mgr) { const audio = ensure(); audio.startTime = item.startTime || 0; audio.src = item.url; audio.play(); return; }
    noMute();
    bg.owner = onBg;
    // 后台已在念同一段(页面重进):接着念,不从 0 再来
    if (bg.live === fileOf(item.url)) { if (mgr.paused !== false) mgr.play(); return; }
    const mt = Object.assign(narrMeta(null), meta());
    switching = true;
    ['title', 'epname', 'singer', 'coverImgUrl'].forEach((k) => { mgr[k] = mt[k]; });
    mgr.startTime = item.startTime || 0;
    mgr.src = item.url;   // 设了 src 就开始放
    bg.live = fileOf(item.url);
  }
  function start(item) {
    if (!mgr) { try { ensure().stop(); } catch (e) {} }
    if (current !== item) fin(current);
    current = item;
    setDuck(true);
    try { load(item); } catch (e) { current = null; switching = false; playNext(); }
    tell();
  }
  function playNext() {
    if (on && queue.length) { start(queue.shift()); return; }
    queue = [];
    setDuck(false);
  }
  function halt(how, keep) {
    const live = mgr ? owned() : !!ctx;
    if (live && (how === 'pause' ? current : current || pausedItem)) { try { (mgr || ctx)[how](); } catch (e) {} }
    if (live && mgr && how === 'stop') bg.live = '';
    hidPaused = false;
    switching = false;
    clear(keep);
  }

  function reveal(list, again) {
    if (mix) return false;   // again:念过的也再念(点「边走边听」)
    const fresh = [];
    (list || []).forEach((it) => {
      if (!it || !it.key || typeof it.url !== 'string' || !/^https:\/\//.test(it.url) || (!again && seen.has(it.key))) return;
      seen.add(it.key);
      fresh.push(it);
    });
    if (!on || !fresh.length) return false;
    // 2026-12-14 审计:用户暂停着(旁白钮 / 悬浮窗 / 来电)只记已读、排到暂停那段后面,不自己念;点继续才接着念
    if (pausedItem) { pausedQueue.push(...fresh); return false; }
    queue = fresh.slice(1);
    start(fresh[0]);
    return true;
  }
  function resume() {
    if (!on || current || !pausedItem) return false;
    if (!mgr && !ctx) { const item = pausedItem; pausedItem = null; queue = pausedQueue; pausedQueue = []; start(item); return true; }
    restore();
    try {
      if (mgr) load(current);
      else { if (ctx.src !== current.url) ctx.src = current.url; ctx.play(); }
      return true;
    } catch (e) {
      current = null;
      playNext();
      return false;
    }
  }
  function sync() {   // 回前台:悬浮窗上的暂停 / 继续 / 关闭没送到也按真实状态对齐
    if (!owned()) { if (mgr && current) clear(true); return; }   // 1.05 carol-taps A12:播放器被别的页面接走了,本页转成暂停(点一下就接着念),不显示在念却没声
    const p = mgr.paused;
    if (current && p === true) { switching = false; onBg('Pause'); }
    else if (!current && pausedItem && p === false) onBg('Play');
  }
  function setOn(v) {
    on = !!v;
    if (!on) halt('stop', false);
    return on;
  }
  function playClip(item) {
    if (mix) return false;
    if (!on || !item || typeof item.url !== 'string' || !/^https:\/\//.test(item.url)) return false;
    fin(pausedItem);
    pausedItem = null;
    pausedQueue = [];
    queue = [];
    const it = { key: item.key || ('clip_' + Date.now()), url: item.url, onEnd: item.onEnd };
    start(it);
    return current === it;   // 没放起来:onEnd 不会来,调用方别压低
  }
  // 一个已混好的结局。后台播放器不支持音量，交回同一控制器的前台通道，
  // 直到结尾金字消失才释放。期间段落、沿途语音都不能打断它。
  function stop() {
    clearInterval(fading);
    fading = null;
    halt('stop', false);
    if (mix) {
      mix = '';
      mgr = background;
      if (ctx) { ctx.destroy(); ctx = null; }
    }
  }
  function playMix(item) {
    if (!item || !item.key || !/^https:\/\//.test(item.url)) return;
    const paused = !!pausedItem;
    stop();
    if (owned()) bg.owner = null;
    mgr = null;
    mix = item.key;
    if (!on) return;
    if (paused) { pausedItem = item; tell(); }
    else start(item);
  }
  function mixTime() {
    if (!mix || !(current || pausedItem)) return null;
    return Number(ctx && ctx.currentTime) || 0;
  }
  function fadeMix(ms) {
    if (!mix || fading) return;
    if (!current || !ctx || !ms) { stop(); return; }
    const t = Date.now();
    fading = setInterval(() => {
      const v = 1 - (Date.now() - t) / ms;
      if (v <= 0 || !current) { stop(); return; }
      ctx.volume = v;
    }, 60);
  }
  function destroy() {
    stop();
    if (owned()) bg.owner = null;
    if (ctx) { try { ctx.destroy(); } catch (e) {} ctx = null; }
  }

  return {
    reveal, playClip, resume, setOn, destroy, sync, playMix, mixTime, fadeMix, stop,
    skipMix: () => { if (mix) halt('stop', false); },
    hide: () => { if (!mgr && current) { halt('pause', true); hidPaused = !!pausedItem; } },   // 只暂停正在念的，保留玩家已暂停的段落及队列
    resumeHidden: () => (hidPaused ? resume() : false),
    pause: () => halt('pause', true),
    isOn: () => on,
    playing: () => (current ? current.key : ''),
    held: () => (current || pausedItem || {}).key || '',
  };
}

/** 本局章节里有没有带配音的正文段 / 台词块 / 章节卡(算进「旁白」开关该不该出)。 */
function hasStoryVoice(chapters) {
  return (Array.isArray(chapters) ? chapters : []).some((c) => c && Array.isArray(c.blocks)
    && c.blocks.some((b) => b && (b.type === 'text' || b.type === 'cap' || b.type === 'line') && typeof b.voice === 'string' && b.voice.trim()));
}

module.exports = { createStoryNarration, hasStoryVoice, narrMeta };
