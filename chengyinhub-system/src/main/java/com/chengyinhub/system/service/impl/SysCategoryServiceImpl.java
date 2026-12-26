package com.chengyinhub.system.service.impl;

import java.util.List;
import com.chengyinhub.common.utils.DateUtils;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import com.chengyinhub.system.mapper.SysCategoryMapper;
import com.chengyinhub.system.domain.SysCategory;
import com.chengyinhub.system.service.ISysCategoryService;

/**
 * 活动、主题等分类Service业务层处理
 * 
 * @author webxh
 * @date 2025-08-31
 */
@Service
public class SysCategoryServiceImpl implements ISysCategoryService 
{
    @Autowired
    private SysCategoryMapper sysCategoryMapper;

    /**
     * K1:按 id 取分类的进程内只读缓存。主题列表 / 活动列表 / 主题详情每次请求都按 id 读分类,
     * 分类只在后台增删改。显式 TTL {@value #BY_ID_TTL_MS} ms;本类任何写操作立即清空。
     * 写只经本服务(SysCategoryMapper 无其它调用方),多实例部署时别的实例最多滞后一个 TTL。
     * 出参一律是副本,调用方改字段(如翻译)不会污染缓存。
     */
    static final long BY_ID_TTL_MS = 5 * 60_000L;
    private final java.util.concurrent.ConcurrentHashMap<Long, CachedCategory> byIdCache = new java.util.concurrent.ConcurrentHashMap<>();
    private java.util.function.LongSupplier clock = System::currentTimeMillis;

    private static final class CachedCategory
    {
        final SysCategory value;
        final long expiresAt;
        CachedCategory(SysCategory value, long expiresAt) { this.value = value; this.expiresAt = expiresAt; }
    }

    /** 测试钩子:注入时钟以验证 TTL。 */
    void setClock(java.util.function.LongSupplier clock) { this.clock = clock; }

    private void invalidateByIdCache()
    {
        byIdCache.clear();
    }

    /** selectSysCategoryListByIds 的固定顺序:sort_id 升序(空值在前),再按 id 升序。 */
    private static final java.util.Comparator<SysCategory> BY_SORT_THEN_ID = java.util.Comparator
            .comparing(SysCategory::getSortId, java.util.Comparator.nullsFirst(java.util.Comparator.<Long>naturalOrder()))
            .thenComparing(SysCategory::getId, java.util.Comparator.nullsFirst(java.util.Comparator.<Long>naturalOrder()));

    private static SysCategory copyOf(SysCategory source)
    {
        SysCategory copy = new SysCategory();
        org.springframework.beans.BeanUtils.copyProperties(source, copy);
        if (source.getSubCategoryList() != null) copy.setSubCategoryList(new java.util.ArrayList<>(source.getSubCategoryList()));
        if (!source.getParams().isEmpty()) copy.setParams(new java.util.HashMap<>(source.getParams()));
        return copy;
    }

    /**
     * 查询活动、主题等分类
     * 
     * @param id 活动、主题等分类主键
     * @return 活动、主题等分类
     */
    @Override
    public SysCategory selectSysCategoryById(Long id)
    {
        return sysCategoryMapper.selectSysCategoryById(id);
    }

    /**
     * 查询活动、主题等分类列表
     * 
     * @param sysCategory 活动、主题等分类
     * @return 活动、主题等分类
     */
    @Override
    public List<SysCategory> selectSysCategoryList(SysCategory sysCategory)
    {
        return sysCategoryMapper.selectSysCategoryList(sysCategory);
    }

    /**
     * 新增活动、主题等分类
     * 
     * @param sysCategory 活动、主题等分类
     * @return 结果
     */
    @Override
    public int insertSysCategory(SysCategory sysCategory)
    {
        sysCategory.setCreateTime(DateUtils.getNowDate());
        try { return sysCategoryMapper.insertSysCategory(sysCategory); } finally { invalidateByIdCache(); }
    }

    /**
     * 修改活动、主题等分类
     * 
     * @param sysCategory 活动、主题等分类
     * @return 结果
     */
    @Override
    public int updateSysCategory(SysCategory sysCategory)
    {
        sysCategory.setUpdateTime(DateUtils.getNowDate());
        try { return sysCategoryMapper.updateSysCategory(sysCategory); } finally { invalidateByIdCache(); }
    }

    /**
     * 批量删除活动、主题等分类
     * 
     * @param ids 需要删除的活动、主题等分类主键
     * @return 结果
     */
    @Override
    public int deleteSysCategoryByIds(Long[] ids)
    {
        try { return sysCategoryMapper.deleteSysCategoryByIds(ids); } finally { invalidateByIdCache(); }
    }

    /**
     * 删除活动、主题等分类信息
     * 
     * @param id 活动、主题等分类主键
     * @return 结果
     */
    @Override
    public int deleteSysCategoryById(Long id)
    {
        try { return sysCategoryMapper.deleteSysCategoryById(id); } finally { invalidateByIdCache(); }
    }

    /**
     *  根据ids查询分类
     * @param categoryIds
     * @return
     */
    @Override
    public List<SysCategory> selectSysCategoryListByIds(String[] categoryIds) {
        if (categoryIds == null || categoryIds.length == 0) {
            return sysCategoryMapper.selectSysCategoryListByIds(categoryIds);
        }
        java.util.TreeSet<Long> ids = new java.util.TreeSet<>();
        for (String raw : categoryIds) {
            if (raw == null) continue;
            try {
                ids.add(Long.valueOf(raw.trim()));
            } catch (NumberFormatException e) {
                // 非数字 id 不进缓存,整次原样交给 SQL(保持旧行为)。
                return sysCategoryMapper.selectSysCategoryListByIds(categoryIds);
            }
        }
        long now = clock.getAsLong();
        java.util.Map<Long, SysCategory> found = new java.util.HashMap<>();
        List<String> missing = new java.util.ArrayList<>();
        for (Long id : ids) {
            CachedCategory hit = byIdCache.get(id);
            if (hit != null && hit.expiresAt > now) { if (hit.value != null) found.put(id, hit.value); }
            else missing.add(String.valueOf(id));
        }
        if (!missing.isEmpty()) {
            List<SysCategory> rows = sysCategoryMapper.selectSysCategoryListByIds(missing.toArray(new String[0]));
            long expiresAt = now + BY_ID_TTL_MS;
            if (rows != null) {
                for (SysCategory row : rows) {
                    if (row == null || row.getId() == null) continue;
                    SysCategory snapshot = copyOf(row);
                    byIdCache.put(row.getId(), new CachedCategory(snapshot, expiresAt));
                    found.put(row.getId(), snapshot);
                }
            }
            // 不存在的 id 也记一个 TTL(负缓存),免得引用了已删分类的主题每次都回源;新增分类会清空缓存。
            for (String raw : missing) {
                Long id = Long.valueOf(raw);
                if (!found.containsKey(id)) byIdCache.put(id, new CachedCategory(null, expiresAt));
            }
        }
        // 与 SQL 的 `order by sort_id, id` 同序(sort_id 空值在前,同 MySQL 升序);不存在的 id 照旧不出现。
        List<SysCategory> out = new java.util.ArrayList<>();
        for (Long id : ids) {
            SysCategory hit = found.get(id);
            if (hit != null) out.add(copyOf(hit));
        }
        out.sort(BY_SORT_THEN_ID);
        return out;
    }
}
