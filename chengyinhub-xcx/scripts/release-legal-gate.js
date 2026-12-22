// 运营主体按营业执照（负责人 2026-12-22 确认）；原运营主体和「待填】」都不能再出现，否则拦住提审。
const REQUIRED_LEGAL_TEXTS = [
  '上海城瘾科技有限公司',
  '上海市浦东新区龙东大道6111号1幢C303室',
  '91310115MAK7CLFC65',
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
