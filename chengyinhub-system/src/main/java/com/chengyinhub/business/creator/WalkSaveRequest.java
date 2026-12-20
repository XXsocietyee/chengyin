package com.chengyinhub.business.creator;

import java.io.Serializable;
import java.util.List;

/** 以走代编保存请求(docs/api/mini-template.md §2.3)。points 只在本次请求内存在,不落库原样。 */
public class WalkSaveRequest implements Serializable {
    private static final long serialVersionUID = 1L;

    private String requestId;
    private String name;
    /** WGS84 / GCJ02 / BD09;缺省 WGS84 */
    private String coordSystem;
    private Integer durationS;
    /** [[lng,lat],…] */
    private List<List<Double>> points;
    private List<WalkStop> stops;

    public static class WalkStop implements Serializable {
        private static final long serialVersionUID = 1L;
        private Double lng;
        private Double lat;
        private String name;
        private String note;

        public Double getLng() { return lng; }
        public void setLng(Double lng) { this.lng = lng; }
        public Double getLat() { return lat; }
        public void setLat(Double lat) { this.lat = lat; }
        public String getName() { return name; }
        public void setName(String name) { this.name = name; }
        public String getNote() { return note; }
        public void setNote(String note) { this.note = note; }
    }

    public String getRequestId() { return requestId; }
    public void setRequestId(String requestId) { this.requestId = requestId; }
    public String getName() { return name; }
    public void setName(String name) { this.name = name; }
    public String getCoordSystem() { return coordSystem; }
    public void setCoordSystem(String coordSystem) { this.coordSystem = coordSystem; }
    public Integer getDurationS() { return durationS; }
    public void setDurationS(Integer durationS) { this.durationS = durationS; }
    public List<List<Double>> getPoints() { return points; }
    public void setPoints(List<List<Double>> points) { this.points = points; }
    public List<WalkStop> getStops() { return stops; }
    public void setStops(List<WalkStop> stops) { this.stops = stops; }
}
