package com.chengyinhub.business.service.support;

import com.chengyinhub.business.domain.Club;
import com.chengyinhub.business.domain.ClubRoleAssignment;
import com.chengyinhub.business.domain.MerchantOperator;
import com.chengyinhub.business.mapper.AppMediaAssetMapper;
import com.chengyinhub.business.mapper.ClubMemberMapper;
import com.chengyinhub.business.mapper.ClubRoleAssignmentMapper;
import com.chengyinhub.business.mapper.MerchantOperatorMapper;
import com.chengyinhub.common.exception.ServiceException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

import java.io.IOException;
import java.util.ArrayList;
import java.util.Collection;
import java.util.Collections;
import java.util.HashSet;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.function.Supplier;

/**
 * Media ownership check for clubs, profiles and posts. Runs after {@link AppMediaReferenceGuard#requireAttachment}
 * (which it does not change) on the references that call returned: a registered app upload passes when the acting
 * member uploaded it, when it is already stored in the picture fields of the same row, or when one of the given
 * colleagues (owner, active managers or staff of the same club or shop) uploaded it. Anything else is refused with
 * the existing 403 text. Official, system and unregistered references are left as they are.
 */
@Component
public class AppMediaOwnerRule {
    public static final String FOREIGN_MEDIA = "媒体不属于当前账号，请重新上传";
    private static final String MEDIA_ASSET = "media-asset:[1-9][0-9]{0,18}";
    private static final String CLUB_SCOPE = "CLUB";

    @Autowired private AppMediaAssetMapper assets;
    @Autowired(required = false) private ClubMemberMapper clubMembers;
    @Autowired(required = false) private ClubRoleAssignmentMapper clubRoles;
    @Autowired(required = false) private MerchantOperatorMapper merchantOperators;
    private final ObjectMapper json = new ObjectMapper();

    /**
     * @param actor      the member saving the content
     * @param checked    the value {@link AppMediaReferenceGuard#requireAttachment(s)} returned (one reference, a ';' list or a JSON list)
     * @param colleagues members whose uploads are also accepted, loaded at most once and only when needed; null = none
     * @param stored     current values of the picture fields of the same row (never text fields)
     */
    public void require(Long actor, String checked, Supplier<? extends Collection<Long>> colleagues, String... stored) {
        if (actor == null || actor <= 0 || checked == null || checked.trim().isEmpty()) return;
        Set<Long> ids = new LinkedHashSet<>();
        for (String item : items(checked)) {
            String value = item.trim();
            if (value.matches(MEDIA_ASSET)) ids.add(Long.valueOf(value.substring("media-asset:".length())));
        }
        if (ids.isEmpty()) return;
        List<Map<String, Object>> rows = assets.selectOwnersByIds(ids);
        if (rows == null || rows.isEmpty()) return;
        Set<Long> storedIds = null;
        Set<String> storedKeys = null;
        Collection<Long> team = null;
        for (Map<String, Object> row : rows) {
            if (row == null || !"APP".equals(row.get("ownerType"))) continue;
            Object uploader = row.get("memberId");
            if (uploader instanceof Number number && number.longValue() == actor) continue;
            if (storedIds == null) {
                storedIds = new HashSet<>();
                storedKeys = new HashSet<>();
                if (stored != null) for (String field : stored) collectStored(field, storedIds, storedKeys);
            }
            Object id = row.get("id");
            if (id instanceof Number number && storedIds.contains(number.longValue())) continue;
            Object objectKey = row.get("objectKey");
            if (objectKey != null && storedKeys.contains(objectKey.toString())) continue;
            if (uploader instanceof Number number && colleagues != null) {
                if (team == null) {
                    Collection<Long> loaded = colleagues.get();
                    team = loaded == null ? Collections.emptySet() : loaded;
                }
                if (team.contains(number.longValue())) continue;
            }
            throw new ServiceException(FOREIGN_MEDIA, 403);
        }
    }

    /** Current owner, active managers (club_member role 1) and active club-scope role holders of the club. */
    public Supplier<Set<Long>> clubTeam(Club club) {
        return () -> {
            Set<Long> team = new HashSet<>();
            if (club == null || club.getId() == null) return team;
            if (club.getMemberId() != null) team.add(club.getMemberId());
            List<Long> admins = clubMembers == null ? null : clubMembers.selectActiveAdminIds(club.getId());
            if (admins != null) for (Long admin : admins) if (admin != null) team.add(admin);
            List<ClubRoleAssignment> roles = clubRoles == null ? null
                    : clubRoles.selectActiveByClubAndScope(club.getId(), null, new java.util.Date());
            if (roles != null) for (ClubRoleAssignment role : roles) {
                if (role != null && CLUB_SCOPE.equals(role.getScopeType()) && role.getTargetMemberId() != null)
                    team.add(role.getTargetMemberId());
            }
            return team;
        };
    }

    /** Current owner and active staff of the shop. */
    public Supplier<Set<Long>> shopTeam(Long merchantId, Long ownerMemberId) {
        return () -> {
            Set<Long> team = new HashSet<>();
            if (ownerMemberId != null) team.add(ownerMemberId);
            List<MerchantOperator> staff = merchantId == null || merchantOperators == null ? null
                    : merchantOperators.selectTeamByMerchantId(merchantId);
            if (staff != null) for (MerchantOperator operator : staff) {
                if (operator != null && MerchantOperator.STATUS_ACTIVE.equals(operator.getStatus())
                        && operator.getOperatorMemberId() != null) team.add(operator.getOperatorMemberId());
            }
            return team;
        };
    }

    /** A stored picture field compared by asset: 'media-asset:<id>' by id, an address by its storage key. */
    private void collectStored(String field, Set<Long> ids, Set<String> keys) {
        if (field == null || field.trim().isEmpty()) return;
        for (String item : items(field)) {
            String value = item.trim();
            if (value.isEmpty()) continue;
            if (value.matches(MEDIA_ASSET)) { ids.add(Long.valueOf(value.substring("media-asset:".length()))); continue; }
            String key = AppMediaReferenceGuard.storageKeyOf(value);
            if (key != null) keys.add(key);
        }
    }

    /** One reference, a ';' / ',' list, or a JSON list of strings, as requireAttachments reads it. */
    private List<String> items(String value) {
        List<String> items = new ArrayList<>();
        String text = value.trim();
        if (text.startsWith("[")) {
            try {
                for (JsonNode item : json.readTree(text)) if (item.isTextual()) items.add(item.textValue());
            } catch (IOException invalid) { /* not a list of pictures */ }
            return items;
        }
        Collections.addAll(items, text.split("[;,]"));
        return items;
    }
}
