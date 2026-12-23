// 故事页拿不到画布时，把总控的一段整屏放到普通页面里演。只有 canvas-host 给 'page' 才用。
const URL = '/pages/playrun/index/index';
let job = null;

// { look, pal, pet, page, start, state, onPage, onBack }
//   前四个同总控的属性；start 同总控 start() 的参数；state 是总控给的那一份
//   onPage({type, payload}) 故事页平时怎么处理总控的 page，就怎么处理
//   onBack(state, left) 回来了，原样交给总控 resume；left 是玩家自己按的返回
function open(next) {
  if (job) return; // 已经在里面
  job = next;
  wx.navigateTo({
    url: URL,
    fail() {
      job = null;
      next.onBack(next.state, true);
    },
  });
}

const now = () => job;

// 普通页面开着的时候，话要对那边的总控说。没开着回 false，故事页就对自己的说
function tell(name, payload) {
  if (!job || !job.stage) return false;
  job.stage.tell(name, payload);
  return true;
}

function close(state, left) {
  const done = job;
  job = null;
  if (done) done.onBack(state, left);
}

module.exports = { open, now, tell, close };
