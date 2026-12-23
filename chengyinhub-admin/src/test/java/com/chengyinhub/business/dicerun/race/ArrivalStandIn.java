package com.chengyinhub.business.dicerun.race;

import com.chengyinhub.business.domain.TopicRouteAction;
import com.chengyinhub.business.domain.TopicRouteSession;
import com.chengyinhub.business.domain.route.NodeOutcome;
import com.chengyinhub.business.mapper.TopicRouteSessionMapper;
import com.chengyinhub.business.service.support.DiceRunEngine;
import com.chengyinhub.business.service.support.DiceRunExtras;
import com.chengyinhub.business.service.support.DiceRunRules;
import com.chengyinhub.business.service.support.TopicRouteEngine;
import com.chengyinhub.common.exception.ServiceException;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.Date;

/**
 * 替身:答题、到站接掷骰的那两段归 M2-d,还没合进 M2-b。先后次序照 M2-d 的 diceAnswer / advanceOriginal:
 * 认重放 → 比版本号 → 登记动作 → 改状态 → updateStateCas,一笔事务。
 * 合进来以后 {@link RaceWorld#DICE_ANSWER} 不是空的,这个类就不再用到,可以删。
 */
final class ArrivalStandIn {
    private ArrivalStandIn() { }

    static void wrong(RaceWorld world, long member, RaceTheme theme, int stop, String actionId) {
        TopicRouteSessionMapper routes = routes(world);
        world.tx.executeWithoutResult(open -> {
            TopicRouteSession session = routes.selectCurrentByOwner(0L, theme.id, member);
            TopicRouteEngine.State state = state(session);
            ObjectNode run = DiceRunEngine.state(state.getDiceRun());
            if (session.getStatus() != TopicRouteSession.STATUS_RUNNING || !run.hasNonNull("points")
                    || state.getCompletedNodeIds().contains(RaceTheme.node(stop))) return;
            if ("solved".equals(run.path("judges").path(String.valueOf(stop)).path("result").asText())) return;
            String event = "dr:answer:" + actionId;
            if (routes.selectActionByAction(session.getId(), member, event) != null) return;
            DiceRunRules rules = DiceRunRules.frozen(session.getConfigSnapshotJson());
            ObjectNode before = run.deepCopy();
            DiceRunEngine.wrong(rules, run, stop, RaceTheme.KIND[stop]);
            DiceRunExtras.after(rules, run, before, "wrong", stop, RaceTheme.KIND[stop], false, false);
            commit(routes, session, state, run, stop, event, event, "CHECK_DICE_RUN");
        });
    }

    static void arrive(RaceWorld world, long member, RaceTheme theme, int stop, String outcome, boolean skip, String actionId, int version) {
        TopicRouteSessionMapper routes = routes(world);
        world.tx.executeWithoutResult(open -> {
            TopicRouteSession session = routes.selectCurrentByOwner(0L, theme.id, member);
            if (routes.selectActionByAction(session.getId(), member, actionId) != null) return;
            String receipt = "v" + version + ":" + stop;
            if (routes.selectActionByReceipt(session.getId(), receipt) != null) return;
            if (version != session.getVersion()) throw conflict();
            TopicRouteEngine.State now = state(session);
            if (!DiceRunEngine.state(now.getDiceRun()).hasNonNull("points")) {
                throw new ServiceException("先掷骰子", 409).setDetailMessage("DR_NEED_UPDATE");
            }
            TopicRouteEngine.State next = new TopicRouteEngine().advance(session.getConfigSnapshotJson(), now,
                    new NodeOutcome(RaceTheme.node(stop), outcome, receipt), 1L).getState();
            ObjectNode run = DiceRunEngine.state(next.getDiceRun()), before = run.deepCopy();
            DiceRunRules rules = DiceRunRules.frozen(session.getConfigSnapshotJson());
            boolean clean = DiceRunExtras.clean(run, stop, !skip);
            DiceRunEngine.Road road = ReflectionTestUtils.invokeMethod(world.target, "diceRoad", session, next, run);
            DiceRunEngine.stop(rules, run, road, stop, RaceTheme.KIND[stop], clean, skip);
            DiceRunExtras.after(rules, run, before, "stop", stop, RaceTheme.KIND[stop], clean, skip);
            session.setCurrentNodeId(next.getCurrentNodeId());
            if ("COMPLETED".equals(next.getStatus())) {
                session.setStatus(TopicRouteSession.STATUS_COMPLETED);
                session.setCompletedAt(new Date());
            }
            commit(routes, session, next, run, stop, actionId, receipt, outcome);
        });
    }

    private static void commit(TopicRouteSessionMapper routes, TopicRouteSession session, TopicRouteEngine.State state, ObjectNode run,
                               int stop, String actionId, String receipt, String outcome) {
        TopicRouteAction action = new TopicRouteAction();
        action.setSessionId(session.getId()); action.setMemberId(session.getMemberId()); action.setNodeId(RaceTheme.node(stop));
        action.setActionId(actionId); action.setReceiptId(receipt); action.setOutcomeCode(outcome);
        action.setResponseJson("{}"); action.setCreateTime(new Date());
        try {
            routes.insertAction(action);
        } catch (DuplicateKeyException first) {
            return;
        }
        state.setDiceRun(run);
        session.setStateJson(RaceWorld.JSON.valueToTree(state).toString());
        session.setUpdateTime(new Date());
        if (routes.updateStateCas(session) != 1) throw conflict();
    }

    private static ServiceException conflict() { return new ServiceException("路线状态已更新，请刷新后重试", 409); }

    /** 服务手里那个包过一层的 mapper:停住、断电、写坏对替身一样管用。 */
    private static TopicRouteSessionMapper routes(RaceWorld world) {
        return (TopicRouteSessionMapper) ReflectionTestUtils.getField(world.target, "routeMapper");
    }

    private static TopicRouteEngine.State state(TopicRouteSession session) {
        try {
            return RaceWorld.JSON.readValue(session.getStateJson(), TopicRouteEngine.State.class);
        } catch (java.io.IOException broken) {
            throw new IllegalStateException(broken);
        }
    }
}
