package com.chengyinhub.business.domain;

/** play_crew_open 的一行,外加列表查询带出的人数。只在服务端用,不出接口(接口里没有队伍 id)。 */
public class PlayCrewOpen
{
    private Long teamId;
    private String scopeKind;
    private String scopeId;
    private String scopeCity;
    private Integer isOpen;
    private Integer joinedCount;

    public Long getTeamId() { return teamId; }
    public void setTeamId(Long teamId) { this.teamId = teamId; }
    public String getScopeKind() { return scopeKind; }
    public void setScopeKind(String scopeKind) { this.scopeKind = scopeKind; }
    public String getScopeId() { return scopeId; }
    public void setScopeId(String scopeId) { this.scopeId = scopeId; }
    public String getScopeCity() { return scopeCity; }
    public void setScopeCity(String scopeCity) { this.scopeCity = scopeCity; }
    public Integer getIsOpen() { return isOpen; }
    public void setIsOpen(Integer isOpen) { this.isOpen = isOpen; }
    public Integer getJoinedCount() { return joinedCount; }
    public void setJoinedCount(Integer joinedCount) { this.joinedCount = joinedCount; }

    public boolean open() { return Integer.valueOf(1).equals(isOpen); }

    /** 与 PlayPresenceScope.listKey() 同一写法:KIND:id[:city]。 */
    public String listKey()
    {
        String game = scopeKind + ":" + scopeId;
        return scopeCity == null || scopeCity.isEmpty() ? game : game + ":" + scopeCity;
    }
}
