'use strict';
/**
 * 抬头安全层(r17-L16 契约 §8,纯逻辑,两端同行为)。
 *   - 走路中(定位速度 ≥ 0.8 m/s)点屏:只提示一次「抬头看路，停下再点」,本地记住,以后不再提示。
 *   - 速度 > 6.94 m/s(25 km/h)连续 2 次采样:暂停到站触发,问「你是乘客吗？」。
 *     「我是乘客」→ 本局恢复触发,不再问;「不是」→ 保持暂停,直到速度回落到 6.94 m/s 及以下。
 * 速度取 wx.onLocationChange 的 speed(m/s;拿不到时为 -1 / 缺省 = 不算这次采样)。
 */
const WALK = 0.8;
const FAST = 6.94;
const TIP = '抬头看路，停下再点';
const TIP_KEY = 'cy_heads_up_tip';
const FRESH_MS = 15000;   // 走路判断只认 15 秒内的读数

function wxStore() {
  return {
    get: () => { try { return wx.getStorageSync(TIP_KEY); } catch (e) { return true; } },
    set: () => { try { wx.setStorageSync(TIP_KEY, true); } catch (e) {} },
  };
}

function create(store) {
  const s = store || wxStore();
  let fast = 0, paused = false, asking = false, passenger = false, last = null;
  return {
    /** 喂一次定位采样;返回 'ask' = 该弹「你是乘客吗？」了 */
    sample(p) {
      const v = Number(p && p.speed);
      if (!(v >= 0)) return '';
      last = { v, ts: Number(p.ts) || 0 };
      fast = v > FAST ? fast + 1 : 0;
      if (paused && !asking && !fast) paused = false;
      if (!paused && !passenger && fast >= 2) { paused = true; asking = true; return 'ask'; }
      return '';
    },
    /** 弹窗的回答:true = 我是乘客 */
    answer(isPassenger) {
      asking = false;
      if (isPassenger) { passenger = true; paused = false; } else if (!fast) paused = false;
    },
    paused: () => paused,
    /** 点屏:走路中且从没提示过 → 返回提示语(并记住),否则 '' */
    tap(now) {
      if (!last || last.v < WALK || (now != null && now - last.ts > FRESH_MS) || s.get()) return '';
      s.set();
      return TIP;
    },
  };
}

module.exports = { create, WALK, FAST, TIP, TIP_KEY };
