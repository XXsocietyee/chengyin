const PERMISSIONS = Object.freeze({
  BASIC_READ: 'merchant:basic:read',
  PROFILE_WRITE: 'merchant:profile:write',
  PROJECT_MANAGE: 'merchant:project:manage',
  VERIFY: 'merchant:verify',
  VERIFY_RECORD_READ: 'merchant:verify:record:read',
  ORDER_READ: 'merchant:order:read',
  CRM_READ: 'merchant:crm:read',
  CRM_SENSITIVE_READ: 'merchant:crm:sensitive:read',
  CRM_SEGMENT: 'merchant:crm:segment',
  CRM_EXPORT: 'merchant:crm:export',
  FINANCE_READ: 'merchant:finance:read',
  AFTERCARE_READ: 'merchant:aftercare:read',
  AFTERCARE_RESPOND: 'merchant:aftercare:respond',
  MARKETING_READ: 'merchant:marketing:read',
  MARKETING_WRITE: 'merchant:marketing:write',
  COUPON_MANAGE: 'merchant:coupon:manage',
  COOP_MANAGE: 'merchant:coop:manage',
  OPERATOR_MANAGE: 'merchant:operator:manage',
});

const KNOWN_PERMISSIONS = new Set(Object.keys(PERMISSIONS).map((key) => PERMISSIONS[key]));
// L10-092(业主 2026-11-24 默认项 A):18 项权限只在这一张对照表里写一次;未开通(全 false)与已开通两处都由它生成,结果不变。
const FLAG_PERMISSIONS = Object.freeze([
  ['canReadBasic', PERMISSIONS.BASIC_READ],
  ['canWriteProfile', PERMISSIONS.PROFILE_WRITE],
  ['canManageProjects', PERMISSIONS.PROJECT_MANAGE],
  ['canVerify', PERMISSIONS.VERIFY],
  ['canReadVerifyRecords', PERMISSIONS.VERIFY_RECORD_READ],
  ['canReadOrders', PERMISSIONS.ORDER_READ],
  ['canReadCrm', PERMISSIONS.CRM_READ],
  ['canReadCrmSensitive', PERMISSIONS.CRM_SENSITIVE_READ],
  ['canSegmentCrm', PERMISSIONS.CRM_SEGMENT],
  ['canExportCrm', PERMISSIONS.CRM_EXPORT],
  ['canReadFinance', PERMISSIONS.FINANCE_READ],
  ['canReadAftercare', PERMISSIONS.AFTERCARE_READ],
  ['canRespondAftercare', PERMISSIONS.AFTERCARE_RESPOND],
  ['canReadMarketing', PERMISSIONS.MARKETING_READ],
  ['canWriteMarketing', PERMISSIONS.MARKETING_WRITE],
  ['canManageCoupons', PERMISSIONS.COUPON_MANAGE],
  ['canManageCoop', PERMISSIONS.COOP_MANAGE],
  ['canManageOperators', PERMISSIONS.OPERATOR_MANAGE],
]);

function flagsFor(access) {
  const out = {};
  FLAG_PERMISSIONS.forEach(([flag, permission]) => { out[flag] = !!access && hasPermission(access, permission); });
  return out;
}

const ROLE_LABELS = Object.freeze({
  MERCHANT_OWNER: '店主',
  MERCHANT_MANAGER: '店长',
  MERCHANT_CHECKIN: '核销员',
  MERCHANT_MARKETING: '运营',
  MERCHANT_FINANCE: '财务',
});

function inactiveMerchant(source) {
  if (!validMerchant(source)) return null;
  return {
    id: source.id,
    name: typeof source.name === 'string' ? source.name : '',
    logo: typeof source.logo === 'string' ? source.logo : '',
    status: source.status,
    accountStatus: source.accountStatus,
  };
}

// 有本人商家行、但经营身份未生效的状态。ACTIVATING(1201 A-01)= 资料已通过且启用,身份还没能生效(如持久角色不是商家)。
const APPLICATION_STATES = Object.freeze(['PENDING', 'REJECTED', 'DISABLED', 'ACTIVATING']);

function inactiveAccess(raw) {
  const source = raw || {};
  const applicationState = APPLICATION_STATES.indexOf(source.applicationState) >= 0
    && source.roleCode === 'MERCHANT_OWNER' && validMerchant(source.merchant)
    ? source.applicationState : 'NONE';
  return {
    active: false,
    merchant: applicationState === 'NONE' ? null : inactiveMerchant(source.merchant),
    roleCode: applicationState === 'NONE' ? '' : 'MERCHANT_OWNER',
    roleName: applicationState === 'NONE' ? '' : ROLE_LABELS.MERCHANT_OWNER,
    applicationState,
    permissions: [],
    ...flagsFor(null),
  };
}

function invalidAccess() {
  return Object.assign(inactiveAccess(), { invalid: true });
}

function hasPermission(access, permission) {
  return !!(access && access.active === true
    && KNOWN_PERMISSIONS.has(permission)
    && Array.isArray(access.permissions)
    && access.permissions.indexOf(permission) >= 0);
}

function validMerchant(merchant) {
  if (!merchant || typeof merchant !== 'object' || Array.isArray(merchant)) return false;
  if (typeof merchant.id === 'number') return Number.isSafeInteger(merchant.id) && merchant.id > 0;
  return typeof merchant.id === 'string' && /^[1-9]\d*$/.test(merchant.id);
}

/**
 * access/me 的唯一前端投影。active、主体、固定角色、权限数组必须同时可信；
 * 任一层脏数据都关闭，而不是沿用旧全局 role/userType 放行。
 */
function normalizeMerchantAccess(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return invalidAccess();
  const source = raw;
  if (source.active !== true) {
    if (source.applicationState === 'NONE') return inactiveAccess(source);
    if (APPLICATION_STATES.indexOf(source.applicationState) >= 0
        && source.roleCode === 'MERCHANT_OWNER' && validMerchant(source.merchant)) {
      return inactiveAccess(source);
    }
    return invalidAccess();
  }
  if (!validMerchant(source.merchant) || !Object.prototype.hasOwnProperty.call(ROLE_LABELS, source.roleCode)) {
    return invalidAccess();
  }
  const permissions = Array.isArray(source.permissions)
    ? Array.from(new Set(source.permissions.filter((item) => typeof item === 'string' && KNOWN_PERMISSIONS.has(item))))
    : [];
  const access = {
    active: true,
    merchant: {
      id: source.merchant.id,
      name: typeof source.merchant.name === 'string' ? source.merchant.name : '',
      logo: typeof source.merchant.logo === 'string' ? source.merchant.logo : '',
    },
    roleCode: source.roleCode,
    roleName: ROLE_LABELS[source.roleCode],
    permissions,
  };
  return Object.assign(access, flagsFor(access));
}

function roleName(roleCode) {
  return Object.prototype.hasOwnProperty.call(ROLE_LABELS, roleCode) ? ROLE_LABELS[roleCode] : '未知岗位';
}

module.exports = {
  APPLICATION_STATES,
  PERMISSIONS,
  ROLE_LABELS,
  inactiveAccess,
  hasPermission,
  normalizeMerchantAccess,
  roleName,
};
