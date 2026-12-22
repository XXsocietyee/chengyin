package com.chengyinhub.business.it;

import com.chengyinhub.business.service.AccountMediaStorage;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;

/** 内存里的对象存储:键 → 上传时写在对象上的会员号(空串 = 没写归属)。 */
class FakeAccountMediaStorage implements AccountMediaStorage {
    final Map<String, String> objects = new ConcurrentHashMap<>();
    final List<String> deleted = Collections.synchronizedList(new ArrayList<>());
    final Set<String> looked = ConcurrentHashMap.newKeySet();
    volatile RuntimeException deleteFailure;
    /** true = 对象真的删掉了,但响应丢了。 */
    volatile boolean failAfterDelete;

    @Override
    public Owner ownerOf(String objectKey) {
        looked.add(objectKey);
        String owner = objects.get(objectKey);
        return owner == null ? Owner.missing() : new Owner(true, owner);
    }

    @Override
    public void delete(String objectKey) {
        if (deleteFailure != null && !failAfterDelete) throw deleteFailure;
        deleted.add(objectKey);
        objects.remove(objectKey);
        if (deleteFailure != null) throw deleteFailure;
    }
}
