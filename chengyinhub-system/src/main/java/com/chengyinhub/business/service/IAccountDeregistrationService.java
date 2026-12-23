package com.chengyinhub.business.service;

import com.chengyinhub.business.domain.vo.DeregistrationStatusVO;

import java.util.Date;

public interface IAccountDeregistrationService {
    DeregistrationStatusVO precheck(Long memberId);

    DeregistrationStatusVO apply(Long memberId);

    DeregistrationStatusVO cancel(Long memberId);

    DeregistrationStatusVO status(Long memberId);

    int executeDue(Date now);

    /** 补完已注销账号剩下的关系清理;返回补完的账号数。开关关着时为 0。 */
    default int finishRelations(Date now) {
        return 0;
    }
}
