package com.chengyinhub.business.service.privacy;

/** 数据副本业务拒绝；errorCode 原样下发给 App（见 docs/api/personal-data-copy.md）。 */
public class PersonalDataCopyException extends RuntimeException {
    private final String errorCode;

    public PersonalDataCopyException(String errorCode, String message) {
        super(message);
        this.errorCode = errorCode;
    }

    public String getErrorCode() {
        return errorCode;
    }
}
