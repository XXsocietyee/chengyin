package com.chengyinhub.business.mapper;

import java.time.LocalDateTime;
import java.util.List;
import org.apache.ibatis.annotations.Param;

public interface StudioSignalReportMapper {
    record Receipt(String reportId, String roomId, String signalId, String reason, String status) {}
    record Ticket(long id, String reportId, String reason, String kind, int scene,
                  long sentAt, LocalDateTime reportedAt, String status) {}

    Receipt receipt(@Param("member") long member, @Param("team") long team,
                    @Param("room") String room, @Param("signal") String signal);
    String submitted(@Param("member") long member, @Param("request") String request);
    int insert(@Param("receipt") Receipt receipt, @Param("member") long member,
               @Param("team") long team, @Param("request") String request,
               @Param("sender") long sender, @Param("kind") String kind,
               @Param("scene") int scene, @Param("sent") long sent);
    List<Ticket> queue(@Param("before") Long before);
    Ticket decided(@Param("reviewer") long reviewer, @Param("request") String request);
    int decide(@Param("reviewer") long reviewer, @Param("request") String request,
               @Param("report") String report, @Param("status") String status);
}
