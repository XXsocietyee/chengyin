package com.chengyinhub.business.domain.vo;

/** 自动开售提审结果；缺少正常前提时保留当前生命周期并说明下一步。 */
public class TopicSaleReviewProgress {
    /** 开售审核单已提交、还没审完时给作者的下一步(发布状态投影 sale.nextStep 用同一句)。 */
    public static final String NEXT_STEP_SALE_REVIEW_SUBMITTED = "已提交开售审核，审核通过前尚未开售";

    private final Long taskId;
    private final String nextStep;

    public TopicSaleReviewProgress(Long taskId, String nextStep) {
        this.taskId = taskId;
        this.nextStep = nextStep;
    }
    public Long getTaskId() { return taskId; }
    public String getNextStep() { return nextStep; }
}
