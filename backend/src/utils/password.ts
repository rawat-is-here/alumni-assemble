import bcrypt from 'bcryptjs';
import redis from '../config/redis_ke_listeners';

const SALT_ROUNDS = 12;

const LOCKOUT_IP_MAX = 8;
const LOCKOUT_ACCT_MAX = 50;
const LOCKOUT_TTL_SEC = 15 * 60;

// Precomputed bcrypt hash of a random string for constant-time dummy comparisons
const DUMMY_PASSWORD_HASH =
  '$2b$12$C6UzMDM.H6dfI/f/IKcEe.9u6v7kS0K4P4j8V9yJ1X2r5t6w7z8a.';

const INCR_WITH_TTL_LUA = `
local count = redis.call('INCR', KEYS[1])
if count == 1 then
  redis.call('EXPIRE', KEYS[1], tonumber(ARGV[1]))
end
return count
`;

const hashPassword = async (plain: string): Promise<string> => {
  return bcrypt.hash(plain, SALT_ROUNDS);
};

const verifyPassword = async (plain: string, hash: string): Promise<boolean> => {
  return bcrypt.compare(plain, hash);
};

const loginFailIpKey = (accountKey: string, ip: string): string => {
  return `loginfail:acct_ip:${accountKey}:${ip}`;
};

const loginFailAcctKey = (accountKey: string): string => {
  return `loginfail:acct:${accountKey}`;
};

const incrAtomicWithTtl = async (
  key: string,
  ttlSeconds: number
): Promise<number> => {
  const result = await redis.eval(INCR_WITH_TTL_LUA, 1, key, String(ttlSeconds));
  return Number(result);
};

const isLoginLocked = async (
  accountKey: string,
  ip: string
): Promise<boolean> => {
  const [ipCountRaw, acctCountRaw] = await Promise.all([
    redis.get(loginFailIpKey(accountKey, ip)),
    redis.get(loginFailAcctKey(accountKey)),
  ]);

  const ipCount = Number(ipCountRaw || 0);
  const acctCount = Number(acctCountRaw || 0);

  return ipCount >= LOCKOUT_IP_MAX || acctCount >= LOCKOUT_ACCT_MAX;
};

const recordLoginFailure = async (
  accountKey: string,
  ip: string
): Promise<{ ipCount: number; acctCount: number; locked: boolean }> => {
  const [ipCount, acctCount] = await Promise.all([
    incrAtomicWithTtl(loginFailIpKey(accountKey, ip), LOCKOUT_TTL_SEC),
    incrAtomicWithTtl(loginFailAcctKey(accountKey), LOCKOUT_TTL_SEC),
  ]);

  return {
    ipCount,
    acctCount,
    locked: ipCount >= LOCKOUT_IP_MAX || acctCount >= LOCKOUT_ACCT_MAX,
  };
};

const clearLoginFailures = async (
  accountKey: string,
  ip: string
): Promise<void> => {
  await redis.del(loginFailIpKey(accountKey, ip), loginFailAcctKey(accountKey));
};

export {
  SALT_ROUNDS,
  LOCKOUT_IP_MAX,
  LOCKOUT_ACCT_MAX,
  LOCKOUT_TTL_SEC,
  DUMMY_PASSWORD_HASH,
  INCR_WITH_TTL_LUA,
  hashPassword,
  verifyPassword,
  loginFailIpKey,
  loginFailAcctKey,
  incrAtomicWithTtl,
  isLoginLocked,
  recordLoginFailure,
  clearLoginFailures,
};
