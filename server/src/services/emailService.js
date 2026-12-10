const testOutbox = [];
let customTestAdapter = null;

function getTestEmailOutbox() {
  return [...testOutbox];
}

function clearTestEmailOutbox() {
  testOutbox.length = 0;
}

function setTestEmailAdapterOverride(fn) {
  customTestAdapter = typeof fn === 'function' ? fn : null;
}

function resolveValidatedAppOrigin() {
  const candidates = [
    process.env.CLIENT_URL,
    ...(process.env.ALLOWED_ORIGINS ? process.env.ALLOWED_ORIGINS.split(',') : []),
  ]
    .map((v) => String(v || '').trim().replace(/\/+$/, ''))
    .filter(Boolean);

  if (candidates.length > 0) {
    return candidates[0];
  }
  return 'http://localhost:5173';
}

function buildVerificationEmailContent({ fullName, verificationUrl, ttlMinutes, accountType = 'company_admin' }) {
  const isStaff = accountType === 'staff';
  const safeName = String(fullName || (isStaff ? 'Team Member' : 'Business Owner')).replace(/[<>&"]/g, '');
  const subject = 'Verify your InventIQ email address';
  const actionLine = isStaff
    ? 'Please verify your email address to activate your personal InventIQ Staff account:'
    : 'Please verify your email address to continue setting up your company workspace:';
  const htmlIntro = isStaff
    ? 'Welcome to InventIQ. Confirm your email address to activate your personal Staff account. Once verified, you can manage your profile and connect with your employer when ready.'
    : 'Welcome to InventIQ. Confirm your email address to activate your account and complete your company workspace setup.';

  const text = [
    `Welcome to InventIQ, ${safeName}.`,
    '',
    actionLine,
    verificationUrl,
    '',
    `This verification link expires in ${ttlMinutes} minutes and can only be used once.`,
    'If you did not create an InventIQ account, you can safely ignore this email.',
  ].join('\n');

  const html = `
<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8" /><title>${subject}</title></head>
<body style="font-family:Inter,Arial,sans-serif;background:#f8fafc;color:#0f172a;padding:24px;">
  <div style="max-width:520px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:8px;padding:24px;">
    <h1 style="font-size:18px;margin:0 0 12px;color:#0f172a;">InventIQ</h1>
    <p style="font-size:14px;line-height:1.5;margin:0 0 12px;">Hello ${safeName},</p>
    <p style="font-size:14px;line-height:1.5;margin:0 0 20px;">
      ${htmlIntro}
    </p>
    <p style="margin:0 0 20px;">
      <a href="${verificationUrl}" style="display:inline-block;background:#16a34a;color:#ffffff;text-decoration:none;font-weight:600;font-size:14px;padding:10px 18px;border-radius:6px;">
        Verify Email Address
      </a>
    </p>
    <p style="font-size:12px;color:#475569;line-height:1.5;margin:0 0 8px;">
      This link expires in ${ttlMinutes} minutes and can only be used once.
    </p>
    <p style="font-size:12px;color:#64748b;line-height:1.5;margin:0;">
      If you did not register for InventIQ, please ignore this message.
    </p>
  </div>
</body>
</html>`.trim();

  return { subject, text, html };
}

async function sendViaBrevo({ toEmail, toName, subject, html, text }) {
  const apiKey = (process.env.BREVO_API_KEY || '').trim();
  const senderEmail = (process.env.EMAIL_FROM_ADDRESS || '').trim();
  const senderName = (process.env.EMAIL_FROM_NAME || 'InventIQ').trim();

  if (!apiKey || !senderEmail) {
    throw new Error('BREVO_API_KEY and EMAIL_FROM_ADDRESS are required for Brevo email delivery.');
  }

  let lastErr;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const response = await fetch('https://api.brevo.com/v3/smtp/email', {
        method: 'POST',
        headers: {
          'accept': 'application/json',
          'content-type': 'application/json',
          'api-key': apiKey,
        },
        body: JSON.stringify({
          sender: { name: senderName, email: senderEmail },
          to: [{ email: toEmail, name: toName }],
          subject,
          htmlContent: html,
          textContent: text,
        }),
        signal: AbortSignal.timeout(5000),
      });

      if (response.ok) {
        const body = await response.json().catch(() => ({}));
        return { delivered: true, provider: 'brevo', messageId: body.messageId || null };
      }

      if (response.status === 429 || response.status >= 500) {
        lastErr = new Error(`Brevo transient error: HTTP ${response.status}`);
        continue;
      }

      throw new Error(`Brevo delivery rejected: HTTP ${response.status}`);
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr || new Error('Brevo email delivery failed.');
}

async function sendVerificationEmail({ toEmail, fullName, rawToken, ttlSeconds = 3600, accountType = 'company_admin' }) {
  const origin = resolveValidatedAppOrigin();
  const verificationUrl = `${origin}/verify-email?token=${encodeURIComponent(rawToken)}`;
  const ttlMinutes = Math.max(1, Math.round(ttlSeconds / 60));
  const content = buildVerificationEmailContent({ fullName, verificationUrl, ttlMinutes, accountType });

  const appEnv = (
    process.env.APP_ENV ||
    (process.env.NODE_ENV === 'production'
      ? 'production'
      : process.env.NODE_ENV === 'test'
        ? 'test'
        : 'development')
  )
    .trim()
    .toLowerCase();

  const isRestrictedEnv =
    appEnv === 'production' ||
    appEnv === 'staging' ||
    (process.env.NODE_ENV === 'production' && appEnv !== 'development');

  const explicitTransport = (process.env.EMAIL_TRANSPORT || '').trim().toLowerCase();
  if (isRestrictedEnv && explicitTransport === 'test') {
    throw new Error('EMAIL_TRANSPORT=test is forbidden in staging and production.');
  }

  const transport =
    explicitTransport ||
    (isRestrictedEnv ? 'brevo' : process.env.NODE_ENV === 'test' ? 'test' : process.env.BREVO_API_KEY ? 'brevo' : 'test');

  if (transport === 'test') {
    if (customTestAdapter) {
      return await customTestAdapter({ toEmail, fullName, rawToken, verificationUrl, ...content });
    }
    testOutbox.push({
      toEmail,
      fullName,
      rawToken,
      verificationUrl,
      subject: content.subject,
      sentAt: new Date().toISOString(),
    });
    return { delivered: true, provider: 'test', messageId: `test-${testOutbox.length}` };
  }

  return await sendViaBrevo({
    toEmail,
    toName: fullName,
    subject: content.subject,
    html: content.html,
    text: content.text,
  });
}

async function sendPasswordResetEmail({ toEmail, fullName, rawToken, ttlSeconds = 900 }) {
  const origin = resolveValidatedAppOrigin();
  const resetUrl = `${origin}/reset-password?token=${encodeURIComponent(rawToken)}`;
  const ttlMinutes = Math.max(1, Math.round(ttlSeconds / 60));
  const escapeHtml = (s) =>
    String(s || '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  const safeName = escapeHtml(fullName || 'there');
  const subject = 'Reset your InventIQ password';

  const html = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; color: #111827; max-width: 560px; margin: 0 auto; padding: 24px;">
      <h2 style="margin: 0 0 12px; font-size: 20px; color: #065f46;">Reset your InventIQ password</h2>
      <p style="margin: 0 0 16px; font-size: 14px; line-height: 1.6;">Hello ${safeName},</p>
      <p style="margin: 0 0 20px; font-size: 14px; line-height: 1.6;">
        We received a request to reset the password for your InventIQ account. This link expires in ${ttlMinutes} minutes and can only be used once.
      </p>
      <p style="margin: 0 0 24px;">
        <a href="${escapeHtml(resetUrl)}" style="display: inline-block; background-color: #047857; color: #ffffff; text-decoration: none; font-weight: 600; font-size: 14px; padding: 12px 20px; border-radius: 6px;">
          Reset Password
        </a>
      </p>
      <p style="margin: 0; font-size: 12px; color: #6b7280;">
        If you did not request a password reset, you can safely ignore this email. Your current password remains unchanged.
      </p>
    </div>
  `.trim();

  const text = [
    `Hello ${fullName || 'there'},`,
    '',
    'We received a request to reset your InventIQ password.',
    `Open this link within ${ttlMinutes} minutes: ${resetUrl}`,
    '',
    'If you did not request this, you can safely ignore this email.',
  ].join('\n');

  const transport = (process.env.EMAIL_TRANSPORT || '').trim().toLowerCase();
  const isTest = process.env.NODE_ENV === 'test' || transport === 'test';
  if (isTest) {
    if (customTestAdapter) {
      return await customTestAdapter({ toEmail, fullName, rawToken, resetUrl, subject, html, text });
    }
    testOutbox.push({
      toEmail,
      fullName,
      rawToken,
      resetUrl,
      subject,
      sentAt: new Date().toISOString(),
    });
    return { delivered: true, provider: 'test', messageId: `test-${testOutbox.length}` };
  }

  return await sendViaBrevo({ toEmail, toName: fullName, subject, html, text });
}

module.exports = {
  resolveValidatedAppOrigin,
  buildVerificationEmailContent,
  sendVerificationEmail,
  sendPasswordResetEmail,
  getTestEmailOutbox,
  clearTestEmailOutbox,
  setTestEmailAdapterOverride,
};
