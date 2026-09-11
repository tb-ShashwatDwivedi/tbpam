import { notificationService } from "../services/notificationService.js";

export const notificationController = {};

// ─── Provider Setup ───────────────────────────────────────────────────────────

/**
 * GET /notifications/email-setup
 * Fetch SMTP configuration from the Notification Engine
 */
notificationController.getEmailProvider = async (req, res) => {
    try {
        const response = await notificationService.getEmailProvider();
        res.status(response.status || 200).json(response);
    } catch (error) {
        res.status(500).json({ success: false, message: error.message || "Internal Server Error" });
    }
};

/**
 * POST /notifications/email-setup
 * Configure SMTP credentials and persist to DB via the Notification Engine
 */
notificationController.setupEmailProvider = async (req, res) => {
    try {
        const response = await notificationService.setupEmailProvider(req.body);
        res.status(response.status || 200).json(response);
    } catch (error) {
        res.status(500).json({ success: false, message: error.message || "Internal Server Error" });
    }
};

/**
 * POST /notifications/sms-setup
 * Configure Twilio SMS credentials and persist to DB via the Notification Engine
 */
notificationController.setupSmsProvider = async (req, res) => {
    try {
        const response = await notificationService.setupSmsProvider(req.body);
        res.status(response.status || 200).json(response);
    } catch (error) {
        res.status(500).json({ success: false, message: error.message || "Internal Server Error" });
    }
};

// ─── Settings ─────────────────────────────────────────────────────────────────

/**
 * GET /notifications/settings
 * Return saved provider configurations (credentials are sanitised — no passwords stored)
 */
notificationController.getSettings = async (req, res) => {
    try {
        const response = await notificationService.getNotificationSettings();
        res.status(response.status || 200).json(response);
    } catch (error) {
        res.status(500).json({ success: false, message: error.message || "Internal Server Error" });
    }
};

// ─── Rules CRUD ───────────────────────────────────────────────────────────────

/**
 * POST /notifications/rules
 * Create a new notification rule.
 *
 * Body:
 * {
 *   "rule_name": "Vault Failure Alert",
 *   "event_type": "vault_failure",          // vault_failure | breach_attempt | vault_out_of_sync
 *                                           // admin_activity | command_executed | target_accessed
 *   "channels": ["email", "sms"],
 *   "recipients": {
 *     "email": ["admin@example.com"],
 *     "phone": ["+919876543210"]
 *   },
 *   "filters": {                            // optional
 *     "protocols": ["ssh", "telnet"],       // command_executed / target_accessed
 *     "groups": ["Finance", "HR"],          // target_accessed
 *     "lob": ["Banking"],                   // target_accessed
 *     "command_patterns": ["rm -rf", "shutdown"]  // command_executed
 *   },
 *   "enabled": true
 * }
 */
notificationController.createRule = async (req, res) => {
    try {
        const response = await notificationService.createNotificationRule(req.body);
        res.status(response.status || 201).json(response);
    } catch (error) {
        res.status(500).json({ success: false, message: error.message || "Internal Server Error" });
    }
};

/**
 * GET /notifications/events
 * List paginated notification events (audit log of triggered notifications).
 * Query params: page, limit, event_type, search, start_date, end_date, interval (1d|7d|30d)
 */
notificationController.getEvents = async (req, res) => {
    try {
        const page = parseInt(req.query.page) || 0;
        const limit = parseInt(req.query.limit) || 20;
        const event_type = req.params.event_type || undefined;
        const search = req.query.search || undefined;
        const start_date = req.query.start_date || undefined;
        const end_date = req.query.end_date || undefined;
        const interval = req.query.interval || undefined;
        const response = await notificationService.getNotificationEvents({
            page,
            limit,
            event_type,
            search,
            start_date,
            end_date,
            interval
        });
        res.status(response.status || 200).json(response);
    } catch (error) {
        res.status(500).json({ success: false, message: error.message || "Internal Server Error" });
    }
};

/**
 * GET /notifications/rules
 * List all notification rules with optional filtering and pagination.
 * Query params: page, limit, event_type
 */
notificationController.getRules = async (req, res) => {
    try {
        const page = parseInt(req.query.page) || 0;
        const limit = parseInt(req.query.limit) || 50;
        const event_type = req.query.event_type || undefined;
        const response = await notificationService.getNotificationRules({ page, limit, event_type });
        res.status(response.status || 200).json(response);
    } catch (error) {
        res.status(500).json({ success: false, message: error.message || "Internal Server Error" });
    }
};

/**
 * PUT /notifications/rules/:id
 * Update an existing notification rule
 */
notificationController.updateRule = async (req, res) => {
    try {
        const id = req.params.id;
        const response = await notificationService.updateNotificationRule(id, req.body);
        res.status(response.status || 200).json(response);
    } catch (error) {
        res.status(500).json({ success: false, message: error.message || "Internal Server Error" });
    }
};

/**
 * DELETE /notifications/rules/:id
 * Delete a notification rule
 */
notificationController.deleteRule = async (req, res) => {
    try {
        const id = req.params.id;
        const response = await notificationService.deleteNotificationRule(id);
        res.status(response.status || 200).json(response);
    } catch (error) {
        res.status(500).json({ success: false, message: error.message || "Internal Server Error" });
    }
};

// ─── Test ─────────────────────────────────────────────────────────────────────

/**
 * POST /notifications/test
 * Send a test notification directly.
 *
 * Body:
 * {
 *   "channel": "email",             // "email" | "sms"
 *   "to": "admin@example.com",      // email address or E.164 phone
 *   "event_type": "vault_failure",  // optional, for message context
 *   "message": "Custom message"     // optional override
 * }
 */
notificationController.testNotification = async (req, res) => {
    try {
        const { channel, to, event_type, context, message } = req.body;

        // Mode 1: Rules-based dispatch — trigger via event_type + context
        if (event_type && !channel && !to) {
            await notificationService.triggerNotification(event_type, context || {});
            return res.status(200).json({
                success: true,
                message: `Notification dispatched for event_type '${event_type}' via matching rules (fire-and-forget).`,
            });
        }

        // Mode 2: Direct send — channel + to required
        if (!channel || !to) {
            return res.status(400).json({
                success: false,
                message: "Provide either 'event_type' (rules-based dispatch) or both 'channel' and 'to' (direct send).",
            });
        }

        const subject = `[tbPAM] Test Notification — ${event_type || "test"}`;
        const body = message || `This is a test notification from tbPAM for event type: ${event_type || "test"}.\nTime: ${new Date().toISOString()}`;

        let result;
        if (channel === "email") {
            result = await notificationService.sendEmail(to, subject, body);
        } else if (channel === "sms") {
            result = await notificationService.sendSms(to, `${subject}\n${body}`.substring(0, 1600));
        } else {
            return res.status(400).json({ success: false, message: "channel must be 'email' or 'sms'" });
        }

        res.status(result.success ? 200 : 500).json(result);
    } catch (error) {
        res.status(500).json({ success: false, message: error.message || "Internal Server Error" });
    }
};
