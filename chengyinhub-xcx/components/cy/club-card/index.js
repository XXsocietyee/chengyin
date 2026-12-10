// 玩家看兴趣与入会权益，合作方看带队能力；不改变账号身份或权限。
const cyI18n = require('../cy-i18n.js');
Component({
  behaviors: [cyI18n.behavior],
  properties: {
    club: { type: Object, value: null },
    loading: { type: Boolean, value: false },
    interactive: { type: Boolean, value: false },
    audience: { type: String, value: 'player' },
    cta: { type: String, value: '' },
  },
  // 2026-12-04:#34(4648a916)已去掉俱乐部卡 Logo,_logoFailed / onLogoError 无 WXML 消费与绑定,随之删除(U3/U4)
  data: { _data: '', _tags: [], _joined: false, _coverFailed: false },
  observers: {
    'club, audience': function (club, audience) {
      const c = club || {};
      const data = [];
      if (c.memberCount != null) data.push(cyI18n.t('cc.members', { n: c.memberCount }));
      if (c.topicCount != null) data.push(cyI18n.t('cc.groups', { n: c.topicCount }));
      const joined = c.isJoined === true || c.isJoined === 1;
      const owner = c.isOwner === true || c.isOwner === 1;
      let tags = [];
      if (audience === 'merchant') {
        if (Number(c.canDesignRoute) === 1) tags.push(cyI18n.t('cc.route'));
        if (Number(c.canNpc) === 1) tags.push(cyI18n.t('cc.npc'));
        if (Number(c.canMerchantCoop) === 1) tags.push(cyI18n.t('cc.merchant'));
        if (Number(c.hasGuideCert) === 1) tags.push(cyI18n.t('cc.guide'));
      } else {
        tags = splitList(c.clubType).concat(splitList(c.keywords), splitList(c.tags));
        if (club && owner) tags.unshift(cyI18n.t('cc.mine'));
        else if (club && !joined) tags.push(cyI18n.t(Number(c.joinPolicy) === 1 ? 'cc.review' : 'cc.free'));
        if (Number(c.prioritySignupEnabled) === 1) tags.push(cyI18n.t('cc.priority'));
      }
      this.setData({ _data: data.join(' · '), _tags: Array.from(new Set(tags)), _joined: joined, _coverFailed: false });
    },
  },
  methods: {
    onTap() { if (!this.data.loading && this.data.club) this.triggerEvent('tap'); },
    onCoverError() { this.setData({ _coverFailed: true }); },
  },
});
function splitList(value) {
  if (!value) return [];
  if (typeof value === 'string') {
    const s = value.trim();
    if (s[0] === '[') { try { value = JSON.parse(s); } catch (_) { return []; } }
    else value = s.split(/[,;、，；]+/);
  }
  return Array.isArray(value) ? value.filter(v => typeof v === 'string').map(v => v.trim()).filter(Boolean) : [];
}
