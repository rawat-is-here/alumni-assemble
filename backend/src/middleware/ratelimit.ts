import { NextFunction, Response } from 'express';
import { achi_wali_request } from './security_wala';
import { app_ka_error } from '../utils/errors';
import { incrAtomicWithTtl } from '../utils/password';

export interface ratelimitopt {
  prefix: string;
  winsecs: number;
  maxreq: number;
  keyBy?: 'user' | 'identifier' | 'email' | 'ip';
  ipMaxreq?: number;
}

const checkRateLimit = async (
  prefix: string,
  identifier: string,
  winsecs: number,
  maxreq: number
): Promise<{ allowed: boolean; current: number; remaining: number }> => {
  const key = `rl:${prefix}:${identifier}`;
  const current = await incrAtomicWithTtl(key, winsecs);
  return {
    allowed: current <= maxreq,
    current,
    remaining: Math.max(0, maxreq - current),
  };
};

const extractAccountKey = (
  req: achi_wali_request,
  keyBy: ratelimitopt['keyBy']
): string | null => {
  if (keyBy === 'user') {
    return req.user?.id || null;
  }
  if (keyBy === 'email') {
    const bodyEmail =
      typeof req.body?.email === 'string'
        ? req.body.email.trim().toLowerCase()
        : '';
    return bodyEmail || req.user?.id || null;
  }
  if (keyBy === 'identifier') {
    const bodyIdent =
      typeof req.body?.identifier === 'string'
        ? req.body.identifier.trim().toLowerCase()
        : typeof req.body?.email === 'string'
          ? req.body.email.trim().toLowerCase()
          : '';
    return bodyIdent || req.user?.id || null;
  }
  return null;
};

const create_rate = (options: ratelimitopt) => {
  return async (
    req: achi_wali_request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const ip = req.ip || 'unknown';
      const keyBy = options.keyBy || 'user';

      if (keyBy !== 'ip') {
        const accountId = extractAccountKey(req, keyBy);
        if (accountId) {
          const acctCheck = await checkRateLimit(
            options.prefix,
            accountId,
            options.winsecs,
            options.maxreq
          );
          res.setHeader('X-RateLimit-Limit', String(options.maxreq));
          res.setHeader('X-RateLimit-Remaining', String(acctCheck.remaining));

          if (!acctCheck.allowed) {
            next(
              new app_ka_error('Too many requests, please try again later', 429)
            );
            return;
          }
        }

        if (options.ipMaxreq !== undefined) {
          const ipCheck = await checkRateLimit(
            `${options.prefix}:ip`,
            ip,
            options.winsecs,
            options.ipMaxreq
          );
          if (!ipCheck.allowed) {
            next(
              new app_ka_error('Too many requests, please try again later', 429)
            );
            return;
          }
        } else if (!accountId) {
          const fallback = await checkRateLimit(
            `${options.prefix}:ip`,
            ip,
            options.winsecs,
            options.maxreq
          );
          res.setHeader('X-RateLimit-Limit', String(options.maxreq));
          res.setHeader('X-RateLimit-Remaining', String(fallback.remaining));
          if (!fallback.allowed) {
            next(
              new app_ka_error('Too many requests, please try again later', 429)
            );
            return;
          }
        }

        next();
        return;
      }

      const ipCheck = await checkRateLimit(
        options.prefix,
        ip,
        options.winsecs,
        options.maxreq
      );
      res.setHeader('X-RateLimit-Limit', String(options.maxreq));
      res.setHeader('X-RateLimit-Remaining', String(ipCheck.remaining));

      if (!ipCheck.allowed) {
        next(new app_ka_error('Too many requests, please try again later', 429));
        return;
      }

      next();
    } catch (error) {
      next(error);
    }
  };
};

// Strict per-email/account limits, loose per-IP limits for shared campus Wi-Fi NAT
const otp_rate_limit = create_rate({
  prefix: 'otp',
  winsecs: 600,
  maxreq: 5,
  keyBy: 'identifier',
  ipMaxreq: 100,
});

const auth_rate_limit = create_rate({
  prefix: 'auth',
  winsecs: 900,
  maxreq: 20,
  keyBy: 'identifier',
  ipMaxreq: 200,
});

const req_rate = create_rate({
  prefix: 'request',
  winsecs: 3600,
  maxreq: 15,
  keyBy: 'user',
});

const msg_rate = create_rate({
  prefix: 'msg',
  winsecs: 60,
  maxreq: 30,
  keyBy: 'user',
});

const ai_precheck_rate = create_rate({
  prefix: 'ai_precheck',
  winsecs: 3600,
  maxreq: 10,
  keyBy: 'user',
});

export {
  checkRateLimit,
  create_rate,
  otp_rate_limit,
  auth_rate_limit,
  req_rate,
  msg_rate,
  ai_precheck_rate,
};
export default create_rate;
