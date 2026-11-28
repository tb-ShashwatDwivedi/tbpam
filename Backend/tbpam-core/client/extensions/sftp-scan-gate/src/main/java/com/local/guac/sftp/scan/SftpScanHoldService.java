package com.local.guac.sftp.scan;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import java.io.IOException;
import java.util.List;

public final class SftpScanHoldService {

    private static final Logger logger = LoggerFactory.getLogger(SftpScanHoldService.class);
    private static final SftpScanHoldStore STORE = new SftpScanHoldStore();
    private static final SftpScanClient CLIENT = new SftpScanClient();

    static {
        SftpScanLifecycle.ensureStarted();
    }

    private SftpScanHoldService() {
    }

    public static SftpScanHoldEntry createHold(SftpScanRequest request, int streamIndex,
            String tunnelUuid, SftpScanResult scanResult, byte[] fileBytes) throws IOException {

        String eventId = scanResult.getEventId();
        if (eventId == null || eventId.isBlank()) {
            throw new IOException("Scan hold requires eventId");
        }

        SftpScanHoldMetadata metadata = SftpScanHoldMetadata.fromRequest(request, streamIndex,
                tunnelUuid);
        metadata.setEventId(eventId);

        STORE.writeHold(request.getSessionId(), eventId, fileBytes, metadata);

        SftpScanHoldEntry entry = new SftpScanHoldEntry(request.getSessionId(), eventId,
                metadata, scanResult);
        SftpScanHoldRegistry.register(entry);
        SftpScanPoller.schedulePoll(eventId);
        logger.info("Scan hold created: session={}, eventId={}, status={}, bytes={}",
                request.getSessionId(), eventId, scanResult.getScanStatus(), fileBytes.length);
        return entry;
    }

    public static SftpScanHoldEntry getEntry(String eventId) {
        return SftpScanHoldRegistry.get(eventId);
    }

    public static boolean holdFileExists(String sessionId, String eventId) {
        return STORE.holdExists(sessionId, eventId);
    }

    public static byte[] readHeldBytes(String sessionId, String eventId) throws IOException {
        return STORE.readHoldBytes(sessionId, eventId);
    }

    public static java.nio.file.Path heldFilePath(String sessionId, String eventId) {
        return STORE.holdFilePath(sessionId, eventId);
    }

    public static SftpScanHoldMetadata readMetadata(String sessionId, String eventId)
            throws IOException {
        return STORE.readMetadata(sessionId, eventId);
    }

    public static void deleteHeldBytes(String sessionId, String eventId) {
        STORE.deleteHold(sessionId, eventId);
        logger.info("Scan hold bytes deleted: session={}, eventId={}", sessionId, eventId);
    }

    public static void discardHold(String sessionId, String eventId, String outcomeStatus) {
        discardHold(sessionId, eventId, outcomeStatus, null);
    }

    public static void discardHold(String sessionId, String eventId,
            String outcomeStatus, String errorMessage) {
        deleteHeldBytes(sessionId, eventId);
        SftpScanHoldRegistry.remove(sessionId, eventId);
        SftpScanPoller.cancelPoll(eventId);
        if (eventId != null && outcomeStatus != null) {
            boolean patched = CLIENT.reportOutcome(eventId, outcomeStatus, errorMessage,
                    SftpScanConfig.OUTCOME_PATCH_MAX_ATTEMPTS);
            if (!patched) {
                logger.error("Scan hold outcome PATCH failed after retries: session={}, "
                        + "eventId={}, outcome={}", sessionId, eventId, outcomeStatus);
            }
        }
        logger.info("Scan hold discarded: session={}, eventId={}, outcome={}",
                sessionId, eventId, outcomeStatus);
    }

    /**
     * User cancelled from Guacamole. Local hold cleanup is best-effort; PAM outcome PATCH is mandatory.
     */
    public static void cancelHoldByUser(String sessionId, String eventId) {
        SftpScanPoller.cancelPoll(eventId);
        if (STORE.holdExists(sessionId, eventId)) {
            deleteHeldBytes(sessionId, eventId);
        }
        SftpScanHoldRegistry.remove(sessionId, eventId);
        boolean patched = CLIENT.reportOutcome(eventId, "failed",
                SftpScanConfig.CANCELLED_BY_USER_MESSAGE,
                SftpScanConfig.OUTCOME_PATCH_MAX_ATTEMPTS);
        if (!patched) {
            logger.error(
                    "Cancel transfer: PAM outcome PATCH failed after retries: session={}, eventId={}",
                    sessionId, eventId);
        }
        logger.info("Scan hold cancelled by user: session={}, eventId={}, pamPatched={}",
                sessionId, eventId, patched);
    }

    /**
     * Logout / disconnect / tunnel end: expire every non-completed hold in PAM (not user cancel).
     */
    public static void closeSessionHolds(String sessionId) {
        java.util.LinkedHashSet<String> eventIds = collectOpenHoldEventIds(sessionId);
        for (String eventId : eventIds) {
            discardHold(sessionId, eventId, "expired", SftpScanConfig.SESSION_CLOSED_MESSAGE);
        }
        STORE.deleteSession(sessionId);
        SftpScanHoldRegistry.removeSession(sessionId);
        logger.info("Scan hold session closed: session={}, holdsExpired={}",
                sessionId, eventIds.size());
    }

    public static void detachSession(String sessionId) {
        closeSessionHolds(sessionId);
    }

    public static void cleanupSession(String sessionId) {
        closeSessionHolds(sessionId);
    }

    private static java.util.LinkedHashSet<String> collectOpenHoldEventIds(String sessionId) {
        java.util.LinkedHashSet<String> eventIds = new java.util.LinkedHashSet<>();
        for (SftpScanHoldEntry entry : SftpScanHoldRegistry.listSession(sessionId)) {
            if (entry.getPhase() != SftpScanHoldEntry.Phase.COMPLETED) {
                eventIds.add(entry.getEventId());
            }
        }
        try {
            eventIds.addAll(STORE.listEventIds(sessionId));
        }
        catch (IOException e) {
            logger.warn("Unable to list hold files for session {}: {}", sessionId, e.getMessage());
        }
        return eventIds;
    }

    public static void markCompleted(String sessionId, String eventId) {
        SftpScanHoldEntry entry = SftpScanHoldRegistry.get(eventId);
        if (entry != null) {
            entry.setPhase(SftpScanHoldEntry.Phase.COMPLETED);
        }
        STORE.deleteHold(sessionId, eventId);
        SftpScanHoldRegistry.remove(sessionId, eventId);
        SftpScanPoller.cancelPoll(eventId);
    }

    public static SftpScanHoldStore store() {
        return STORE;
    }

    public static SftpScanClient client() {
        return CLIENT;
    }
}
