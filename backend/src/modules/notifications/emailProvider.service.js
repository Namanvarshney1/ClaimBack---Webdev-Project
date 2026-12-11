/**
 * Email provider abstraction (SRS FR-NOT-02, FR-NOT-06).
 * When no real external transport integration exists or no provider is configured,
 * delivery is honestly reported as skipped and never misreported as sent.
 * Any unexpected provider failure is caught by notificationService so business workflows remain non-blocking.
 */
async function sendEmailNotification({ to, subject, body }) {
  const provider = String(process.env.EMAIL_PROVIDER || '').trim();
  const configured = Boolean(provider && provider.toLowerCase() !== 'none');

  if (!configured) {
    return {
      status: 'skipped',
      reason: 'Email provider not configured',
      attemptedAt: new Date(),
    };
  }

  // No real SMTP / SendGrid / SES adapter is installed in Parts 1-3.
  // Never fabricate a 'sent' status when actual transport dispatch has not occurred.
  return {
    status: 'skipped',
    provider,
    to: to || null,
    subjectLength: String(subject || '').length,
    bodyLength: String(body || '').length,
    reason: `Email provider "${provider}" is unavailable in offline/in-memory mode; real transport is not integrated yet`,
    attemptedAt: new Date(),
  };
}

module.exports = {
  sendEmailNotification,
};
