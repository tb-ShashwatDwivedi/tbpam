const auditLog = require('../../services/auditLog');
const { MFA_AUDIT } = require('./mfa.constants');

const writeMfaAudit = async ({
  action,
  actorUserId = null,
  actorUsername = null,
  targetUserId = null,
  targetUsername = null,
  ipAddress = null,
  userAgent = null,
  statusCode = 200,
  metadata = {},
}) => {
  const summary = `${action} - ${statusCode >= 200 && statusCode < 300 ? 'Success' : 'Failed'}`;
  try {
    await auditLog.insertLog({
      userId: actorUserId,
      username: actorUsername || targetUsername,
      productId: null,
      serviceName: 'authentication',
      method: 'MFA',
      endpoint: `/mfa/${action}`,
      statusCode,
      ipAddress,
      userAgent,
      responseTimeMs: null,
      metadata: {
        event: action,
        targetUserId,
        targetUsername,
        ...metadata,
      },
      summary,
    });
  } catch (error) {
    // Audit must not break auth flow
    console.error('MFA audit log failed', error?.message);
  }
};

module.exports = {
  MFA_AUDIT,
  writeMfaAudit,
};
