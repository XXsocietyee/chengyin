'use strict';
// 音频会话:把页面里散落的 InnerAudioContext 收到一处管。
//  - 来电 / 闹钟 / 其它 App 抢占音频时(wx.onAudioInterruptionBegin/End),统一暂停,
//    结束后只恢复「被打断前正在播」的那几个,不会把用户已手动暂停的又放出来。
//  - keepAwake(owner,on):按 owner 引用计数包 wx.setKeepScreenOn,全屏故事/长音频期间不熄屏,
//    owner 全部释放才真的关;API 不存在时静默降级。
// 全局的打断监听只注册一次(第一次 register 时),不随页面卸载反复挂。
//  - kind(F06,照 Apple HIG 音频分类):'ambient' = 主题 / 站点背景音乐,跟随静音键(obeyMuteSwitch=true);
//    'voice' = 旁白 / 站点语音讲解,不跟随静音键(内容消费)。其余(题面 / 玩法 / 店铺语音,都是点了才播)同 voice。
const AMBIENT = 'ambient';
const VOICE = 'voice';

function createAudioSession(wxApi) {
  const api = wxApi || (typeof wx !== 'undefined' ? wx : {});
  const entries = new Map();   // ctx -> { kind, wasPlaying, interrupted }
  const awake = new Set();
  let hooked = false;
  let interrupting = false;
  let desiredKeepOn = false;
  let confirmedKeepOn = false;
  let keepRequest = null;

  const isPlaying = (ctx) => ctx.paused === false;

  function pauseEntry(ctx, ent, byInterrupt) {
    // 页面主动暂停优先于系统打断，即使 context 已被打断暂停也要撤销自动恢复。
    if (!byInterrupt) ent.interrupted = false;
    if (!isPlaying(ctx)) return;
    ent.wasPlaying = true;
    if (byInterrupt) ent.interrupted = true;
    try { ctx.pause(); } catch (e) {}
  }
  function resumeEntry(ctx, ent) {
    // 页面先回前台时，等系统归还音频；期间再离开仍由 pauseEntry 取消续播。
    if (interrupting) { ent.interrupted = true; return; }
    ent.wasPlaying = false;
    ent.interrupted = false;
    try { ctx.play(); } catch (e) {}
  }

  function hook() {
    if (hooked) return;
    hooked = true;
    if (typeof api.onAudioInterruptionBegin === 'function') {
      api.onAudioInterruptionBegin(() => {
        interrupting = typeof api.onAudioInterruptionEnd === 'function';
        entries.forEach((ent, ctx) => pauseEntry(ctx, ent, true));
      });
    }
    if (typeof api.onAudioInterruptionEnd === 'function') {
      // 只恢复这一次打断造成的暂停;页面 onHide 的 pauseAll 不会被它顶回来
      api.onAudioInterruptionEnd(() => {
        interrupting = false;
        entries.forEach((ent, ctx) => { if (ent.interrupted) resumeEntry(ctx, ent); });
      });
    }
  }

  function register(ctx, opts) {
    if (!ctx) return ctx;
    // Registering the same live context is idempotent. Only unregister ends
    // its identity; duplicate registration must retain pending resume state.
    if (entries.has(ctx)) return ctx;
    hook();
    const kind = (opts && opts.kind) || 'audio';
    ctx.obeyMuteSwitch = kind === AMBIENT;
    // L02-068: kind 只决定 obeyMuteSwitch,不再另存
    entries.set(ctx, { wasPlaying: false, interrupted: false });
    return ctx;
  }
  function unregister(ctx) { entries.delete(ctx); }
  function pauseAll(resumable = true) { entries.forEach((ent, ctx) => { pauseEntry(ctx, ent, false); if (!resumable) ent.wasPlaying = false; }); }
  function resumeAll() { entries.forEach((ent, ctx) => { if (ent.wasPlaying) resumeEntry(ctx, ent); }); }
  // 2026-12-14 业主:旁白走后台播放器后,音乐(InnerAudioContext,悬浮窗管不到)切后台就停一路,回前台 resumeAll 续上
  function pauseOne(ctx) { const ent = ctx && entries.get(ctx); if (ent) pauseEntry(ctx, ent, false); }

  function apply(on) {
    desiredKeepOn = on;
    if (typeof api.setKeepScreenOn !== 'function') return;
    if (keepRequest && keepRequest.on === desiredKeepOn) return;
    if (!keepRequest && confirmedKeepOn === desiredKeepOn) return;
    // An opposite request supersedes the old one immediately: releasing the
    // final owner must still request off while an earlier on is pending.
    const request = { on: desiredKeepOn };
    keepRequest = request;
    const finish = (ok) => {
      if (keepRequest !== request) return;
      keepRequest = null;
      // Failure leaves the platform state unknown. A later owner operation
      // may retry; this callback never starts an automatic retry loop.
      confirmedKeepOn = ok ? request.on : null;
    };
    try {
      api.setKeepScreenOn({ keepScreenOn: request.on,
        success() { finish(true); }, fail() { finish(false); } });
    } catch (e) { finish(false); }
  }
  function keepAwake(owner, on) {
    if (owner == null) return;
    if (on) awake.add(owner); else awake.delete(owner);
    apply(awake.size > 0);
  }
  function releaseAwake() { awake.clear(); apply(false); }

  return {
    register, unregister, pauseAll, pauseOne, resumeAll, keepAwake, releaseAwake,
    _size: () => entries.size,
  };
}

module.exports = createAudioSession();
module.exports.createAudioSession = createAudioSession;
module.exports.AMBIENT = AMBIENT;
module.exports.VOICE = VOICE;
