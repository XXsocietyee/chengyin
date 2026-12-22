// 绑定手机号时,号码已属于另一个账号:问清楚 → 短信验证 → 合并成一个账号。契约见 docs/api/account-link.md。
// 微信给的号码不保证此刻仍在本人手里(号码会被回收重发),所以合并前必须再收一次短信。
// 个人资料与结算层各放一份逐字相同的副本(shared-copies-identical 守着),不占主包。
// 只用现有确认框,不加新页面;不显示另一个账号的昵称、头像或内容——它可能属于陌生人。
const modal = require('../../../../utils/modal.js');
const loading = require('../../../../utils/loading.js');

const REVIEW = 'ACCOUNT_LINK_REVIEW_REQUIRED';
// 要客服处理的几种情况只有一套标题和文案:不能让人从提示里看出另一个账号的状态
const SUPPORT_CODES = [REVIEW, 'ACCOUNT_LINK_IDENTIFIER_CONFLICT', 'ACCOUNT_LINK_ACCOUNT_UNAVAILABLE'];
const SUPPORT_TITLE = '这个号码需要客服处理';
const JOINING_MS = 30 * 24 * 60 * 60 * 1000; // 与服务端客服申请的有效期一致
const OFFLINE = '网络错误，请重试';

function maskPhone(phone) {
  return phone.slice(0, 3) + '****' + phone.slice(-4);
}

function currentUser(app) {
  return String((app.getUserID && app.getUserID()) || '');
}

// 点过「联系客服」的时间,按会员号存,只存时间、不存号码;资料页据此显示「合并处理中」
function joiningKey(id) { return 'accountLinkJoining_v1_' + id; }

function isJoining(app) {
  const id = currentUser(app);
  if (!id) return false;
  try {
    const age = Date.now() - Number(wx.getStorageSync(joiningKey(id)) || 0);
    return age >= 0 && age < JOINING_MS;
  } catch (e) { return false; }
}

function clearJoining(app) {
  const id = currentUser(app);
  if (!id) return;
  try { if (wx.getStorageSync(joiningKey(id))) wx.removeStorageSync(joiningKey(id)); } catch (e) { /* 清不掉也会在 30 天后失效 */ }
}

/**
 * 回包是「号码已有账号」就接手并返回 true,否则返回 false 由页面照旧提示。
 * opts.paying  从结算层进来:客服处理期间可以继续支付
 * opts.owner   发起绑定时的会员号;不传取当前会员
 * done({ ok: true, phone })              已绑定,仍是当前账号,页面接着往下走
 * done({ ok: true, phone, switched })    已换成原账号的登录,页面要重新打开
 * done({ ok: true, phone, reviewOpen })  没绑定,客服在处理;这个号码只能用于本次付款
 * done({ ok: false, msg })               没绑成;msg 为空表示用户取消或弹框里已说明
 */
function offerAccountLink(app, res, done, opts) {
  const code = res && res.errorCode;
  const paying = !!(opts && opts.paying);
  const owner = opts && opts.owner !== undefined ? String(opts.owner) : currentUser(app);
  const hasPhone = /^1\d{10}$/.test((res && res.phone) || '');
  const phone = hasPhone ? String(res.phone) : '';
  const review = code === REVIEW;
  const verify = hasPhone && res.nextStep === 'VERIFY_SMS' && (review || code === 'ACCOUNT_LINK_CONFIRM_REQUIRED');
  if (!verify && SUPPORT_CODES.indexOf(code) < 0) return false;

  const cancelled = () => done({ ok: false, msg: '' });
  // 弹框或请求期间换了登录:这次绑定作废,不能把结果写到别人的会话上
  const stale = () => currentUser(app) !== owner;
  const ask = (options, onConfirm) => modal.show(Object.assign({
    success: (r) => { if (r && r.confirm && !stale()) onConfirm(r); else cancelled(); },
  }, options));

  function post(url, data, onBody, offlineMsg) {
    loading.show('请稍候…');
    const settle = (next) => { loading.hide(); if (stale()) cancelled(); else next(); };
    app.sendRequest({
      url, method: 'POST', data, hideLoading: true, autoErrorToast: false,
      success: (body) => settle(() => onBody(body || {})),
      fail: () => settle(() => done({ ok: false, msg: offlineMsg || OFFLINE })),
    });
  }

  function sendCode() {
    post('/api/sms/send', { phone }, (body) => {
      if (String(body.code) !== '200') { done({ ok: false, msg: body.msg || '验证码没有发送，请重试' }); return; }
      askCode('验证码已发送到 ' + maskPhone(phone));
    });
  }

  function askCode(tip) {
    ask({
      title: '输入验证码', content: tip,
      editable: true, inputType: 'number', maxlength: 6, placeholderText: '短信验证码',
      confirmText: '合并账号', cancelText: '取消',
      validate: (value) => (/^\d{4,6}$/.test(String(value || '').trim()) ? '' : '请输入短信里的数字验证码'),
    }, (r) => link(String(r.content).trim()));
  }

  function link(smsCode) {
    post('/api/account/phone/link', { phone, code: smsCode }, (body) => {
      if (body.errorCode === 'ACCOUNT_LINK_CODE_INVALID') { askCode('验证码错误或已过期，请重新输入'); return; }
      if (body.nextStep === 'CONFIRM' && body.linkTicket) {
        // 第一个弹框已说明并取得同意,短信又证明了是本人,这里不再问第二次
        if (!review) { join(body.linkTicket); return; }
        // 刚才说的是「客服合并、两边都保留」,现在能直接合并、会停用空账号:说法变了,要重新同意
        ask({
          title: '合并到一个账号？',
          content: maskPhone(phone) + ' 已有一个城瘾账号。两个账号会合并成一个：有内容的账号保留，空账号停用。',
          confirmText: '合并账号', cancelText: '取消',
        }, () => join(body.linkTicket));
        return;
      }
      finish(body);
    });
  }

  function join(linkTicket) {
    // 没收到回包时合并可能已完成:票据只能用一次,不重发,重新登录会进到正确的账号
    post('/api/account/phone/link/confirm', { linkTicket }, finish, '网络中断，请重新打开小程序查看账号');
  }

  function finish(body) {
    if (SUPPORT_CODES.indexOf(body.errorCode) >= 0) { support(body); return; }
    if (String(body.code) !== '200') { done({ ok: false, msg: body.msg || '绑定失败，请重试' }); return; }
    const d = body.data;
    if (!body.token || !d) { done({ ok: true, phone }); return; } // ALREADY_LINKED:原登录继续有效
    app.getSession().applySnapshot({
      authorization: body.token, user_id: d.id, user_type: d.userType,
      avatar: d.avatar || '', nickname: d.nickname || '', role: d.role,
    });
    done({ ok: true, phone, switched: String(d.id) !== owner });
  }

  function support(body) {
    // reviewOpen:客服申请已登记,付款时可以先用这个验证过的号码;其余情况服务端会拒绝下单,不给「继续支付」
    const open = body.errorCode === REVIEW && body.reviewOpen === true && !!phone;
    const text = open ? '合并交给客服，两边都会保留。' : '请联系客服处理，现在还没有任何改动。';
    const options = {
      title: SUPPORT_TITLE, contact: true,
      onContact: () => {
        if (!open || stale()) return;
        try { wx.setStorageSync(joiningKey(owner), Date.now()); } catch (e) { /* 存不下只影响资料页那一行 */ }
      },
    };
    if (open && paying) {
      ask(Object.assign(options, { content: '先付款，' + text, confirmText: '继续支付', cancelText: '取消' }),
        () => done({ ok: true, phone, reviewOpen: true }));
      return;
    }
    modal.show(Object.assign(options, { content: text, confirmText: '知道了', showCancel: false, complete: cancelled }));
  }

  if (stale()) { cancelled(); return true; }
  if (!verify) { support(res); return true; }
  ask({
    title: '合并到一个账号？',
    content: maskPhone(phone) + (review
      ? ' 已有一个城瘾账号。验证短信后，客服会帮你合并，两边都会保留。'
      : ' 已有一个城瘾账号。验证短信后,两个账号合并成一个:有内容的账号保留,空账号停用。'),
    confirmText: '获取验证码', cancelText: '取消',
  }, sendCode);
  return true;
}

module.exports = { offerAccountLink, isJoining, clearJoining };
