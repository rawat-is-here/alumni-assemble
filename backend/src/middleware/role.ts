import { NextFunction, Response } from 'express';
import { user_daayitwa, verify } from '@prisma/client';
import { achi_wali_request } from './security_wala';
import { forb_erorr, unauth_error } from '../utils/errors';

const roleMiddleware = (
  allowedRoles: user_daayitwa[],
  requireVerified = true
) => {
  return (req: achi_wali_request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      next(new unauth_error('Authentication required'));
      return;
    }

    if (!allowedRoles.includes(req.user.role)) {
      next(new forb_erorr('Insufficient role permissions'));
      return;
    }

    if (requireVerified && req.user.verificationStatus !== verify.verified) {
      next(new forb_erorr('Account verification required'));
      return;
    }

    next();
  };
};

const verifiedOnly = (
  req: achi_wali_request,
  _res: Response,
  next: NextFunction
): void => {
  if (!req.user) {
    next(new unauth_error('Authentication required'));
    return;
  }

  if (req.user.verificationStatus !== verify.verified) {
    next(new forb_erorr('Account verification required'));
    return;
  }

  next();
};

export { verifiedOnly };
export default roleMiddleware;
