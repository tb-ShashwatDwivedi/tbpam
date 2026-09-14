const axios = require('axios');
const dotenv = require('dotenv');
const https = require('https');
const crypto = require('crypto');
const logger = require('./logger');
const notificationEngine = require('./notificationEngineClient');

dotenv.config();

const priorityForSource = (source) => {
  switch (source) {
    case 'SIEM':
    case 'UEBA':
      return process.env.NOTIFICATION_ENGINE_EMAIL_PRIORITY || 'high';
    default:
      return 'normal';
  }
};

const dispatchEmail = async ({ to, subject, html, source = 'SYSTEM', priority }) =>
  notificationEngine.sendEmail({
    to,
    subject,
    html,
    priority: priority ?? priorityForSource(source),
  });

const verifyEmailConnection = async () => {
  if (!notificationEngine.isConfigured()) {
    logger.error(
      'Notification engine not configured (NOTIFICATION_ENGINE_BASE_URL and NOTIFICATION_ENGINE_API_KEY required)'
    );
    return false;
  }
  logger.info('Notification engine configured for email and SMS delivery');
  return true;
};

const dispatchSms = async ({ to, message }) =>
  notificationEngine.sendSms({ to, message });

/**
 * Send SMS via Notification Engine.
 * Set SMS_ENABLED=true and provide `to` or ALERT_SMS_RECIPIENT in .env.
 * @param {{ to?: string|string[], message: string }} smsContent
 */
const sendSmsNotification = async (smsContent) => {
  try {
    if (process.env.SMS_ENABLED !== 'true') {
      logger.info('SMS disabled via SMS_ENABLED environment configuration');
      return { success: false, reason: 'disabled' };
    }

    const to = smsContent?.to ?? process.env.ALERT_SMS_RECIPIENT;
    const message = smsContent?.message;

    if (!to || !message) {
      throw new Error('SMS requires recipient (to or ALERT_SMS_RECIPIENT) and message');
    }

    const result = await dispatchSms({ to, message });

    logger.info('SMS notification sent', { transport: 'engine' });
    return result;
  } catch (error) {
    logger.error('Error sending SMS notification', { error: error.message });
    return { success: false, error: error.message };
  }
};

/**
 * Send email notification via Notification Engine.
 * @param {Object} emailContent - { to, subject, html }
 * @param {string} source - 'UEBA' | 'SIEM' | 'SYSTEM'
 */
const sendEmailNotification = async (emailContent, source = 'SYSTEM') => {
  try {
    let emailEnabled = false;

    switch (source) {
      case 'UEBA':
        emailEnabled = process.env.EMAIL_UEBA_ENABLED === 'true';
        break;
      case 'SIEM':
        emailEnabled = process.env.EMAIL_SIEM_ENABLED === 'true';
        break;
      default:
        emailEnabled = false;
    }

    if (!emailEnabled) {
      logger.info(`Email disabled for ${source} via environment configuration`);
      return { success: false, reason: 'disabled' };
    }

    if (!emailContent?.to || !emailContent?.subject || !emailContent?.html) {
      throw new Error('Invalid email content provided');
    }

    const result = await dispatchEmail({
      to: emailContent.to,
      subject: emailContent.subject,
      html: emailContent.html,
      source,
    });

    logger.info('Email notification sent', { source, transport: 'engine' });
    return result;
  } catch (error) {
    logger.error('Error sending email notification', { source, error: error.message });
    return { success: false, error: error.message };
  }
};

const createITSMTicket = async (data, source = 'SYSTEM') => {
  let integrationEnabled = false;

  switch (source) {
    case 'UEBA':
      integrationEnabled = process.env.TBITSM_UEBA_INTEGRATION === 'true';
      break;
    case 'SIEM':
      integrationEnabled = process.env.TBITSM_SIEM_INTEGRATION === 'true';
      break;
    default:
      integrationEnabled = false;
  }

  if (!integrationEnabled) {
    logger.info(`ITSM ticket creation disabled for ${source}`);
    return { success: false, reason: 'disabled' };
  }

  if (!data) {
    throw new Error('Invalid data provided for ITSM ticket creation');
  }

  try {
    let description = '';
    let title = '';
    let priority = 'Medium';

    switch (source) {
      case 'UEBA':
        title = 'UEBA High Risk Activity Alert';
        description = `UEBA Activity detected:
  Event Type: ${data.exceededAttributes}
  Risk Score: ${data.values[0]}%
  Agent ID: ${data.source_id[0]}
  Agent Name: ${data.source_id[1]}
  Timestamp: ${data.time}`;
        priority = 'High';
        break;

      case 'SIEM': {
        const ruleLevel = parseInt(data.rule_level, 10) || 0;
        if (ruleLevel >= 14) {
          priority = 'Critical';
        } else if (ruleLevel >= 10) {
          priority = 'High';
        } else if (ruleLevel >= 6) {
          priority = 'Medium';
        } else {
          priority = 'Low';
        }

        title = `Critical Alert: Rules with Level ${process.env.SIEM_RULE_LEVEL} or Above Detected`;
        description = `Critical Alerts with level ${process.env.SIEM_RULE_LEVEL} or above:
  Agent IP: ${data.agent_ip || 'N/A'}
  Agent Name: ${data.agent_name || 'N/A'}
  Agent ID: ${data.agent_id || 'N/A'}
  Description: ${data.rule_description || 'N/A'}
  Rule Id: ${data.rule_id || 'N/A'}
  Rule Level: ${data.rule_level || 'N/A'}
  Timestamp: ${data.timestamp || 'N/A'}
  Priority: ${priority}`;
        break;
      }

      default:
        title = 'System Generated Alert';
        description = `System Alert: ${JSON.stringify(data, null, 2)}`;
        priority = 'Medium';
    }

    const requiredEnvVars = [
      'TBITSM_USERNAME',
      'TBITSM_PASSWORD',
      'ITSM_BASE_URL',
      'ITSM_VERSION',
    ];

    const missingVars = requiredEnvVars.filter((varName) => !process.env[varName]);
    if (missingVars.length > 0) {
      throw new Error(`Missing required environment variables: ${missingVars.join(', ')}`);
    }

    const timestamp = Date.now();
    const randomString = crypto.randomBytes(4).toString('hex');
    const alarmId = `${source}_${timestamp}_${randomString}`;

    const functionalciId = process.env.TBITSM_FUNCTIONALCI_ID || '';
    let functionalcisList = [];

    if (functionalciId) {
      if (functionalciId.toUpperCase().includes('SELECT')) {
        functionalcisList = [{ functionalci_id: functionalciId }];
      } else {
        functionalcisList = [{
          functionalci_id: `SELECT FunctionalCI WHERE name='${functionalciId}'`,
        }];
      }
    }

    const ticketData = {
      operation: 'core/create',
      comment: 'Automatically Created Incident',
      class: 'Incident',
      output_fields: '*',
      fields: {
        origin: 'system_generated',
        org_id: process.env.TBITSM_ORG_ID,
        caller_id: process.env.TBITSM_CALLER_ID || '0',
        title,
        description,
        Alarm_ID: alarmId,
        functionalcis_list: functionalcisList,
      },
    };

    const auth = Buffer.from(
      `${process.env.TBITSM_USERNAME}:${process.env.TBITSM_PASSWORD}`
    ).toString('base64');

    const httpsAgent = new https.Agent({ rejectUnauthorized: false });

    const response = await axios({
      method: 'post',
      url: `${process.env.ITSM_BASE_URL}/tbitsm/webservices/rest.php`,
      params: {
        version: `${process.env.ITSM_VERSION || '1.0'}`,
        json_data: JSON.stringify(ticketData),
      },
      headers: {
        Authorization: `Basic ${auth}`,
        'Content-Type': 'application/json',
      },
      httpsAgent,
    });

    if (!response.data) {
      throw new Error('Empty response from ITSM service');
    }

    logger.info(`ITSM ticket created for ${source}`);
    return { success: true, response: response.data };
  } catch (error) {
    logger.error(`Error creating ITSM ticket for ${source}`, { error: error.message });
    return { success: false, error: error.message };
  }
};

const sendLicenseAlertEmail = async ({
  customerName = 'Customer',
  productName,
  daysLeft = 0,
  type,
}) => {
  const product = productName || 'CyberSIO';
  logger.info('License email triggered', { customerName, productName: product, daysLeft, type });

  try {
    const toEmail = process.env.LICENSE_EMAIL;

    if (!toEmail) {
      throw new Error('LICENSE_EMAIL is not configured in .env');
    }

    let subject = '';
    let html = '';

    if (type === 'warning') {
      subject = `Reminder: ${product} License Expiring in ${daysLeft} Day(s)`;
      html = `
          <p>Dear ${customerName},</p>
          <p>Your <strong>${product}</strong> license will expire in
          <strong>${daysLeft} day(s)</strong>.</p>
          <p>Please renew your license before expiry to avoid service disruption.</p>
          <br/>
          <p>Regards,<br/>CyberSIO Team</p>
        `;
    } else if (type === 'grace') {
      subject = `Action Required: ${product} License in Grace Period (${daysLeft} Day(s) Remaining)`;
      html = `
          <p>Dear ${customerName},</p>
          <p>Your <strong>${product}</strong> license has expired.</p>
          <p>
            The platform is currently in <strong>restricted mode</strong>.
            Backend services are running, but <strong>UI access is disabled</strong>.
          </p>
          <p>
            Please upgrade your license within
            <strong>${daysLeft} day(s)</strong> to restore full platform access.
          </p>
          <p style="color:red;">
            Failure to upgrade within the grace period will result in complete service shutdown.
          </p>
          <br/>
          <p>Regards,<br/>CyberSIO Team</p>
        `;
    } else if (type === 'final') {
      subject = `${product} Services Stopped – License Upgrade Required`;
      html = `
          <p>Dear ${customerName},</p>
          <p>
            As your <strong>${product}</strong> license was not upgraded within the
            <strong>7-day grace period</strong>,
            backend and platform services have been stopped.
          </p>
          <p>To resume services, please upgrade your license immediately.</p>
          <p>For assistance, contact CyberSIO support or sales team.</p>
          <br/>
          <p>Regards,<br/>CyberSIO Team</p>
        `;
    } else {
      throw new Error(`Invalid license email type: ${type}`);
    }

    const result = await dispatchEmail({
      to: toEmail,
      subject,
      html,
      source: 'LICENSE',
      priority: 'high',
    });

    logger.info(`License email sent to ${toEmail}`, { type, productName: product });
    return result;
  } catch (error) {
    logger.error('License email failed', { error: error.message });
    return { success: false, error: error.message };
  }
};

module.exports = {
  sendEmailNotification,
  sendSmsNotification,
  createITSMTicket,
  verifyEmailConnection,
  sendLicenseAlertEmail,
  notificationEngine,
};
