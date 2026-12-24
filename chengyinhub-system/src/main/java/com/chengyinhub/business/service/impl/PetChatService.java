package com.chengyinhub.business.service.impl;

import java.util.concurrent.RejectedExecutionException;
import java.util.concurrent.SynchronousQueue;
import java.util.concurrent.ThreadPoolExecutor;
import java.util.concurrent.TimeUnit;

import jakarta.annotation.PreDestroy;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

import com.chengyinhub.business.service.ITopicRouteRuntimeService;
import com.chengyinhub.business.service.ai.AiGatewayService;
import com.chengyinhub.business.service.ai.PetReply;
import com.chengyinhub.business.service.ai.PetTopics;
import com.chengyinhub.business.service.ai.PetTurn;
import com.chengyinhub.business.service.ai.PetVoices;

/** 宠物聊天:字数 → 是不是他正在玩的那一局 → 话题,过了再交给网关去说。整个三秒,到点就回,不等。 */
@Service
public class PetChatService
{
    private static final Logger log = LoggerFactory.getLogger(PetChatService.class);
    private static final int TEXT_MAX = 60;

    @Autowired
    private ITopicRouteRuntimeService topicRouteRuntimeService;

    @Autowired
    private AiGatewayService aiGatewayService;

    private long budgetMs = 3000L;

    /** 不排队:满了就当没赶上。微信检查的连接打断不了,最多占到它自己的超时,所以线程数封顶。 */
    private final ThreadPoolExecutor pool = new ThreadPoolExecutor(0, 32, 30L, TimeUnit.SECONDS, new SynchronousQueue<>(), work -> {
        Thread thread = new Thread(work, "pet-chat");
        thread.setDaemon(true);
        return thread;
    });

    @PreDestroy
    void close() { pool.shutdown(); }

    /** @param startedNanos 进接口的时刻(System.nanoTime),三秒从这里算 */
    public PetReply say(Long memberId, String topicId, String text, String stop, long startedNanos)
    {
        String said = text == null ? "" : text.replaceAll("\\p{Cntrl}+", " ").strip();
        long topic = number(topicId);
        if (memberId == null || memberId <= 0 || topic <= 0 || said.isEmpty()
                || said.codePointCount(0, said.length()) > TEXT_MAX) return PetReply.no("error");
        PetTurn turn = new PetTurn(startedNanos + TimeUnit.MILLISECONDS.toNanos(budgetMs));
        try
        {
            pool.execute(() -> talk(memberId, topic, said, (int) Math.min(number(stop), 99L), turn));
        }
        catch (RejectedExecutionException full)
        {
            return PetReply.no("slow");
        }
        return turn.await();
    }

    private void talk(Long memberId, long topicId, String said, int stop, PetTurn turn)
    {
        try
        {
            String pet = topicRouteRuntimeService.diceRunPet(memberId, topicId);
            if (pet == null) turn.settle(PetReply.no("error"));
            else if (PetTopics.of(said) != null) turn.settle(PetReply.no("topic"));
            else aiGatewayService.petLine(memberId, PetVoices.of(pet, stop), said, turn);
        }
        catch (RuntimeException failure)
        {
            log.warn("[pet-chat] failed type={}", failure.getClass().getSimpleName());
            turn.settle(PetReply.no("error"));
        }
    }

    /** 不是正整数都当 0。 */
    private static long number(String raw)
    {
        return raw != null && raw.matches("[0-9]{1,18}") ? Long.parseLong(raw) : 0L;
    }
}
