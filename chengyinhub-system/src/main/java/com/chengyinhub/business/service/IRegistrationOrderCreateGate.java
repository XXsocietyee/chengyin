package com.chengyinhub.business.service;

import com.chengyinhub.business.domain.dto.RegistrationRequest;

/** 仅在持久化幂等 winner 不存在时执行的建单前报价与支付就绪门禁。 */
public interface IRegistrationOrderCreateGate {
    void validate(Long memberId, RegistrationRequest request);

    /**
     * 购买前核对已保存的参与人姓名与账号绑定手机号；不使用客户端资料作为完成证明。
     * 账号没有手机号、但有等待客服合并的申请时，phone 必须是本人在该申请里用短信验证过的号码。
     *
     * @param phone 建单用请求里的号码，继续支付用已落库报名单上的号码
     */
    void validatePurchaseProfile(Long memberId, String realName, String phone);

    /**
     * 只看「谁买、买的是谁家」的拒绝(商家打烊、商家报俱乐部活动),与 validate 同一套判据和文案。
     * 报价也走这一道,免得给一个下单时必被拒的人报出价格(r1 F3)。
     */
    void validateBuyer(Long memberId, RegistrationRequest request);
}
