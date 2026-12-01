import axios from "axios";
import https from "https";
import { query, queryReadPrimary } from "../config/db.js";
import { paginationHelper } from "../helpers/serviceHelper.js";
import { logger } from "../utils/fileLogger.js";

const NOTIFICATION_ENGINE_URL = process.env.NOTIFICATION_ENGINE_URL || "http://localhost:4000";
const NOTIFICATION_ENGINE_API_KEY =
    process.env.NOTIFICATION_ENGINE_API_KEY
    || process.env["NOTIFICATION-ENGINE-API-KEY"]
    || "";

const isNotificationEngineUnreachable = (error) =>
    ["ECONNREFUSED", "ECONNRESET", "ETIMEDOUT", "ENOTFOUND", "EHOSTUNREACH"].includes(error?.code);

const notificationEngineUnavailableResponse = () => ({
    status: 503,
    success: false,
    message: "Unable to connect to the Notification Engine. Please ensure the Notification Engine service is running and reachable.",
});

const mapNotificationEngineError = (error, defaultMessage = "Notification engine request failed") => {
    const downstreamStatus = error?.response?.status;
    const downstreamMessage = error?.response?.data?.message || error.message || defaultMessage;

    // Do not bubble 401/403 to frontend clients; it can trigger forced logout flows.
    if (downstreamStatus === 401 || downstreamStatus === 403) {
        return {
            status: 502,
            success: false,
            message: downstreamMessage,
            downstreamStatus,
        };
    }

    return {
        status: downstreamStatus || 500,
        success: false,
        message: downstreamMessage,
        ...(downstreamStatus ? { downstreamStatus } : {}),
    };
};

// Create axios instance with SSL verification disabled for self-signed certificates
const axiosInstance = axios.create({
    httpsAgent: new https.Agent({
        rejectUnauthorized: false
    }),
    ...(NOTIFICATION_ENGINE_API_KEY
        ? {
            headers: {
                "X-API-Key": NOTIFICATION_ENGINE_API_KEY,
            },
        }
        : {}),
});

// ─── Provider Setup ───────────────────────────────────────────────────────────

export const notificationService = {};

/**
 * GET SMTP email provider configuration from the Notification Engine
 */
notificationService.getEmailProvider = async () => {
    try {
        const response = await axiosInstance.get(`${NOTIFICATION_ENGINE_URL}/notifications/emailSetup`);
        const email = response.data?.data?.email ?? response.data?.email ?? null;

        if (!email) {
            return { status: 404, success: false, message: "No email configuration found" };
        }

        return { status: 200, success: true, data: email };
    } catch (error) {
        if (isNotificationEngineUnreachable(error)) {
            return notificationEngineUnavailableResponse();
        }

        if (error.response?.status === 404) {
            return { status: 404, success: false, message: error.response?.data?.message || "No email configuration found" };
        }

        if (error.response) {
            return mapNotificationEngineError(error, "Failed to fetch email provider configuration");
        }

        return {
            status: 500,
            success: false,
            message: error.message || "An unexpected error occurred while fetching the email provider.",
        };
    }
};

/** 
 * Configure SMTP email provider credentials via the Notification Engine
 */
notificationService.setupEmailProvider = async (config) => {
    try {
        if (!config?.username) {
            return { status: 400, success: false, message: "Field 'username' is required" };
        }

        const password = typeof config.password === "string" ? config.password.trim() : "";

        const payload = {
            smtp_provider: (config.smtp_provider || "gmail").toLowerCase(),
            host: config.host || "smtp.gmail.com",
            port: config.port || 587,
            secure: config.secure ?? false,
            tls_mode: config.tls_mode || "starttls",
            require_tls: config.require_tls ?? true,
            ignore_tls: config.ignore_tls ?? false,
            username: config.username,
            from_address: config.from_address || config.username,
            from_name: config.from_name || "tbPAM System",
        };

        if (password) {
            payload.password = password;
        } else {
            const existing = await notificationService.getEmailProvider();
            if (existing.status !== 200) {
                return { status: 400, success: false, message: "Field 'password' is required" };
            }
        }

        const response = await axiosInstance.post(`${NOTIFICATION_ENGINE_URL}/notifications/emailSetup`, payload);

        // Persist (sanitised - no password) to DB
        await query(
            `INSERT INTO notification_settings (provider_type, config, updated_at)
             VALUES ('email', $1, NOW())
             ON CONFLICT (provider_type) DO UPDATE
             SET config = $1, updated_at = NOW()`,
            [JSON.stringify({ smtp_provider: payload.smtp_provider, host: payload.host, port: payload.port, username: payload.username, from_address: payload.from_address, from_name: payload.from_name })],
            { isWrite: true }
        );

        return { status: 200, success: true, data: response.data };
    } catch (error) {
        if (isNotificationEngineUnreachable(error)) {
            return notificationEngineUnavailableResponse();
        }

        if (error.response) {
            console.error("[NotificationService] setupEmailProvider error:", error.response.data);
            return mapNotificationEngineError(error, "Notification Engine returned an error.");
        }

        return {
            status: 500,
            success: false,
            message: error.message || "An unexpected error occurred while setting up the email provider.",
        };
    }
};

/**
 * Configure Twilio SMS provider credentials via the Notification Engine
 */
notificationService.setupSmsProvider = async (config) => {
    try {
        if (!config?.credentials?.account_sid || !config?.credentials?.auth_token || !config?.sender_id) {
            return { status: 400, success: false, message: "credentials.account_sid, credentials.auth_token, and sender_id are required" };
        }

        const response = await axiosInstance.post(`${NOTIFICATION_ENGINE_URL}/notifications/smsSetup`, {
            credentials: config.credentials,
            sender_id: config.sender_id,
        });

        // Persist (sanitised) to DB
        await query(
            `INSERT INTO notification_settings (provider_type, config, updated_at)
             VALUES ('sms', $1, NOW())
             ON CONFLICT (provider_type) DO UPDATE
             SET config = $1, updated_at = NOW()`,
            [JSON.stringify({ sender_id: config.sender_id })],
            { isWrite: true }
        );

        return { status: 200, success: true, data: response.data };
    } catch (error) {
        console.error("[NotificationService] setupSmsProvider error:", {
            status: error?.response?.status || 500,
            message: error?.response?.data?.message || error.message,
        });
        return mapNotificationEngineError(error, "Failed to configure SMS provider");
    }
};

// ─── Send Helpers ─────────────────────────────────────────────────────────────

/**
 * Send an email via the Notification Engine
 * @param {string|string[]} to - Recipient(s)
 * @param {string} subject
 * @param {string} body
 */
notificationService.sendEmail = async (to, subject, body, attachments = []) => {
    try {
        const recipients = Array.isArray(to) ? to.join(",") : to;
        const normalizedAttachments = Array.isArray(attachments) ? attachments.filter(Boolean) : [];

        // Keep backward compatibility for notification engines expecting simple form payload.
        if (normalizedAttachments.length === 0) {
            const response = await axiosInstance.postForm(`${NOTIFICATION_ENGINE_URL}/notifications/emails`, {
                to: recipients,
                subject,
                body,
            });
            return { success: true, data: response.data };
        }

        const postEmailWithFileField = async (fileFieldName) => {
            const formData = new FormData();
            formData.append("to", recipients);
            formData.append("subject", subject);
            formData.append("body", body);

            for (const attachment of normalizedAttachments) {
                if (!attachment?.buffer || !attachment?.filename) continue;
                const blob = new Blob([attachment.buffer], {
                    type: attachment.contentType || "application/octet-stream",
                });
                formData.append(fileFieldName, blob, attachment.filename);
            }

            const response = await axiosInstance.post(`${NOTIFICATION_ENGINE_URL}/notifications/emails`, formData, {
                headers: {
                    "Content-Type": "multipart/form-data",
                },
            });
            return { success: true, data: response.data };
        };

        const preferredField = process.env.NOTIFICATION_EMAIL_ATTACHMENT_FIELD || "attachment";
        try {
            return await postEmailWithFileField(preferredField);
        } catch (error) {
            const message = error?.response?.data?.message || error?.message || "";
            // Retry once with common alternate field name when multer rejects field.
            if (/Unexpected field/i.test(String(message))) {
                const fallbackField = preferredField === "attachment" ? "attachments" : "attachment";
                return await postEmailWithFileField(fallbackField);
            }
            throw error;
        }
    } catch (error) {
        console.error("[NotificationService] sendEmail error:", {
            status: error?.response?.status || 500,
            message: error?.response?.data?.message || error.message,
        });
        return mapNotificationEngineError(error, "Failed to send email");
    }
};

/**
 * Send an SMS via the Notification Engine
 * @param {string} to - E.164 phone number
 * @param {string} message
 */
notificationService.sendSms = async (to, message) => {
    try {
        const response = await axiosInstance.post(`${NOTIFICATION_ENGINE_URL}/notifications/sms`, { to, message });
        return { success: true, data: response.data };
    } catch (error) {
        console.error("[NotificationService] sendSms error:", {
            status: error?.response?.status || 500,
            message: error?.response?.data?.message || error.message,
        });
        return mapNotificationEngineError(error, "Failed to send SMS");
    }
};

// ─── Settings ─────────────────────────────────────────────────────────────────

notificationService.getNotificationSettings = async () => {
    try {
        const result = await query(`SELECT provider_type, config, updated_at FROM notification_settings ORDER BY provider_type`);
        return { status: 200, success: true, data: result.rows };
    } catch (error) {
        return { status: 500, success: false, message: error.message };
    }
};

// ─── Rules CRUD ───────────────────────────────────────────────────────────────

const REMOVED_EVENT_TYPES = new Set(['target_accessed']);
const EMAIL_ADDRESS_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const validateNotificationRuleRecipients = (channels, recipients) => {
    if (!(channels || ['email']).includes('email')) return null;

    const emails = recipients?.email;
    if (!Array.isArray(emails) || emails.length === 0) {
        return 'At least one email recipient is required';
    }
    if (emails.some((email) => typeof email !== 'string' || !EMAIL_ADDRESS_PATTERN.test(email.trim()))) {
        return 'All recipients must be valid email addresses';
    }
    return null;
};

const rejectRemovedEventType = (eventType) => {
    if (eventType && REMOVED_EVENT_TYPES.has(eventType)) {
        return {
            status: 400,
            success: false,
            message: `Event type '${eventType}' is no longer supported`,
        };
    }
    return null;
};

notificationService.createNotificationRule = async (rule) => {
    try {
        const { rule_name, event_type, channels, recipients, filters, enabled } = rule;
        if (!rule_name || !event_type) {
            return { status: 400, success: false, message: "rule_name and event_type are required" };
        }
        const removed = rejectRemovedEventType(event_type);
        if (removed) return removed;
        const recipientError = validateNotificationRuleRecipients(channels, recipients);
        if (recipientError) return { status: 400, success: false, message: recipientError };

        const result = await query(
            `INSERT INTO notification_rules (rule_name, event_type, channels, recipients, filters, enabled)
             VALUES ($1, $2, $3, $4, $5, $6)
             RETURNING *`,
            [
                rule_name,
                event_type,
                JSON.stringify(channels || ["email"]),
                JSON.stringify(recipients || {}),
                JSON.stringify(filters || {}),
                enabled !== undefined ? enabled : true,
            ],
            { isWrite: true }
        );
        return { status: 201, success: true, data: result.rows[0] };
    } catch (error) {
        return { status: 500, success: false, message: error.message };
    }
};

notificationService.getNotificationRules = async ({ page = 0, limit = 50, event_type } = {}) => {
    try {
        let whereClause = "";
        const params = [];
        if (event_type) {
            whereClause = `WHERE event_type = $1`;
            params.push(event_type);
        }

        const result = await query(
            `SELECT * FROM notification_rules ${whereClause} ORDER BY created_at DESC`,
            params
        );

        const { data, pagination } = paginationHelper({ data: result.rows, page, limit });

        return { status: 200, success: true, data, pagination };
    } catch (error) {
        return { status: 500, success: false, message: error.message };
    }
};

notificationService.updateNotificationRule = async (id, updates) => {
    try {
        const { rule_name, event_type, channels, recipients, filters, enabled } = updates;
        const removed = rejectRemovedEventType(event_type);
        if (removed) return removed;
        if (recipients !== undefined) {
            const recipientError = validateNotificationRuleRecipients(channels, recipients);
            if (recipientError) return { status: 400, success: false, message: recipientError };
        }
        const result = await query(
            `UPDATE notification_rules
             SET rule_name   = COALESCE($1, rule_name),
                 event_type  = COALESCE($2, event_type),
                 channels    = COALESCE($3, channels),
                 recipients  = COALESCE($4, recipients),
                 filters     = COALESCE($5, filters),
                 enabled     = COALESCE($6, enabled),
                 updated_at  = NOW()
             WHERE id = $7
             RETURNING *`,
            [
                rule_name || null,
                event_type || null,
                channels ? JSON.stringify(channels) : null,
                recipients ? JSON.stringify(recipients) : null,
                filters ? JSON.stringify(filters) : null,
                enabled !== undefined ? enabled : null,
                id,
            ],
            { isWrite: true }
        );
        if (result.rows.length === 0) return { status: 404, success: false, message: "Rule not found" };
        return { status: 200, success: true, data: result.rows[0] };
    } catch (error) {
        return { status: 500, success: false, message: error.message };
    }
};

notificationService.deleteNotificationRule = async (id) => {
    try {
        const result = await query(`DELETE FROM notification_rules WHERE id = $1 RETURNING id`, [id], { isWrite: true });
        if (result.rows.length === 0) return { status: 404, success: false, message: "Rule not found" };
        return { status: 200, success: true, message: "Rule deleted successfully" };
    } catch (error) {
        return { status: 500, success: false, message: error.message };
    }
};

// ─── Admin Email Auto-Resolution ──────────────────────────────────────────────

/**
 * Fetch all admin email addresses from guacamole_user
 */
notificationService.resolveAdminEmails = async () => {
    try {
        const result = await query(
            `SELECT email_address FROM guacamole_user WHERE email_address IS NOT NULL AND email_address <> ''`
        );
        return result.rows.map((r) => r.email_address);
    } catch (_) {
        return [];
    }
};

// ─── Admin activity before/after ─────────────────────────────────────────────

const SENSITIVE_ACTIVITY_KEY_PATTERN = /password|secret|token|credential|private.?key|api.?key/i;

const isPlainObject = (value) =>
    value !== null && typeof value === "object" && !Array.isArray(value);

/**
 * Redact sensitive fields from activity snapshots before persistence.
 */
notificationService.sanitizeActivitySnapshot = (value) => {
    if (value == null) return value;
    if (Array.isArray(value)) {
        return value.map((item) => notificationService.sanitizeActivitySnapshot(item));
    }
    if (!isPlainObject(value)) return value;

    const sanitized = {};
    for (const [key, nested] of Object.entries(value)) {
        if (SENSITIVE_ACTIVITY_KEY_PATTERN.test(key)) {
            sanitized[key] = "[REDACTED]";
        } else {
            sanitized[key] = notificationService.sanitizeActivitySnapshot(nested);
        }
    }
    return sanitized;
};

const flattenActivitySnapshot = (value, prefix = "") => {
    const flat = {};
    if (value == null) {
        if (prefix) flat[prefix] = value;
        return flat;
    }
    if (!isPlainObject(value) && !Array.isArray(value)) {
        flat[prefix || "value"] = value;
        return flat;
    }
    if (Array.isArray(value)) {
        flat[prefix || "value"] = value;
        return flat;
    }

    for (const [key, nested] of Object.entries(value)) {
        const path = prefix ? `${prefix}.${key}` : key;
        if (isPlainObject(nested)) {
            Object.assign(flat, flattenActivitySnapshot(nested, path));
        } else {
            flat[path] = nested;
        }
    }
    return flat;
};

const serializeActivityValue = (value) => {
    if (value === undefined) return "undefined";
    if (typeof value === "object") return JSON.stringify(value);
    return String(value);
};

/**
 * Build field-level diffs from sanitized before/after snapshots.
 */
notificationService.buildActivityChanges = (before, after) => {
    const beforeFlat = flattenActivitySnapshot(before ?? {});
    const afterFlat = flattenActivitySnapshot(after ?? {});
    const fields = new Set([...Object.keys(beforeFlat), ...Object.keys(afterFlat)]);

    return [...fields]
        .sort()
        .reduce((changes, field) => {
            const beforeValue = beforeFlat[field];
            const afterValue = afterFlat[field];
            if (serializeActivityValue(beforeValue) !== serializeActivityValue(afterValue)) {
                changes.push({
                    field,
                    before: beforeValue ?? null,
                    after: afterValue ?? null,
                });
            }
            return changes;
        }, []);
};

/**
 * Merge partial update payloads onto an existing snapshot for activity logging.
 */
notificationService.mergeActivitySnapshot = (existing, patch) => {
    if (patch == null) return existing ?? null;
    if (existing == null) return patch;
    if (!isPlainObject(existing) || !isPlainObject(patch)) return patch;

    const merged = { ...existing, ...patch };
    if (isPlainObject(existing.attributes) || isPlainObject(patch.attributes)) {
        merged.attributes = {
            ...(existing.attributes || {}),
            ...(patch.attributes || {}),
        };
    }
    return merged;
};

/**
 * Attach sanitized before/after snapshots and computed field changes to admin activity context.
 */
notificationService.buildAdminActivityContext = (base = {}, { before = null, after = null } = {}) => {
    const sanitizedBefore = before != null
        ? notificationService.sanitizeActivitySnapshot(before)
        : null;
    const sanitizedAfter = after != null
        ? notificationService.sanitizeActivitySnapshot(after)
        : null;

    return {
        ...base,
        before: sanitizedBefore,
        after: sanitizedAfter,
        changes: notificationService.buildActivityChanges(sanitizedBefore, sanitizedAfter),
    };
};

const enrichNotificationEventContext = (context) => {
    const ctx = context && typeof context === "object" ? { ...context } : {};
    if (!Array.isArray(ctx.changes) && (ctx.before != null || ctx.after != null)) {
        ctx.changes = notificationService.buildActivityChanges(ctx.before, ctx.after);
    }
    return ctx;
};

// ─── Core Dispatch ────────────────────────────────────────────────────────────

/**
 * Build a plain-text human-readable message describing the activity for storage/display.
 * @param {string} eventType - e.g. 'breach_attempt', 'admin_activity', 'vault_failure'
 * @param {object} context - Event context (username, action, target, detail, etc.)
 * @returns {string}
 */
const buildEventMessage = (eventType, context = {}) => {
    const readableEvent = eventType.replace(/_/g, " ").trim();
    if (context.detail) return `${readableEvent}: ${context.detail}`;
    const parts = [];
    if (context.action) parts.push(context.action);
    if (context.target) parts.push(`target: ${context.target}`);
    if (context.username) parts.push(`user: ${context.username}`);
    if (context.asset_ip) parts.push(`asset: ${context.asset_ip}`);
    if (context.source_ip) parts.push(`source: ${context.source_ip}`);
    if (context.hostname) parts.push(`host: ${context.hostname}`);
    if (context.operating_system) parts.push(`os: ${context.operating_system}`);
    if (context.reason) parts.push(`reason: ${context.reason}`);
    if (context.status) parts.push(`status: ${context.status}`);
    if (context.anomaly_type) parts.push(`anomaly: ${context.anomaly_type}`);
    if (context.connection_id) parts.push(`connection: ${context.connection_id}`);
    if (context.session_id) parts.push(`session: ${context.session_id}`);
    if (context.detected_at) parts.push(`detected_at: ${context.detected_at}`);
    if (parts.length > 0) return `${readableEvent} - ${parts.join(", ")}`;
    return `${readableEvent} event triggered`;
};

/**
 * Build a human-readable alert message for the given event type and context.
 */
const buildAlertMessage = (eventType, context) => {
    const ts = new Date().toISOString();
    const readableEvent = eventType.replace(/_/g, " ").toUpperCase();

    const details = [];

    if (context.username) details.push(["User", context.username]);
    if (context.action) details.push(["Action", context.action]);
    if (context.target) details.push(["Target", context.target]);
    if (context.asset_ip) details.push(["Asset IP", context.asset_ip]);
    if (context.command) details.push(["Command", context.command]);
    if (context.command_type) details.push(["Command Type", context.command_type]);
    if (context.protocol) details.push(["Protocol", context.protocol]);
    if (context.connection_name) details.push(["Connection", context.connection_name]);
    if (context.group_name) details.push(["Group / LOB", context.group_name]);
    if (context.source_ip) details.push(["Source IP", context.source_ip]);
    if (context.status) details.push(["Status", context.status]);
    if (context.hostname) details.push(["Hostname", context.hostname]);
    if (context.operating_system) details.push(["Operating System", context.operating_system]);
    if (context.reason) details.push(["Reason", context.reason]);
    if (context.severity) details.push(["Severity", context.severity]);
    if (context.anomaly_type) details.push(["Anomaly Type", context.anomaly_type]);
    if (context.anomaly_id) details.push(["Anomaly ID", context.anomaly_id]);
    if (context.connection_id) details.push(["Connection ID", context.connection_id]);
    if (context.session_id) details.push(["Session ID", context.session_id]);
    if (context.user_id) details.push(["User ID", context.user_id]);
    if (context.detected_at) details.push(["Detected At", context.detected_at]);
    if (context.recommended_action) details.push(["Recommended Action", context.recommended_action]);
    if (context.description) details.push(["Description", context.description]);
    if (context.metadata) {
        const metadataText = typeof context.metadata === "object"
            ? JSON.stringify(context.metadata)
            : String(context.metadata);
        details.push(["Metadata", metadataText]);
    }
    if (context.attempted_at) details.push(["Attempted At", context.attempted_at]);
    if (context.detail) details.push(["Details", context.detail]);

    const detailsRows = details.map(
        ([key, value]) => `
            <tr>
                <td style="padding:8px 12px;font-weight:600;border-bottom:1px solid #eee;">${key}</td>
                <td style="padding:8px 12px;border-bottom:1px solid #eee;">${value}</td>
            </tr>`
    ).join("");

    return `
    <div style="font-family:Arial, sans-serif; background:#f4f6f9; padding:20px;">
        <div style="max-width:650px; margin:auto; background:#ffffff; border-radius:8px; overflow:hidden; box-shadow:0 4px 12px rgba(0,0,0,0.08);">
            
            <div style="background:#1f2937; color:#ffffff; padding:16px 20px;">
                <h2 style="margin:0;">tbPAM Security Alert</h2>
                <p style="margin:4px 0 0; font-size:13px; opacity:0.85;">Event: ${readableEvent}</p>
            </div>

            <div style="padding:20px;">
                <p style="margin:0 0 16px; font-size:14px; color:#444;">
                    A privileged access management event has been triggered. 
                    Please review the details below.
                </p>

                <table style="width:100%; border-collapse:collapse; font-size:14px;">
                    ${detailsRows}
                    <tr>
                        <td style="padding:8px 12px;font-weight:600;">Timestamp</td>
                        <td style="padding:8px 12px;">${ts}</td>
                    </tr>
                </table> 
            </div>

            <div style="background:#f9fafb; padding:14px 20px; font-size:12px; color:#666;">
                This is an automated notification generated by tbPAM. 
                Do not reply to this email.
            </div>
        </div>
    </div>
    `;
};

/**
 * Check if a rule's filters match the event context.
 * Returns true if the rule should fire.
 */
const matchesFilters = (filters = {}, context = {}) => {
    // Protocol filter (applies to command_executed)
    if (filters.protocols && filters.protocols.length > 0 && context.protocol) {
        const proto = context.protocol.toLowerCase();
        if (!filters.protocols.map((p) => p.toLowerCase()).includes(proto)) return false;
    }

    if (filters.groups && filters.groups.length > 0 && context.group_name) {
        if (!filters.groups.includes(context.group_name)) return false;
    }
    if (filters.lob && filters.lob.length > 0 && context.group_name) {
        if (!filters.lob.includes(context.group_name)) return false;
    }

    // Command pattern filter (applies to command_executed)
    if (filters.command_patterns && filters.command_patterns.length > 0 && context.command) {
        const matched = filters.command_patterns.some((pattern) => {
            try { return new RegExp(pattern, "i").test(context.command); }
            catch (_) { return context.command.toLowerCase().includes(pattern.toLowerCase()); }
        });
        if (!matched) return false;
    }

    return true;
};

/**
 * Core notification dispatch.
 * Loads matching enabled rules for eventType, filters them, and dispatches
 * email + SMS asynchronously. Always fire-and-forget safe.
 *
 * @param {string} eventType  - e.g. 'vault_failure', 'breach_attempt', 'admin_activity', 'command_executed', 'vault_out_of_sync'
 * @param {object} context    - Event-specific payload for building the message
 */
notificationService.triggerNotification = async (eventType, context = {}) => {
    try {
        logger.activity(eventType, context);
        const message = buildEventMessage(eventType, context);
        const eventInsert = await query(
            `INSERT INTO notification_events (event_type, message, context)
             VALUES ($1, $2, $3)
             RETURNING id`,
            [eventType, message, JSON.stringify(context || {})],
            { isWrite: true }
        ).catch((err) => {
            console.error("[NotificationService] Failed to log event:", err.message);
            return null;
        });
        const eventId = eventInsert?.rows?.[0]?.id ?? null;

        // Load all enabled rules for this event type (include UI/backend aliases)
        const eventTypes = eventType === 'command_executed'
            ? ['command_executed', 'command_execution']
            : eventType === 'command_execution'
                ? ['command_execution', 'command_executed']
                : [eventType];
        const rulesResult = await query(
            `SELECT * FROM notification_rules WHERE event_type = ANY($1) AND enabled = TRUE`,
            [eventTypes]
        );
        const rules = rulesResult.rows;
        if (rules.length === 0) return { eventId };

        // Auto-resolve admin emails for fallback
        const adminEmails = await notificationService.resolveAdminEmails();

        const subject = `[tbPAM] ${eventType.replace(/_/g, " ").toUpperCase()} Alert`;
        const body = buildAlertMessage(eventType, context);

        for (const rule of rules) {
            const filters = rule.filters || {};
            const recipients = rule.recipients || {};
            const channels = rule.channels || ["email"];

            // Apply filter logic
            if (!matchesFilters(filters, context)) continue;

            // Resolve email recipients: from rule, or fall back to admin emails
            const emailRecipients = (recipients.email && recipients.email.length > 0)
                ? recipients.email
                : adminEmails;

            // Resolve SMS recipients: from rule only
            const phoneRecipients = recipients.phone || [];

            // Dispatch email
            if (channels.includes("email") && emailRecipients.length > 0) {
                notificationService.sendEmail(emailRecipients, subject, body).catch(() => { });
            }

            // Dispatch SMS
            if (channels.includes("sms") && phoneRecipients.length > 0) {
                const smsMessage = `${subject}\n${body}`.substring(0, 1600); // SMS limit
                for (const phone of phoneRecipients) {
                    notificationService.sendSms(phone, smsMessage).catch(() => { });
                }
            }
        }
        return { eventId };
    } catch (error) {
        // Never throw — notification failures must not affect PAM operations
        console.error("[NotificationService] triggerNotification error:", error.message);
        return { eventId: null };
    }
};

// ─── Notification Events (Audit) ───────────────────────────────────────────────

/**
 * Get paginated notification events with optional filters.
 * @param {object} opts - { page, limit, event_type, search, start_date, end_date, interval }
 * @returns {Promise<{ status, success, data, pagination }>}
 */
notificationService.getNotificationEvents = async ({ page = 0, limit = 20, event_type, search, start_date, end_date, interval } = {}) => {
    try {
        const currentPage = parseInt(page, 10) || 0;
        const pageLimit = Math.min(parseInt(limit, 10) || 20, 100);
        const offset = currentPage * pageLimit;

        const conditions = [];
        const params = [];
        let paramIndex = 1;

        if (event_type) {
            conditions.push(`event_type = $${paramIndex++}`);
            params.push(event_type);
        }

        if (search) {
            conditions.push(`(message ILIKE $${paramIndex} OR event_type ILIKE $${paramIndex} OR context::text ILIKE $${paramIndex})`);
            params.push(`%${search}%`);
            paramIndex++;
        }

        if (start_date) {
            const ts = /^\d{10,13}$/.test(String(start_date)) ? new Date(parseInt(start_date, 10)) : new Date(start_date);
            if (!isNaN(ts.getTime())) {
                conditions.push(`created_at >= $${paramIndex++}`);
                params.push(ts.toISOString());
            }
        }

        if (end_date) {
            const ts = /^\d{10,13}$/.test(String(end_date)) ? new Date(parseInt(end_date, 10)) : new Date(end_date);
            if (!isNaN(ts.getTime())) {
                conditions.push(`created_at <= $${paramIndex++}`);
                params.push(ts.toISOString());
            }
        }

        const intervalMap = { "1d": "1 day", "7d": "7 days", "30d": "30 days" };
        if (interval && intervalMap[interval]) {
            conditions.push(`created_at >= NOW() - ($${paramIndex++})::interval`);
            params.push(intervalMap[interval]);
        }

        const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";

        const countQuery = `SELECT COUNT(*) FROM notification_events ${whereClause}`;
        const readEvents = event_type === 'hsm_events' ? queryReadPrimary : query;
        const countResult = await readEvents(countQuery, params);
        const totalRecords = parseInt(countResult.rows[0].count, 10);
        const totalPages = Math.ceil(totalRecords / pageLimit) || 0;

        const dataQuery = `
            SELECT id, event_type, message, context, created_at
            FROM notification_events
            ${whereClause}
            ORDER BY created_at DESC
            LIMIT $${paramIndex} OFFSET $${paramIndex + 1}
        `;
        params.push(pageLimit, offset);
        const dataResult = await readEvents(dataQuery, params);

        const enrichedRows = dataResult.rows.map((row) => ({
            ...row,
            context: enrichNotificationEventContext(row.context),
        }));
        // console.log("enrichedRows:-",enrichedRows);

        return {
            status: 200,
            success: true,
            data: enrichedRows,
            pagination: {
                totalRecords,
                totalPages,
                currentPage: currentPage,
                limit: pageLimit,
                hasNextPage: currentPage + 1 < totalPages,
                hasPreviousPage: currentPage > 0
            }
        };
    } catch (error) {
        console.error("[NotificationService] getNotificationEvents error:", error.message);
        return { status: 500, success: false, message: error.message || "Failed to fetch notification events" };
    }
};

