import { Resend } from 'resend';
import env from '../config/env';
import { app_ka_error } from '../utils/errors';

const resendcl = env.emailapikey ? new Resend(env.emailapikey) : null;

const sendmail = async (
  to: string,
  subject: string,
  html: string
): Promise<void> => {
  if (!resendcl) {
    if (env.nodeenv === 'production') {
      throw new app_ka_error('Email service is not configured', 500);
    }
    console.log(`[DEV EMAIL] To: ${to} | Subject: ${subject} | Body: ${html}`);
    return;
  }

  const { error } = await resendcl.emails.send({
    from: env.emailfrom,
    to,
    subject,
    html,
  });

  if (error) {
    throw new app_ka_error(`Failed to send email: ${error.message}`, 502);
  }
};

const sendotpmail = async (
  to: string,
  otp: string,
  purpose: string
): Promise<void> => {
  const subject = 'IIIT Nagpur Alumni Portal - Verification OTP';
  const html = `<p>Your OTP for <strong>${purpose}</strong> is <strong>${otp}</strong>.</p><p>This code expires in 5 minutes.</p>`;
  await sendmail(to, subject, html);
};

const send_rawat_wala_email = async (
  to: string,
  approved: boolean,
  rejectionReason?: string | null
): Promise<void> => {
  if (approved) {
    await sendmail(
      to,
      'Alumni Verification Approved',
      '<p>Your alumni account has been verified by the T&amp;P team. You can now access the portal.</p>'
    );
    return;
  }

  const safeReason = (rejectionReason || 'Submitted document could not be verified.')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');

  await sendmail(
    to,
    'Alumni Verification Update - Action Required',
    `<p>Your verification submission was not approved.</p><p><strong>Reason:</strong> ${safeReason}</p><p>Please log in and re-upload a clear transcript, degree certificate, or old ID.</p>`
  );
};

export { resendcl, sendmail, sendotpmail, send_rawat_wala_email };
