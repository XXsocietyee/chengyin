'use strict';
// 等服务器的那一段，只有三个口：start 开始等、back 回来了、lost 没发出去。纯函数，时间由外面传（毫秒）。
// 全游戏共用的那份是 utils/act.js（dice/tap-core），时间同样是 0.6 秒和 8 秒；它自己发请求、自己计时，这里的状态机不碰请求、时间由外面传，所以先留这一小块。
// 换的时候：删掉这个文件，改 machine.js 里 `sending`、`leaving`、`asking` 那一行的 Wait()，和调 start、back、lost 的那几处。
const QUIET = 600, LATE = 8000, AGAIN = 800, ROOM = 1000;   // 多久才显出在等；多久给「再交一次」；没发出去隔多久自己再发；离 LATE 只剩这么点就不再自己发

function Wait() {
  let on = false, at = 0, tried = false;
  return {
    /** 开始等。已经在等就接着算，不从头数：自己再发的那一次也算在同一个 8 秒里 */
    start(now) { if (!on) { on = true; at = now; tried = false; } },
    back() { on = false; },
    /** 没发出去。same：服务器认得这是同一次，发两遍只算一次。回 true 就隔 AGAIN 毫秒自己再发，一次等待只有一回 */
    lost(now, same) {
      if (on && same && !tried && now - at < LATE - ROOM) { tried = true; return true; }
      on = false; return false;
    },
    // 下面只看，不改
    on: () => on,
    quiet: (now, ms) => on && now - at >= (ms || QUIET),
    late: (now) => on && now - at >= LATE,
    /** 下一次变样的时刻，没有是 0 */
    due: (now, ms) => (!on ? 0 : now - at < (ms || QUIET) ? at + (ms || QUIET) : now - at < LATE ? at + LATE : 0),
  };
}
module.exports = { Wait, QUIET, LATE, AGAIN };
