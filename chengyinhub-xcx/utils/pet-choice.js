'use strict';
/**
 * 选中的伙伴：先存本机，再存到账号，断网也能选。
 * 本机按账号各存一份 pet_choice.<会员 id>（没登录是 pet_choice.guest）：{ pet, pending }，pending = 还没送到账号上。
 * 以谁为准：本机没送出去的 > 账号上的 > 没登录时选的（账号上没有才带过去，只带一次）> 阿蓬。
 */
const cyToast = require('./toast.js');

const PETS = ['peng', 'douya', 'gudu', 'mashu', 'mian'];
const GUEST = 'guest';
const ok = (id) => PETS.indexOf(id) >= 0;

// storage: wx 那三个同步方法；member(): 会员 id，没登录回 ''；post(pet): Promise，存上了才 resolve
function create({ storage, member, post }) {
  const who = () => String(member() || '') || GUEST;
  const read = (m) => {
    try { const v = storage.getStorageSync('pet_choice.' + m); return v && ok(v.pet) ? v : null; } catch (e) { return null; }
  };
  const save = (m, pet, pending) => { try { storage.setStorageSync('pet_choice.' + m, { pet, pending }); } catch (e) { /* 存不下就只在这次有效 */ } };
  const drop = (m) => { try { storage.removeStorageSync('pet_choice.' + m); } catch (e) { /* 同上 */ } };
  const sending = {};
  let turn = 0;

  // 一次只送一个；送的时候又换了，送完接着送新的，所以最后点的那个总是最后到
  function flush(m) {
    if (m === GUEST || sending[m]) return sending[m] || Promise.resolve(false);
    const step = () => {
      const v = read(m);
      if (!v || !v.pending) return true;
      if (who() !== m) return false;
      return post(v.pet).then(() => {
        const now = read(m);
        if (now && now.pet === v.pet) save(m, v.pet, false);
        return step();
      });
    };
    sending[m] = Promise.resolve().then(step).catch(() => false).then((r) => { delete sending[m]; return r; });
    return sending[m];
  }

  function current() {
    const v = read(who()) || read(GUEST);
    return v ? v.pet : PETS[0];
  }
  // 回 Promise<是否已存到账号>，不会 reject
  function choose(id) {
    if (!ok(id)) return Promise.resolve(false);
    turn += 1;
    save(who(), id, true);
    return flush(who());
  }
  // 读资料之前先 mark()，回来时交给 sync：这期间又选过的话，旧资料不算数
  const mark = () => turn + '|' + who();
  function sync(serverPet, since) {
    const m = who();
    if (m === GUEST || (since !== undefined && since !== mark())) return current();
    const mine = read(m);
    const guest = read(GUEST);
    if (!(mine && mine.pending)) {
      if (ok(serverPet)) save(m, serverPet, false);
      else if (guest) save(m, guest.pet, true);
      else drop(m);
    }
    drop(GUEST);
    flush(m);
    return current();
  }
  return { current, choose, mark, sync };
}

const LATER = '已换好，联网后再存到账号';
let one;
function mine() {
  if (!one) {
    const app = getApp();
    one = create({
      storage: wx,
      member: () => (app.getAuthorization() ? app.getUserID() : ''),
      post: (pet) => new Promise((resolve, reject) => app.sendRequest({
        url: '/api/user/pet', method: 'POST', header: { 'content-type': 'application/json' }, data: { pet }, hideLoading: true, silentError: true,
        success(res) {
          if (res && res.code == '200') return resolve();
          cyToast(LATER);
          return reject(res);
        },
        fail(err) { cyToast(LATER); reject(err); },
      })),
    });
  }
  return one;
}

module.exports = {
  PETS, create,
  current: () => mine().current(),
  choose: (id) => mine().choose(id),
  mark: () => mine().mark(),
  sync: (pet, since) => mine().sync(pet, since),
};
