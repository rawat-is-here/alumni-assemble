import crypto from 'crypto';
import redis from '../config/redis_ke_listeners';
import { app_ka_error } from './errors';

const otpttlsec = 300;

const otpmax = 5;

const genotp = (): string => {
  return String(crypto.randomInt(100000, 1000000));
};

const hashotp = (otp: string): string => {
  return crypto.createHash('sha256').update(otp).digest('hex');
};

const storeotp = async (
  purpose: string,
  target: string,
  otp: string
): Promise<void> => {
  const key = `otp:${purpose}:${target.toLowerCase().trim()}`;
  const payload = JSON.stringify({
    hash: hashotp(otp),
    attempts: 0,
  });
  await redis.set(key, payload, 'EX', otpttlsec);
};

const verifyotp = async (
  purpose: string,
  target: string,
  otp: string
): Promise<boolean> => {
  const key = `otp:${purpose}:${target.toLowerCase().trim()}`;
  const raw = await redis.get(key);

  if (!raw) {
    throw new app_ka_error('OTP expired or not found', 400);
  }

  const parsed = JSON.parse(raw) as { hash: string; attempts: number };
  const expectedBuf = Buffer.from(parsed.hash, 'hex');
  const providedBuf = Buffer.from(hashotp(otp), 'hex');

  if (
    expectedBuf.length === providedBuf.length &&
    crypto.timingSafeEqual(expectedBuf, providedBuf)
  ) {
    await redis.del(key);
    return true;
  }

  const nextAttempts = parsed.attempts + 1;
  if (nextAttempts >= otpmax) {
    await redis.del(key);
    throw new app_ka_error('Too many invalid OTP attempts. Request a new OTP.', 429);
  }

  const remainingTtl = await redis.ttl(key);
  await redis.set(
    key,
    JSON.stringify({ hash: parsed.hash, attempts: nextAttempts }),
    'EX',
    remainingTtl > 0 ? remainingTtl : otpttlsec
  );

  return false;
};

export { otpttlsec, otpmax, genotp, hashotp, storeotp, verifyotp };
