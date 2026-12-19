package com.chengyinhub.business.service.monopoly;

import com.chengyinhub.business.domain.monopoly.MonopolyDistrict;
import com.chengyinhub.business.domain.monopoly.MonopolyShop;
import com.chengyinhub.business.mapper.monopoly.MonopolyShopMapper;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

@Service
public class MonopolyMaintenanceServiceImpl implements IMonopolyMaintenanceService
{
    @Autowired
    private MonopolyShopMapper shopMapper;

    @Autowired
    private MonopolyShopSupport shops;

    @Override
    public List<Long> tendedShopIdsAfter(Long afterId, int limit)
    {
        List<Long> ids = new ArrayList<>();
        for (MonopolyShop s : shopMapper.selectTendedShops(afterId == null ? 0L : afterId, limit)) ids.add(s.getId());
        return ids;
    }

    @Override
    @Transactional(rollbackFor = Exception.class)
    public boolean weatherShop(Long shopId)
    {
        MonopolyShop before = shopMapper.selectShopById(shopId);
        if (before == null) return false;
        MonopolyShop after = shops.lock(shopId);
        return !(String.valueOf(before.getState()) + before.getHolderMemberId())
                .equals(String.valueOf(after.getState()) + after.getHolderMemberId());
    }

    @Override
    public List<Long> openDistrictIds()
    {
        List<Long> ids = new ArrayList<>();
        for (MonopolyDistrict d : shopMapper.selectOpenDistricts()) ids.add(d.getId());
        return ids;
    }

    @Override
    @Transactional(rollbackFor = Exception.class)
    public int importDistrict(Long districtId)
    {
        MonopolyDistrict d = shopMapper.selectDistrictById(districtId);
        if (d == null || d.getStatus() == null || d.getStatus() != 1) return 0;
        int added = 0;
        for (Map<String, Object> row : shopMapper.selectMerchantSources(d)) {
            added += insert(d, "MERCHANT", row, null);
        }
        for (Map<String, Object> row : shopMapper.selectPoiSources(d)) {
            Object type = row.get("poiType");
            added += insert(d, "POI", row, type == null ? null : ((Number) type).intValue());
        }
        return added;
    }

    private int insert(MonopolyDistrict d, String sourceType, Map<String, Object> row, Integer poiType)
    {
        String name = String.valueOf(row.get("name"));
        String category = MonopolyShopClassifier.classify(name, (String) row.get("tags"), poiType);
        MonopolyShop s = new MonopolyShop();
        s.setSourceType(sourceType);
        s.setSourceId(((Number) row.get("sourceId")).longValue());
        s.setDistrictId(d.getId());
        s.setName(name.length() > 120 ? name.substring(0, 120) : name);
        s.setCategory(category);
        s.setTier(MonopolyRules.tierOf(category));
        s.setLat(new BigDecimal(row.get("lat").toString()));
        s.setLng(new BigDecimal(row.get("lng").toString()));
        Object cover = row.get("coverUrl");
        s.setCoverUrl(cover == null || cover.toString().length() > 500 ? null : cover.toString());
        return shopMapper.insertShopIgnore(s);
    }
}
