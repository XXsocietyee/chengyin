package com.chengyinhub.business.domain.vo;

import java.util.Collections;
import java.util.List;

/**
 * POST /api/play/presence 的 data。字段名与形状是 App 端合同,别改名。
 * invites = 我收到的、还开着的邀请(最多 10 条,形状见 docs/api/play-invites.md);
 * people[].invite = CAN_INVITE / SENT / IN_YOUR_TEAM / UNAVAILABLE,由 IPlayInviteService.decorate 填,填不了时保持 UNAVAILABLE。
 */
public class PlayPresenceView
{
    private boolean asked;
    private boolean visible;
    private int nextInSeconds;
    private int count;
    private List<Person> people = Collections.emptyList();
    private List<Object> invites = Collections.emptyList();

    public static PlayPresenceView empty(boolean asked, boolean visible, int nextInSeconds)
    {
        PlayPresenceView view = new PlayPresenceView();
        view.asked = asked;
        view.visible = visible;
        view.nextInSeconds = nextInSeconds;
        return view;
    }

    public boolean isAsked() { return asked; }
    public void setAsked(boolean asked) { this.asked = asked; }
    public boolean isVisible() { return visible; }
    public void setVisible(boolean visible) { this.visible = visible; }
    public int getNextInSeconds() { return nextInSeconds; }
    public void setNextInSeconds(int nextInSeconds) { this.nextInSeconds = nextInSeconds; }
    public int getCount() { return count; }
    public void setCount(int count) { this.count = count; }
    public List<Person> getPeople() { return people; }
    public void setPeople(List<Person> people) { this.people = people; }
    public List<Object> getInvites() { return invites; }
    public void setInvites(List<Object> invites) { this.invites = invites; }

    /** 名单里的一个人。没有 member id、位置、距离、进度、最后在线时间。 */
    public static class Person
    {
        public static final String INVITE_UNAVAILABLE = "UNAVAILABLE";

        private String personRef;
        private String nickname;
        private String avatar;
        private String relation;
        private String invite = INVITE_UNAVAILABLE;

        public Person() { }

        public Person(String personRef, String nickname, String avatar, String relation)
        {
            this.personRef = personRef;
            this.nickname = nickname;
            this.avatar = avatar;
            this.relation = relation;
        }

        public String getPersonRef() { return personRef; }
        public void setPersonRef(String personRef) { this.personRef = personRef; }
        public String getNickname() { return nickname; }
        public void setNickname(String nickname) { this.nickname = nickname; }
        public String getAvatar() { return avatar; }
        public void setAvatar(String avatar) { this.avatar = avatar; }
        public String getRelation() { return relation; }
        public void setRelation(String relation) { this.relation = relation; }
        public String getInvite() { return invite; }
        public void setInvite(String invite) { this.invite = invite; }
    }
}
