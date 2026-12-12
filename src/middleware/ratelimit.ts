import { NextFunction, Response } from 'express';
import redis from '../config/redis_ke_listeners';
import { achi_wali_request } from './security_wala';
import { app_ka_error } from '../utils/errors';

export interface ratelimitopt {
  prefix: string;
  winsecs: number;
  maxreq: number;
}

const create_rate = (options: ratelimitopt) => {
  return async (
    req: achi_wali_request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const identifier = req.user?.id || req.ip || 'unknown';
      const key = `rl:${options.prefix}:${identifier}`;
      const current = await redis.incr(key);

      if (current === 1) {
        await redis.expire(key, options.winsecs);
      }

      res.setHeader('X-RateLimit-Limit', String(options.maxreq));
      res.setHeader(
        'X-RateLimit-Remaining',
        String(Math.max(0, options.maxreq - current))
      );

      if (current > options.maxreq) {
        next(new app_ka_error('Too many requests, please try again later', 429));
        return;
      }

      next();
    } catch (error) {
      next(error);
    }
  };
};

const otp_rate_limit = create_rate({
  prefix: 'otp',
  winsecs: 600,
  maxreq: 5,
});

const auth_rate_limit = create_rate({
  prefix: 'auth',
  winsecs: 900,
  maxreq: 20,
});

const req_rate = create_rate({
  prefix: 'request',
  winsecs: 3600,
  maxreq: 15,
});

export { create_rate, otp_rate_limit, auth_rate_limit, req_rate };
export default create_rate;
