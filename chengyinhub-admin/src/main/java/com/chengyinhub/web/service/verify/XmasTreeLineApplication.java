package com.chengyinhub.web.service.verify;

import com.chengyinhub.business.domain.CmsTopic;
import com.chengyinhub.business.domain.CmsTopicNode;
import com.chengyinhub.business.domain.TopicRouteSession;
import com.chengyinhub.business.domain.UmsMember;
import com.chengyinhub.business.domain.XmasTreeLine;
import com.chengyinhub.business.mapper.CmsTopicMapper;
import com.chengyinhub.business.mapper.CmsTopicNodeMapper;
import com.chengyinhub.business.mapper.TopicRouteSessionMapper;
import com.chengyinhub.business.mapper.XmasTreeLineMapper;
import com.chengyinhub.business.service.IUmsMemberService;
import com.chengyinhub.business.service.IWxContentSecurityService;
import com.chengyinhub.common.core.domain.AjaxResult;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.stereotype.Service;

import java.security.SecureRandom;
import java.util.Date;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Random;

/**
 * 圣诞颂歌 · 每棵树下留一句给下一个陌生人(2026-12-14,现在之灵的「善意」落到每一座城)。
 *
 * <ul>
 *   <li>读:本人的这一局、这棵树在这条路线上 → 别人留在「第 N 棵树」下的一句(同城优先,没有就全国),排除自己;
 *       只读 status=1(过了微信 msgSecCheck 或人工放行)。同时回这一局在这棵树下自己留过的那句。</li>
 *   <li>留:一局一棵树一句(唯一键兜重复),最多 40 字,同步过微信内容安全:放行 → 可展示;
 *       微信建议人工复核或内容安全服务不在 → 先扣住(status=0,不展示);违规 / 审不了 → 如实报错,不落库。</li>
 * </ul>
 * 只回文字与城市码,不回任何玩家身份。
 */
@Service
public class XmasTreeLineApplication {
    static final int MAX = 40;

    private final TopicRouteSessionMapper routeMapper;
    private final CmsTopicMapper topicMapper;
    private final CmsTopicNodeMapper nodeMapper;
    private final XmasTreeLineMapper lineMapper;
    @Autowired(required = false)
    private IWxContentSecurityService contentSecurity;
    @Autowired(required = false)
    private IUmsMemberService memberService;
    private final Random random = new SecureRandom();

    public XmasTreeLineApplication(TopicRouteSessionMapper routeMapper, CmsTopicMapper topicMapper,
            CmsTopicNodeMapper nodeMapper, XmasTreeLineMapper lineMapper) {
        this.routeMapper = routeMapper;
        this.topicMapper = topicMapper;
        this.nodeMapper = nodeMapper;
        this.lineMapper = lineMapper;
    }

    /** 读一句别人留在这一棵(第 N 棵)树下的话 + 自己这一局在这里留过的。 */
    public AjaxResult read(long memberId, Long routeSessionId, Long nodeId) {
        Stop stop = stop(memberId, routeSessionId, nodeId);
        if (stop.error != null) return stop.error;
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("line", pick(memberId, stop));
        XmasTreeLine mine = lineMapper.selectByRunAndNode(stop.run.getId(), nodeId);
        data.put("mine", mine == null || Integer.valueOf(XmasTreeLine.HIDDEN).equals(mine.getStatus()) ? null : mine.getText());
        return AjaxResult.success(data);
    }

    /** 留一句给下一个走到第 N 棵树的人。 */
    public AjaxResult leave(long memberId, Long routeSessionId, Long nodeId, String text) {
        Stop stop = stop(memberId, routeSessionId, nodeId);
        if (stop.error != null) return stop.error;
        String clean = text == null ? "" : text.replaceAll("\\s+", " ").trim();
        if (clean.isEmpty()) return AjaxResult.error("写一句再留下吧");
        if (clean.codePointCount(0, clean.length()) > MAX) return AjaxResult.error("最多 " + MAX + " 个字");
        XmasTreeLine prior = lineMapper.selectByRunAndNode(stop.run.getId(), nodeId);
        if (prior != null) return left(prior);

        int status = XmasTreeLine.HELD;   // 没有内容安全服务:先扣住,绝不直接公开
        if (contentSecurity != null) {
            UmsMember member = memberService == null ? null : memberService.selectUmsMemberById(memberId);
            String verdict = contentSecurity.checkText(clean, member == null ? null : member.getWxOpenId());
            if (verdict == null) status = XmasTreeLine.SHOWN;
            else if (!IWxContentSecurityService.REVIEW_REQUIRED.equals(verdict)) return AjaxResult.error(verdict);
        }
        XmasTreeLine line = new XmasTreeLine();
        line.setMemberId(memberId);
        line.setRouteSessionId(stop.run.getId());
        line.setTopicId(stop.run.getTopicId());
        line.setNodeId(nodeId);
        line.setStopNo(stop.no);
        line.setCityCode(stop.city);
        line.setText(clean);
        line.setStatus(status);
        line.setCreateTime(new Date());
        try {
            lineMapper.insertXmasTreeLine(line);
        } catch (DuplicateKeyException concurrent) {
            XmasTreeLine winner = lineMapper.selectByRunAndNode(stop.run.getId(), nodeId);
            if (winner != null) return left(winner);
            throw concurrent;
        }
        return left(line);
    }

    private static AjaxResult left(XmasTreeLine line) {
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("mine", line.getText());
        data.put("held", Integer.valueOf(XmasTreeLine.HELD).equals(line.getStatus()));
        return AjaxResult.success(data);
    }

    private Map<String, Object> pick(long memberId, Stop stop) {
        List<XmasTreeLine> pool = stop.city == null ? null : lineMapper.selectShownForStop(stop.no, stop.city, memberId);
        if (pool == null || pool.isEmpty()) pool = lineMapper.selectShownForStop(stop.no, null, memberId);
        if (pool == null || pool.isEmpty()) return null;
        XmasTreeLine got = pool.get(random.nextInt(pool.size()));
        Map<String, Object> w = new LinkedHashMap<>();
        w.put("text", got.getText());
        w.put("cityCode", got.getCityCode() == null ? "" : got.getCityCode());
        return w;
    }

    /** 本人的这一局 + 圣诞主题 + 这棵树在这条路线上 → 第几棵、哪座城。 */
    private Stop stop(long memberId, Long routeSessionId, Long nodeId) {
        if (memberId <= 0) return new Stop(AjaxResult.error("请先登录"));
        if (routeSessionId == null || routeSessionId <= 0 || nodeId == null || nodeId <= 0) return new Stop(AjaxResult.error("参数缺失"));
        TopicRouteSession run = routeMapper.selectAccessibleById(routeSessionId, memberId);
        if (run == null || !Long.valueOf(memberId).equals(run.getMemberId()) || run.getTopicId() == null) return new Stop(AjaxResult.error("没有找到这一局"));
        CmsTopic topic = topicMapper.selectCmsTopicById(run.getTopicId());
        if (!XmasCardClaimApplication.isXmasTopic(topic)) return new Stop(AjaxResult.error("这一局不是圣诞颂歌"));
        CmsTopicNode node = nodeMapper.selectCmsTopicNodeById(nodeId);
        if (node == null || !run.getTopicId().equals(node.getTopicId())) return new Stop(AjaxResult.error("这棵树不在这条路线上"));
        String code = topic.getCityCode();
        return new Stop(run, lineMapper.selectStopNo(run.getTopicId(), nodeId), code != null && code.matches("[1-9][0-9]{0,8}") ? code : null);
    }

    private static final class Stop {
        final TopicRouteSession run;
        final int no;
        final String city;
        final AjaxResult error;
        Stop(AjaxResult error) { this.run = null; this.no = 0; this.city = null; this.error = error; }
        Stop(TopicRouteSession run, int no, String city) { this.run = run; this.no = no; this.city = city; this.error = null; }
    }
}
