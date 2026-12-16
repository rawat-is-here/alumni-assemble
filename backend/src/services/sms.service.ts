import env from '../config/env';
import { app_ka_error } from '../utils/errors';

const smsdone = Boolean(env.smsapikey && env.smssenderid);

const sendsms = async (to: string, message: string): Promise<void> => {
  if (!smsdone) {
    if (env.nodeenv === 'production') {
      throw new app_ka_error('SMS service is not configured', 500);
    }
    console.log(`[DEV SMS] To: ${to} | Message: ${message}`);
    return;
  }

  const response = await fetch('https://control.msg91.com/api/v5/flow', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      authkey: env.smsapikey,
    },
    body: JSON.stringify({
      sender: env.smssenderid,
      mobiles: to.replace(/^\+/, ''),
      message,
    }),
  });

  if (!response.ok) {
    throw new app_ka_error('Failed to send SMS', 502);
  }
};

const sendotpmess = async (
  to: string,
  otp: string,
  purpose: string
): Promise<void> => {
  const message = `Your IIIT Nagpur Alumni Portal OTP for ${purpose} is ${otp}. Valid for 5 minutes.`;
  await sendsms(to, message);
};

export { smsdone, sendsms, sendotpmess };
