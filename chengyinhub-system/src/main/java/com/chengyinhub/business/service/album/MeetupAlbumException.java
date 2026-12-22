package com.chengyinhub.business.service.album;

/** 相册业务失败:code 是 AjaxResult 的 code,err 是给 App 的稳定机器码(见 docs/api/meetup-album.md)。 */
public class MeetupAlbumException extends RuntimeException {
    private final int code;
    private final String err;

    public MeetupAlbumException(int code, String err, String message) {
        super(message);
        this.code = code;
        this.err = err;
    }

    public int getCode() { return code; }
    public String getErr() { return err; }

    static MeetupAlbumException notAllowed() { return new MeetupAlbumException(403, "ALBUM_NOT_ALLOWED", "只有参加过本场的人可以查看相册"); }
    static MeetupAlbumException photoNotFound() { return new MeetupAlbumException(404, "PHOTO_NOT_FOUND", "照片不存在"); }
    static MeetupAlbumException param(String message) { return new MeetupAlbumException(400, "PARAM_INVALID", message); }
}
