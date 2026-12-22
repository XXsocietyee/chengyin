package com.chengyinhub.business.service;

/** 注销账号照片删除用到的两个对象存储动作;测试用替身,绝不连真实存储。 */
public interface AccountMediaStorage {

    /** 上传时由服务端写在对象上的会员号。对象不存在返回 {@link Owner#missing()},没写归属返回空归属。 */
    Owner ownerOf(String objectKey);

    /** 删除对象;对象已不存在也算成功。 */
    void delete(String objectKey);

    record Owner(boolean exists, String memberId) {
        public static Owner missing() {
            return new Owner(false, null);
        }
    }
}
