/* pages/club 字典(ns: clubCreate)。WXML 写 {{L.key || '中文原文'}}:中文原文是 zh 的唯一来源,只被 WXML 用的 key 只写 en;JS 里 t() 取的 key 中英都写。 */
const i18n = require('../../../utils/i18n');
module.exports = i18n.register('clubCreate', {
  zh: {
    typeCampus: '校园社团', typeTravel: '旅行组织', typeInterest: '兴趣社群', typeBusiness: '商业活动组织方', typeCreator: '内容创作团队', typeOther: '其他',
    eligibilityRetry: '暂时无法确认主理人资格，请重新检查', quotaRetry: '俱乐部名额加载失败，请重试', quotaFail: '俱乐部名额加载失败', netRetry: '网络异常，请检查连接后重试',
    discardTitle: '放弃创建俱乐部？', discardBody: '已填写的信息和上传的图片不会保留。', discard: '放弃', keepFilling: '继续填写',
    nameTaken: '俱乐部名称已被使用，请换一个', typeRequired: '请选择俱乐部类型', nameRequired: '请给俱乐部起个名字', cityRequired: '请填写所在城市', max3: '最多选 3 个',
    missType: '选择俱乐部类型', missName: '填写俱乐部名称', missCity: '填写所在城市', pleaseFirst: '请先{what}', createRetry: '创建没有完成，请稍后重试'
  },
  en: {
    isEn: true,
    typeCampus: 'Campus club', typeTravel: 'Travel group', typeInterest: 'Interest community', typeBusiness: 'Event business', typeCreator: 'Content creators', typeOther: 'Other',
    eligibilityRetry: 'Couldn\'t confirm organizer eligibility — please check again', quotaRetry: 'Couldn\'t load your club quota — please retry', quotaFail: 'Couldn\'t load your club quota', netRetry: 'Network error — check your connection and retry',
    discardTitle: 'Discard this club?', discardBody: 'What you\'ve filled in and uploaded won\'t be kept.', discard: 'Discard', keepFilling: 'Keep editing',
    nameTaken: 'That club name is taken — try another', typeRequired: 'Choose a club type', nameRequired: 'Give your club a name', cityRequired: 'Enter your city', max3: 'Pick up to 3',
    missType: 'choose a club type', missName: 'enter a club name', missCity: 'enter your city', pleaseFirst: 'Please {what} first', createRetry: 'Couldn\'t create — please try again later',
    redirecting: 'Opening the organizer application', checking: 'Checking you can create a club', openingApply: 'Opening the application…', eligibilityUnknown: 'Eligibility not confirmed', recheck: 'Check again', goBack: 'Go back',
    loginToCreate: 'Log in to create a club', login: 'Log in', becomeOwnerFirst: 'Become a club organizer first', becomeOwnerSub: 'Once approved you can create and manage clubs', goApply: 'Apply now',
    limitTitle: 'Club limit reached', limitSub: 'Each organizer can create up to 2 clubs', manageMine: 'Manage my clubs', resubmitted: 'Resubmitted — awaiting review', created: 'Club created', goManage: 'Go to club management',
    introTitle: 'Start a club', start: 'Get started', q1: 'Choose your club type', q2: 'What best fits your activities?', q3: 'Fill in your club profile', q4: 'Which city is your club in?',
    selected: 'Selected', coverAria: 'Choose club cover', coverPh: 'Cover · 16:9 landscape', logoAria: 'Choose club logo', nameLabel: 'Club name', nameAria: 'Club name, required', namePh: 'Name your club',
    introLabel: 'One-line intro (optional)', introAria: 'One-line intro, optional', introPh: 'Say what your club is about in one line', cityLabel: 'City', cityAria: 'City, required', cityPh: 'e.g. Shanghai',
    kwLabel: 'Keywords (optional)', kwAria: 'Keywords, optional', kwPh: 'Comma-separated, e.g. hiking, photography', styleLabel: 'Style / vibe (optional)', styleAria: 'Style or vibe, optional', stylePh: 'e.g. immersive story',
    createFail: 'Club not created', renameIt: 'Change name', retry: 'Retry', next: 'Next', createClub: 'Create club', creating: 'Creating…'
  }
});
