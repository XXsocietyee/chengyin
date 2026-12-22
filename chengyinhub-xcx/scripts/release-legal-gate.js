const REQUIRED_LEGAL_TEXTS = [
  '【待填：公司注册名称】',
  '【待填：注册地址】',
  '15229020419',
  '2026-08-12',
  '暂不面向未成年人提供注册和使用服务',
  '未满十八周岁',
];

// 运营主体已变更：旧公司的名称和地址不得再出现在发版文本里。
const FORMER_OPERATOR = /西安吾令|锦业路/;

function validateAgreementDocs(source) {
  if (/【待填|占位版本|占位文案|占位说明|正式条款以|最终发布版|法务\/律师最终版本/.test(source)) {
    return '用户协议或注销须知仍含占位/未定稿文案';
  }
  if (FORMER_OPERATOR.test(source)) {
    return '用户协议或注销须知仍写着旧的运营主体';
  }
  if (REQUIRED_LEGAL_TEXTS.some(text => !source.includes(text))) {
    return '用户协议缺少已确认的运营主体、地址、客服电话、生效日期或未成年人规则';
  }
  return '';
}

module.exports = { REQUIRED_LEGAL_TEXTS, validateAgreementDocs };
