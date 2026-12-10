/* pages/club 字典(ns: clubApply)。WXML 写 {{L.key || '中文原文'}}:中文原文是 zh 的唯一来源,只被 WXML 用的 key 只写 en;JS 里 t() 取的 key 中英都写。 */
const i18n = require('../../../utils/i18n');
module.exports = i18n.register('clubApply', {
  zh: {
    step1: '先认识一下你', step2: '你带过多少场？', step3: '你能自己做哪些？', step4: '有资质就传一份',
    expNone: '没有经验', exp1: '1-5场', exp2: '5-20场', exp3: '20场以上',
    eligibilityRetry: '暂时无法确认当前账号的主理人资格，请重试', nameRequired: '请填写称呼', contactRequired: '请填写联系方式', expRequired: '请选择你带过多少场',
    max9: '最多9张', merchantNo: '商家账号不能申请主理人', submitRetry: '提交没有完成，请稍后重试', netRetry: '网络异常，请检查连接后重试'
  },
  en: {
    isEn: true,
    step1: 'Let\'s get to know you', step2: 'How many outings have you led?', step3: 'What can you do yourself?', step4: 'Upload any credentials you have',
    expNone: 'No experience', exp1: '1–5 outings', exp2: '5–20 outings', exp3: '20+ outings',
    eligibilityRetry: 'Couldn\'t confirm organizer eligibility for this account — please retry', nameRequired: 'Enter your name', contactRequired: 'Enter your contact details', expRequired: 'Choose how many outings you\'ve led',
    max9: 'Up to 9 images', merchantNo: 'Merchant accounts can\'t apply to be an organizer', submitRetry: 'Couldn\'t submit — please try again later', netRetry: 'Network error — check your connection and retry',
    becomeOwner: 'Become an organizer', loginToApply: 'Log in to apply as an organizer', eligibilityUnknown: 'Organizer eligibility not confirmed', login: 'Log in', recheck: 'Check again',
    alreadyMerchant: 'This account is already a merchant', merchantActiveSub: 'One account can\'t be both a merchant and a club organizer — switch to the merchant side to keep going', merchantRecordSub: 'This account has a merchant application — one account can\'t be both a merchant and a club organizer',
    toMerchant: 'Switch to merchant side', viewMerchantApp: 'View merchant application', back: 'Back', introA: 'Turn the people you lead', introB: 'into your club',
    nameLabel: 'Name / nickname', namePh: 'What should we call you', nameAria: 'Name or nickname, required', contactLabel: 'Contact', contactPh: 'Phone or WeChat ID', contactAria: 'Contact, required',
    identityLabel: 'About you (optional)', identityPh: 'e.g. campus club lead / outdoor guide', coFoundersLabel: 'Co-founders (optional)', coFoundersPh: 'Separate names with commas', contactPrivate: 'Your contact isn\'t shown publicly',
    maxSizeLabel: 'Largest group led (optional)', eg50: 'e.g. 50', avgSizeLabel: 'Average group size (optional)', eg20: 'e.g. 20',
    capRouteAria: 'Can design city routes', capRoute: 'Can design city routes', capTaskAria: 'Can design tasks or puzzles', capTask: 'Can design tasks · puzzles', capNpcAria: 'Can run NPCs or roles', capNpc: 'Can run NPCs · roles', capCoop: 'Can work with merchants',
    certAria: 'Hold a tour guide or travel license', cert: 'Tour guide / travel license', certImages: 'Credentials / case photos', submitFail: 'Submission not completed', retry: 'Retry',
    becomeClubOwner: 'Become a club organizer', next: 'Next', submitting: 'Submitting…', statusUnknown: 'Organizer status not confirmed', reconfirm: 'Check again',
    active: 'Active', owner: 'Organizer', clubsAllowed: 'Clubs you can create', upTo2: 'Up to 2', createMyClub: 'Create my club'
  }
});
