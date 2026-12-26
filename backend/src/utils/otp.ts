import crypto from 'crypto';
import redis from '../config/redis_ke_listeners';
import { app_ka_error } from './errors';

const otpttlsec = 300;

const otpmax = 5;

const VERIFY_OTP_LUA = `
local raw = redis.call('GET', KEYS[1])
if not raw then
  return 'EXPIRED'
end
local data = cjson.decode(raw)
if data.hash == ARGV[1] then
  redis.call('DEL', KEYS[1])
  return 'OK'
end
local nextAttempts = (data.attempts or 0) + 1
if nextAttempts >= tonumber(ARGV[2]) then
  redis.call('DEL', KEYS[1])
  return 'LOCKED'
end
data.attempts = nextAttempts
local ttl = redis.call('TTL', KEYS[1])
if ttl <= 0 then
  ttl = tonumber(ARGV[3])
end
redis.call('SET', KEYS[1], cjson.encode(data), 'EX', ttl)
return 'INVALID'
`;

const genotp = (): string => {
  return String(crypto.randomInt(100000, 1000000));
};

const hashotp = (otp: string): string => {
  return crypto.createHash('sha256').update(otp).digest('hex');
};

const otpkey = (purpose: string, target: string): string => {
  return `otp:${purpose}:${target.toLowerCase().trim()}`;
};

const storeotp = async (
  purpose: string,
  target: string,
  otp: string
): Promise<void> => {
  const key = otpkey(purpose, target);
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
  const key = otpkey(purpose, target);
  const providedHash = hashotp(otp);

  const status = String(
    await redis.eval(
      VERIFY_OTP_LUA,
      1,
      key,
      providedHash,
      String(otpmax),
      String(otpttlsec)
    )
  );

  if (status === 'OK') {
    return true;
  }

  if (status === 'EXPIRED') {
    throw new app_ka_error('OTP expired or not found', 400);
  }

  if (status === 'LOCKED') {
    throw new app_ka_error(
      'Too many invalid OTP attempts. Request a new OTP.',
      429
    );
  }

  return false;
};

export {
  otpttlsec,
  otpmax,
  VERIFY_OTP_LUA,
  genotp,
  hashotp,
  otpkey,
  storeotp,
  verifyotp,
};
