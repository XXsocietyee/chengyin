// 「现在该做什么」：东西自己动给玩家看。进来示范一次，五秒没动再示范一次。
// createNudge({ clock, play, still, delay, length, reduced })
//   play(p)   p 从 0 到 1 是一次示范的进度；p = 0 必须是东西在原位的样子
//   still(on) 减弱动态时用：给一个不动的样子（例如虚影和箭头），on=false 收掉
// 示范只改画面，不许当成玩家的操作。
function createNudge({ clock, play, still, delay = 5000, length = 1400, reduced = false }) {
  let state = 'off'; // off | on | paused | done
  let token = 0;
  let quietAt = 0;
  let showing = false;

  const rest = () => {
    if (!showing) return;
    showing = false;
    if (reduced) {
      if (still) still(false);
    } else {
      play(0);
    }
  };

  const loop = (mine) => {
    clock.raf(() => {
      if (mine !== token || state !== 'on') return;
      const t = clock.now() - quietAt;
      if (reduced) {
        if (t >= 0 && !showing) {
          showing = true;
          if (still) still(true);
        }
      } else if (t >= 0 && t < length) {
        showing = true;
        play(t / length);
      } else if (t >= length) {
        rest();
        quietAt = clock.now() + delay;
      }
      loop(mine);
    });
  };

  const run = (firstIn) => {
    token += 1;
    state = 'on';
    quietAt = clock.now() + firstIn;
    loop(token);
  };

  return {
    // 这一步开始了，马上示范；first：隔多少毫秒再开始
    start(first = 0) {
      if (state !== 'on') run(first);
    },
    // 手碰到了：立刻放回原位，重新数五秒
    touch() {
      if (state !== 'on') return;
      rest();
      quietAt = clock.now() + delay;
    },
    // 这一步做完了，不再示范
    done() {
      token += 1;
      rest();
      state = 'done';
    },
    pause() {
      if (state !== 'on') return;
      token += 1;
      rest();
      state = 'paused';
    },
    resume() {
      if (state === 'paused') run(delay);
    },
    free() {
      token += 1;
      showing = false;
      state = 'done';
    },
  };
}

module.exports = { createNudge };
