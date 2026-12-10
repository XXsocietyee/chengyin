/* subpackageP3 字典(ns: p3Camera,集邮相机)。WXML 写 {{L.key || '中文原文'}}:中文原文是 zh 的唯一来源,只被 WXML 用的 key 只写 en;JS 里 t() 取的 key 中英都写。 */
const i18n = require('../../utils/i18n');
module.exports = i18n.register('p3Camera', {
  zh: {
    notSaved: '暂时未能存入', camFail: '相机没能启动', shotFail: '拍摄失败', cropFail: '取景框裁切失败，请重拍', processFail: '照片处理失败，请重拍', readFail: '读取照片失败，请重拍',
    confirmLast: '请先确认上次入册结果', uploadFail: '照片上传失败，请重试', notUploaded: '照片还没上传', cantSave: '暂时无法安全保存，请稍后重试', notSubmitted: '本次入册未提交',
    saved: '已入册', saveFail: '保存失败，请重试', unconfirmed: '保存结果待确认，请重试', unconfirmedTitle: '入册结果待确认'
  },
  en: {
    isEn: true,
    notSaved: 'Couldn\'t save yet', camFail: 'Camera didn\'t start', shotFail: 'Couldn\'t take the photo', cropFail: 'Couldn\'t crop the frame — please retake', processFail: 'Couldn\'t process the photo — please retake', readFail: 'Couldn\'t read the photo — please retake',
    confirmLast: 'Confirm your last save first', uploadFail: 'Photo upload failed — please retry', notUploaded: 'Photo not uploaded yet', cantSave: 'Can\'t save safely right now — please try again later', notSubmitted: 'This stamp wasn\'t saved',
    saved: 'Added to album', saveFail: 'Save failed — please retry', unconfirmed: 'Save not confirmed — please retry', unconfirmedTitle: 'Save not confirmed',
    closeFrame: 'Close viewfinder', openSettings: 'Turn on in Settings', goBack: 'Go back', shoot: 'Take photo', retry: 'Retry', retake: 'Retake', savingLabel: 'Saving to stamp album', save: 'Save to album', saving: 'Saving…'
  }
});
