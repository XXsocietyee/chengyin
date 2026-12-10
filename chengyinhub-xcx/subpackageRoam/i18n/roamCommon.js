/* subpackageRoam 字典(ns: roamCommon):分包内共用的日期 / 星期写法(roam-format 的 dateFull 等)。 */
const i18n = require('../../utils/i18n');
module.exports = i18n.register('roamCommon', {
  zh: { dateFull: '{month}月{day}日 周{wd}', dateNA: '日期不可用', monthText: '{year}年{month}月', dayParts: '凌晨,上午,下午,晚上' },
  en: { isEn: true, dateFull: '{wd}, {mon} {day}', dateNA: 'Date unavailable', monthText: '{mon} {year}', dayParts: 'Late night,Morning,Afternoon,Evening' }
});
