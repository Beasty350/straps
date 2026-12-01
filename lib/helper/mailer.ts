import nodemailer from 'nodemailer';

const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST || 'smtp-relay.brevo.com',
  port: Number(process.env.SMTP_PORT || 587),
  secure: false,
  auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
  connectionTimeout: 10000,
  greetingTimeout: 10000,
  logger: true, // remove once it works
  debug: true,  // remove once it works
});

export async function sendOtpEmail(to: string, code: string, purpose: 'register' | 'reset') {
  const title = purpose === 'register' ? 'Verify your email' : 'Reset your password';
  const intro =
    purpose === 'register'
      ? 'Use this code to finish creating your STRAPS account.'
      : 'Use this code to reset your STRAPS password.';

  console.log('[mailer] config', {
    host: JSON.stringify(process.env.SMTP_HOST),
    port: JSON.stringify(process.env.SMTP_PORT),
    user: JSON.stringify(process.env.SMTP_USER),
    passSet: !!process.env.SMTP_PASS,
    from: JSON.stringify(process.env.MAIL_FROM),
  });

  try {
    await transporter.sendMail({
      from: process.env.MAIL_FROM,
      to,
      subject: `${code} is your STRAPS verification code`,
      text: `${title}\n\n${intro}\n\nCode: ${code}\n\nThis code expires in about 10 minutes. If you didn't request it, ignore this email.`,
      html: `
        <div style="font-family:Arial,sans-serif;max-width:420px;margin:auto">
          <h2>${title}</h2>
          <p>${intro}</p>
          <p style="font-size:32px;font-weight:bold;letter-spacing:8px;margin:24px 0">${code}</p>
          <p style="color:#666;font-size:12px">This code expires in about 10 minutes. If you didn't request it, you can ignore this email.</p>
        </div>`,
    });
  } catch (err: any) {
    console.error('[mailer] SMTP error:', err.code, err.responseCode, err.response, err.message);
    throw err;
  }
}