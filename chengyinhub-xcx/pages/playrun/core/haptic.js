// 掷骰一局的震动,只此一处。组件只发 feel {name},轻重和节奏都查 TABLE。
//
// 原型写的是毫秒,wx.vibrateShort 只有三档:15 毫秒以内 light,16~39 medium,40 以上 heavy。
// 连震的 at 是第几毫秒开始那一下,等于原型里前面「震 + 停」加起来。
//
// 开关沿用全站的 play_reduced_motion:减少动态效果时一下都不震,setEnabled(true) 也盖不过它。
// 声音只留口子(onCue):认得的名字每次 play 都告诉它,不受震动开关和合并影响。
// step 是比平常高几级音,换成播放速度 rate 一起给它:八级高一倍,1 就是原来那一声;放不了变速就不理它。

const motion = require('../../../utils/motion.js');
const { readReducedMotion } = require('../../../utils/motion-preference.js');

const MERGE_MS = 40;
const WEIGHT = { light: 1, medium: 2, heavy: 3 };
const beat = (type, at) => ({ type, at: at || 0 });

const TABLE = {
  // 骰子
  grab: [beat('light')],                                        // 拎起来 10
  shake: [beat('light')],                                       // 在手里晃,每晃过一截 3
  bounce: [beat('light')],                                      // 磕一下 12
  slam: [beat('medium')],                                       // 落定 26
  crit: [beat('heavy'), beat('heavy', 80), beat('heavy', 160)], // 掷出 20 [40,40,40,40,90]
  luck: [beat('medium'), beat('heavy', 60), beat('heavy', 150)],// 幸运面赢 [30,30,60,30,90]
  // 加成和输赢
  tick: [beat('light')],                                        // 加成飞进骰子 8
  leap: [beat('heavy')],                                        // 越过门槛的那一颗 46
  win: [beat('heavy')],                                         // 赢 45
  lose: [beat('medium')],                                       // 没过 16
  big: [beat('heavy'), beat('heavy', 90), beat('heavy', 170)],  // 大胜 [50,40,40,40,110]
  close: [beat('heavy'), beat('heavy', 110)],                   // 险胜 [70,40,40]
  stomp: [beat('heavy')],                                       // 结尾掷骰前跺一脚 45
  // 线索
  clue: [beat('medium')],                                       // 递过来、收起来、掉下来 14～22
  take: [beat('medium')],                                       // 收下护照，和收线索一样重
  // 生命、幸运
  loss: [beat('medium'), beat('heavy', 60)],                    // 掉一颗心 [30,30,60]
  gain: [beat('medium')],                                       // 得到一颗 16
  last: [beat('light'), beat('light', 120)],                    // 只剩一颗;原型不震,这里是两下轻的心跳
  right: [beat('light'), beat('medium', 55)],                   // 答对 [15,40,25],同 judge-haptic
  burn: [beat('light'), beat('medium', 42)],                    // 重掷烧光幸运 [12,30,24]
  crack: [beat('heavy')],                                       // 心裂开那一下 40
  // 恢复球
  wall: [beat('light')],                                        // 球撞墙 6
  hit: [beat('medium')],                                        // 撞到心 16
  kick: [beat('light')],                                        // 宠物踢一脚 14
  heal: [beat('medium'), beat('heavy', 50)],                    // 一颗心补好 [20,30,40]
  // 手
  press: [beat('light')],                                       // 按钮 8
  drag: [beat('light')],                                        // 拖过一格 5
  tap: [beat('light')],                                         // 点宠物、骰子、支线 10
  next: [beat('light')],                                        // 去下一站;原型这里不震
  arrive: [beat('medium'), beat('medium', 90)],                 // 走到了 [30,60,30]
  // 题和小游戏
  end: [beat('light')],                                         // 整道题演完、回复出来；原型不震,只补一下轻的
  touch: [beat('light')],                                       // 拿起、转过一格、落笔 3～14
  snap: [beat('medium')],                                       // 卡到位、停住 22～26
  wrong: [beat('medium'), beat('medium', 70)],                  // 答错 [30,40,30]
  seam: [beat('medium'), beat('medium', 48)],                   // 排序裂开一条缝 [18,30,18]
  bad: [beat('heavy')],                                         // 小游戏失手、输了 40
  cheer: [beat('medium'), beat('heavy', 60)],                   // 小游戏赢了、支线做完 [20,40,60]
};
const NAMES = Object.keys(TABLE);

// 先比最重的一下,一样重再比下数
const rankOf = (beats) => Math.max.apply(null, beats.map((b) => WEIGHT[b.type])) * 10 + beats.length;

/** 时钟认两种:{now, setTimeout, clearTimeout},或本组画布用的 {now, raf, caf}。返回取消函数 */
function after(clock, ms, fn) {
  if (typeof clock.setTimeout !== 'function' && typeof clock.raf === 'function') {
    const due = clock.now() + ms;
    let id;
    const loop = () => { if (clock.now() >= due) fn(); else id = clock.raf(loop); };
    id = clock.raf(loop);
    return () => clock.caf(id);
  }
  const id = clock.setTimeout(fn, ms);
  return () => clock.clearTimeout(id);
}

const systemClock = {
  now: () => Date.now(),
  setTimeout: (fn, ms) => setTimeout(fn, ms),
  clearTimeout: (id) => clearTimeout(id),
};

/** @param {Object} [options] wx / clock,都可不传 */
function createHaptic(options) {
  const { wx: source, clock = systemClock } = options || {};
  let enabled = true;
  let cue = null;
  let cancel = null;    // 还没出的下一下
  let current = null;   // 最近震的那个 {name, rank, at, until}

  const buzz = (type) => motion.haptic({ type, haptics: source, reducedMotion: readReducedMotion(source) });

  function stop() {
    if (cancel) { cancel(); cancel = null; }
    if (current) current.until = current.at + MERGE_MS;
  }

  function covered(name, rank, now) {
    if (!current || now < current.at || now >= current.until) return false;
    if (rank < current.rank) return true;
    return now - current.at < MERGE_MS && (name === current.name || rank === current.rank);
  }

  function queue(beats, i, startAt) {
    if (i >= beats.length) return;
    cancel = after(clock, Math.max(0, startAt + beats[i].at - clock.now()), () => {
      cancel = null;
      if (buzz(beats[i].type)) queue(beats, i + 1, startAt);
    });
  }

  /** @returns {boolean} 这一次有没有真的震 */
  function play(name, step) {
    if (!Object.prototype.hasOwnProperty.call(TABLE, name)) return false;
    if (cue) { try { cue(name, Math.max(0.5, Math.min(2, Math.pow(2, (step || 0) / 8)))); } catch (e) { /* 声音出错不连累震动 */ } }
    if (!enabled) return false;
    const beats = TABLE[name];
    const rank = rankOf(beats);
    const now = clock.now();
    if (covered(name, rank, now)) return false;
    stop();
    if (!buzz(beats[0].type)) return false;
    current = { name, rank, at: now, until: now + beats[beats.length - 1].at + MERGE_MS };
    queue(beats, 1, now);
    return true;
  }

  function setEnabled(value) {
    enabled = value === true;
    if (!enabled) stop();
  }

  /** 只留一个听的;传 null 取消 */
  function onCue(fn) { cue = typeof fn === 'function' ? fn : null; }

  return { play, setEnabled, stop, onCue };
}

module.exports = Object.assign(createHaptic(), { createHaptic, TABLE, NAMES, MERGE_MS });
