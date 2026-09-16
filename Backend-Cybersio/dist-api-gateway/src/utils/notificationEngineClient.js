const path = require('path');
const fs = require('fs');
const https = require('https');
const axios = require('axios');
const FormData = require('form-data');
const logger = require('./logger');

const isConfigured = () =>
  Boolean(process.env.NOTIFICATION_ENGINE_BASE_URL?.trim()) &&
  Boolean(process.env.NOTIFICATION_ENGINE_API_KEY);

const httpsAgent = () => {
  if (process.env.NOTIFICATION_ENGINE_TLS_REJECT_UNAUTHORIZED === 'false') {
    return new https.Agent({ rejectUnauthorized: false });
  }
  return undefined;
};

const normalizeRecipients = (to) => {
  if (Array.isArray(to)) {
    return to.map((r) => String(r).trim()).filter(Boolean).join(',');
  }
  return String(to || '')
    .split(',')
    .map((r) => r.trim())
    .filter(Boolean)
    .join(',');
};

/**
 * Send email via external Notification Engine (multipart POST).
 * @see tb-SIEM/Backend emailService — POST {base}/notifications/emails
 */
const sendEmail = async ({ to, subject, body, html, text, attachments = [], priority }) => {
  if (!isConfigured()) {
    const err = new Error(
      'Notification engine requires NOTIFICATION_ENGINE_BASE_URL and NOTIFICATION_ENGINE_API_KEY'
    );
    err.status = 500;
    throw err;
  }

  const recipients = normalizeRecipients(to);
  if (!recipients) {
    const err = new Error('Email recipients missing or empty');
    err.status = 400;
    throw err;
  }

  const bodyContent = body ?? html ?? text ?? '';
  if (!subject || !bodyContent) {
    const err = new Error('Email subject and body are required');
    err.status = 400;
    throw err;
  }

  const base = process.env.NOTIFICATION_ENGINE_BASE_URL.trim().replace(/\/$/, '');
  const url = `${base}/notifications/emails`;
  const form = new FormData();
  form.append('to', recipients);
  form.append('subject', subject);
  form.append('body', bodyContent);
  form.append(
    'priority',
    priority || process.env.NOTIFICATION_ENGINE_EMAIL_PRIORITY || 'normal'
  );

  for (const att of attachments) {
    const filePath = att.path || att.filepath;
    if (!filePath) continue;
    if (!fs.existsSync(filePath)) {
      throw new Error(`Attachment not found: ${filePath}`);
    }
    const filename = att.filename || path.basename(filePath);
    form.append('attachments', fs.createReadStream(filePath), { filename });
  }

  const response = await axios.post(url, form, {
    headers: {
      ...form.getHeaders(),
      'X-API-Key': process.env.NOTIFICATION_ENGINE_API_KEY,
    },
    httpsAgent: httpsAgent(),
    timeout: Number(process.env.NOTIFICATION_ENGINE_TIMEOUT_MS) || 60000,
    maxBodyLength: Infinity,
    maxContentLength: Infinity,
  });

  const messageId =
    response.data?.messageId ?? response.data?.id ?? response.data?.message_id;

  logger.info('Notification engine email sent', {
    recipients: recipients.split(',').length,
    subject,
  });

  return {
    success: true,
    messageId: messageId != null ? String(messageId) : undefined,
  };
};

/**
 * Send SMS via external Notification Engine (JSON POST).
 * POST {base}/notifications/sms  { to, message }
 */
const sendSms = async ({ to, message }) => {
  if (!isConfigured()) {
    const err = new Error(
      'Notification engine requires NOTIFICATION_ENGINE_BASE_URL and NOTIFICATION_ENGINE_API_KEY'
    );
    err.status = 500;
    throw err;
  }

  const recipients = normalizeRecipients(to);
  if (!recipients) {
    const err = new Error('SMS recipient(s) missing or empty');
    err.status = 400;
    throw err;
  }

  const body = String(message ?? '').trim();
  if (!body) {
    const err = new Error('SMS message is required');
    err.status = 400;
    throw err;
  }

  const base = process.env.NOTIFICATION_ENGINE_BASE_URL.trim().replace(/\/$/, '');
  const url = `${base}/notifications/sms`;

  const response = await axios.post(
    url,
    { to: recipients, message: body },
    {
      headers: {
        'Content-Type': 'application/json',
        'X-API-Key': process.env.NOTIFICATION_ENGINE_API_KEY,
      },
      httpsAgent: httpsAgent(),
      timeout: Number(process.env.NOTIFICATION_ENGINE_TIMEOUT_MS) || 60000,
    }
  );

  const messageId =
    response.data?.messageId ?? response.data?.id ?? response.data?.message_id;

  logger.info('Notification engine SMS sent', {
    recipients: recipients.split(',').length,
  });

  return {
    success: true,
    messageId: messageId != null ? String(messageId) : undefined,
  };
};

module.exports = {
  isConfigured,
  sendEmail,
  sendSms,
  normalizeRecipients,
};
