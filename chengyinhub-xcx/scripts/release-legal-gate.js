// 运营主体（负责人 2026-12-22 决定）：Shanghai Chengyin Technology Co., Ltd.。中文全称和注册地址以营业执照为准；
// 「待填】」没填完时，下面的检查必须拦住提审，原运营主体也不能再出现。
const REQUIRED_LEGAL_TEXTS = [
  '【公司中文全称待填】',
  '【注册地址待填】',
  '15229020419',
  '2026-08-12',
  '暂不面向未成年人提供注册和使用服务',
  '未满十八周岁',
];

function validateAgreementDocs(source) {
  if (/占位版本|占位文案|占位说明|正式条款以|最终发布版|法务\/律师最终版本|待填】/.test(source)) {
    return '用户协议或注销须知仍含占位/未定稿文案';
  }
  if (/吾令|锦业路1号绿地领海/.test(source)) {
    return '用户协议或注销须知仍写着原运营主体或原注册地址';
  }
  if (REQUIRED_LEGAL_TEXTS.some(text => !source.includes(text))) {
    return '用户协议缺少已确认的运营主体、地址、客服电话、生效日期或未成年人规则';
  }
  return '';
}

module.exports = { REQUIRED_LEGAL_TEXTS, validateAgreementDocs };
