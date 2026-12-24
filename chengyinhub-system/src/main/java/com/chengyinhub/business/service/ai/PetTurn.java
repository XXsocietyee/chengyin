package com.chengyinhub.business.service.ai;

import java.util.concurrent.CompletableFuture;
import java.util.concurrent.TimeUnit;
import java.util.function.Supplier;

/**
 * 宠物聊天的一次来回:只有一个结果,先定下的算数。
 *
 * <p>到点时等的人先定成 slow,干活的线程后来拿到的话就定不下来,只能退次数。
 * 只在对外的两件事(内容检查、模型)里打断线程;查库、记次数的时候不打断,免得退次数退到一半。
 */
public final class PetTurn
{
    /** 到点了,后面的事都不做。 */
    public static final class Late extends RuntimeException
    {
        Late() { super("late", null, false, false); }
    }

    private final long deadlineNanos;
    private final CompletableFuture<PetReply> result = new CompletableFuture<>();
    private Thread outside;

    /** @param deadlineNanos 到点的时刻,System.nanoTime 那个钟 */
    public PetTurn(long deadlineNanos) { this.deadlineNanos = deadlineNanos; }

    /** 定下结果。已经定过(多半是到点了)回 false。 */
    public boolean settle(PetReply reply) { return result.complete(reply); }

    /** 还来得及才往下走。 */
    public void requireTime()
    {
        if (result.isDone() || deadlineNanos - System.nanoTime() <= 0) throw new Late();
    }

    /** 对外的一件事。到点会被打断;做完发现已经到点,结果也不要。 */
    public <T> T outside(Supplier<T> call)
    {
        synchronized (this)
        {
            requireTime();
            outside = Thread.currentThread();
        }
        T answer;
        try
        {
            answer = call.get();
        }
        catch (RuntimeException failure)
        {
            if (result.isDone()) throw new Late();
            throw failure;
        }
        finally
        {
            synchronized (this)
            {
                outside = null;
                Thread.interrupted();
            }
        }
        requireTime();
        return answer;
    }

    /** 等到有结果,最多等到点;到点就定成 slow,并把还在外面等的那件事打断。 */
    public PetReply await()
    {
        try
        {
            return result.get(Math.max(0L, deadlineNanos - System.nanoTime()), TimeUnit.NANOSECONDS);
        }
        catch (InterruptedException stopped)
        {
            Thread.currentThread().interrupt();
        }
        catch (java.util.concurrent.TimeoutException | java.util.concurrent.ExecutionException slow)
        {
            // 下面统一定成 slow
        }
        if (settle(PetReply.no("slow")))
        {
            synchronized (this)
            {
                if (outside != null) outside.interrupt();
            }
        }
        return result.join();
    }
}
