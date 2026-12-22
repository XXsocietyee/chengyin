// 手机号属于另一个账号时(/api/getwxbindphone 回 linkTicket),问一次要不要切回那个账号。
// 确认后服务端把当前空账号的微信身份并过去,并直接返回原账号的会话。
const modal = require('./modal.js');
const toast = require('./toast.js');

/** 回包带切换凭证就接手并返回 true;nextUrl = 切换成功后重新打开的页面。 */
function offerAccountSwitch(app, res, nextUrl) {
  if (!res || !res.linkTicket) return false;
  modal.show({
    title: '切换到原账号？',
    content: res.msg + '。切换后，当前这个空账号会注销，以后用微信登录就是原账号。',
    confirmText: '切换',
    cancelText: '取消',
    success: function (r) {
      if (!r || !r.confirm) return;
      app.sendRequest({
        url: '/api/member/link/confirm',
        method: 'POST',
        data: { ticket: res.linkTicket },
        success: function (body) {
          const d = body && body.data;
          if (!body || body.code != '200' || !body.token || !d) {
            toast((body && body.msg) || '切换失败，请重试');
            return;
          }
          app.getSession().applySnapshot({
            authorization: body.token, user_id: d.id, user_type: d.userType,
            avatar: d.avatar || '', nickname: d.nickname || '', role: d.role,
          });
          wx.reLaunch({ url: nextUrl });
        },
        fail: function () { toast('网络错误，请重试'); },
      });
    },
  });
  return true;
}

module.exports = { offerAccountSwitch };
