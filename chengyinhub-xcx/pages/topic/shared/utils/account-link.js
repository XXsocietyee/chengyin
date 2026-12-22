// 绑定手机号时,号码已属于另一个账号:问清楚 → 短信验证 → 合并成一个账号。契约见 docs/api/account-link.md。
// 微信给的号码不保证此刻仍在本人手里(号码会被回收重发),所以合并前必须再收一次短信。
// 个人资料与结算层各放一份逐字相同的副本(shared-copies-identical 守着),不占主包。
// 只用现有确认框,不加新页面;不显示另一个账号的昵称、头像或内容——它可能属于陌生人。
const modal = require('../../../../utils/modal.js');
const loading = require('../../../../utils/loading.js');

const SUPPORT_TEXT = {
  ACCOUNT_LINK_REVIEW_REQUIRED: '两个账号里都有内容,自动合并会丢掉一边。请联系客服合并,两边现在都没有改动。',
  ACCOUNT_LINK_IDENTIFIER_CONFLICT: '两个账号各有自己的登录方式,需要客服处理。两边现在都没有改动。',
  ACCOUNT_LINK_ACCOUNT_UNAVAILABLE: '这个号码需要客服处理。当前账号没有改动。',
};
const OFFLINE = '网络错误，请重试';

function maskPhone(phone) {
  return phone.slice(0, 3) + '****' + phone.slice(-4);
}

/**
 * 回包是「号码已有账号」就接手并返回 true,否则返回 false 由页面照旧提示。
 * done({ ok: true, phone })            已绑定,仍是当前账号,页面接着往下走
 * done({ ok: true, phone, switched })  已换成原账号的登录,页面要重新打开
 * done({ ok: false, msg })             没绑成;msg 为空表示用户取消或弹框里已说明
 */
function offerAccountLink(app, res, done) {
  const code = res && res.errorCode;
  if (SUPPORT_TEXT[code]) { askSupport(code, done); return true; }
  if (code !== 'ACCOUNT_LINK_CONFIRM_REQUIRED' || res.nextStep !== 'VERIFY_SMS' || !/^1\d{10}$/.test(res.phone || '')) return false;

  const phone = res.phone;
  const owner = String(app.getUserID() || '');
  const cancelled = () => done({ ok: false, msg: '' });
  // 弹框或请求期间换了登录:这次绑定作废,不能把结果写到别人的会话上
  const stale = () => String(app.getUserID() || '') !== owner;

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
    modal.show({
      title: '输入验证码', content: tip,
      editable: true, inputType: 'number', maxlength: 6, placeholderText: '短信验证码',
      confirmText: '合并账号', cancelText: '取消',
      validate: (value) => (/^\d{4,6}$/.test(String(value || '').trim()) ? '' : '请输入短信里的数字验证码'),
      success: (r) => { if (r && r.confirm) link(String(r.content).trim()); else cancelled(); },
    });
  }

  function link(smsCode) {
    post('/api/account/phone/link', { phone, code: smsCode }, (body) => {
      if (body.errorCode === 'ACCOUNT_LINK_CODE_INVALID') { askCode('验证码错误或已过期，请重新输入'); return; }
      // 第一个弹框已说明并取得同意,短信又证明了是本人,这里不再问第二次
      if (body.nextStep === 'CONFIRM' && body.linkTicket) {
        // 没收到回包时合并可能已完成:票据只能用一次,不重发,重新登录会进到正确的账号
        post('/api/account/phone/link/confirm', { linkTicket: body.linkTicket }, finish, '网络中断，请重新打开小程序查看账号');
        return;
      }
      finish(body);
    });
  }

  function finish(body) {
    if (SUPPORT_TEXT[body.errorCode]) { askSupport(body.errorCode, done); return; }
    if (String(body.code) !== '200') { done({ ok: false, msg: body.msg || '绑定失败，请重试' }); return; }
    const d = body.data;
    if (!body.token || !d) { done({ ok: true, phone }); return; } // ALREADY_LINKED:原登录继续有效
    app.getSession().applySnapshot({
      authorization: body.token, user_id: d.id, user_type: d.userType,
      avatar: d.avatar || '', nickname: d.nickname || '', role: d.role,
    });
    done({ ok: true, phone, switched: String(d.id) !== owner });
  }

  modal.show({
    title: '合并到一个账号？',
    content: maskPhone(phone) + ' 已有一个城瘾账号。验证短信后,两个账号合并成一个:有内容的账号保留,空账号停用。',
    confirmText: '获取验证码', cancelText: '取消',
    success: (r) => { if (r && r.confirm) sendCode(); else cancelled(); },
  });
  return true;
}

function askSupport(code, done) {
  modal.show({
    title: '需要客服处理', content: SUPPORT_TEXT[code], contact: true, confirmText: '知道了', showCancel: false,
    complete: () => done({ ok: false, msg: '' }),
  });
}

module.exports = { offerAccountLink };
