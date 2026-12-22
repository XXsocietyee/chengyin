package com.chengyinhub.business.domain.dto;

import java.util.List;

/**
 * P3 行为事件批量上报请求。
 */
public class AnalyticsBatchDTO {
    private List<AnalyticsEventDTO> events;

    /** r17-L04:客户端发送这一批时的本地时钟(毫秒);可选。服务端用它的差值校正时间窗,不再因手机时钟快而整条拒收。 */
    private Long clientNowAtSend;

    public Long getClientNowAtSend() {
        return clientNowAtSend;
    }

    public void setClientNowAtSend(Long clientNowAtSend) {
        this.clientNowAtSend = clientNowAtSend;
    }

    public List<AnalyticsEventDTO> getEvents() {
        return events;
    }

    public void setEvents(List<AnalyticsEventDTO> events) {
        this.events = events;
    }
}
