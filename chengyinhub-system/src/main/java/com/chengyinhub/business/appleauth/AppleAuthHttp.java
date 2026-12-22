package com.chengyinhub.business.appleauth;

import java.util.Map;

/** Apple REST 调用的最小 HTTP 端口（form POST），便于单测替换为假 Apple。 */
public interface AppleAuthHttp {

    Response postForm(String url, Map<String, String> form);

    final class Response {
        private final int status;
        private final String body;

        public Response(int status, String body) {
            this.status = status;
            this.body = body == null ? "" : body;
        }

        public int status() { return status; }
        public String body() { return body; }
    }
}
