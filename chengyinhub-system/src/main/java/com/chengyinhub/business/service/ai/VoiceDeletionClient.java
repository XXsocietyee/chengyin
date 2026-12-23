package com.chengyinhub.business.service.ai;

/**
 * Deletes a cloned voice at the provider. Only the deletion job calls it, and only while
 * {@code ai.voice.provider-delete.enabled} is true; tests use a stand-in, never the provider.
 */
public interface VoiceDeletionClient
{
    enum Result
    {
        /** The provider confirmed the deletion. */
        DELETED,
        /** The provider does not know the voice: counts as deleted. */
        NOT_FOUND,
        /** The provider answered with an error code: stays on the list. */
        REFUSED,
        /** No usable answer (timeout, transport, unreadable reply): stays on the list. */
        UNKNOWN
    }

    Result deleteVoice(String voiceId);
}
