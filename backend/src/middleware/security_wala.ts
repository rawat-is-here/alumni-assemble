import { NextFunction, Request, Response } from 'express';
import { user_daayitwa, verify } from '@prisma/client';
import prisma from '../config/db';
import { verify_token } from '../utils/jwt';
import { forb_erorr, unauth_error } from '../utils/errors';

export interface achi_wali_request extends Request {
  user?: {
    id: string;
    role: user_daayitwa;
    verificationStatus: verify;
    isSuspended: boolean;
    rollNo: string | null;
    batch: number | null;
  };
}

const auth_ka_middlemanware = async (
  req: achi_wali_request,
  _res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const autheader = req.headers.authorization;
    if (!autheader || !autheader.startsWith('Bearer ')) {
      throw new unauth_error('Missing or invalid authorization header');
    }

    const accessToken = autheader.slice(7).trim();
    if (!accessToken) {
      throw new unauth_error('Missing access token');
    }

    const tokenPLoad = verify_token(accessToken);

    const currentUSer = await prisma.user.findUnique({
      where: { id: tokenPLoad.userId },
      select: {
        id: true,
        role: true,
        verificationStatus: true,
        isSuspended: true,
        rollNo: true,
        batch: true,
        tokenVersion: true,
      },
    });

    if (!currentUSer) {
      throw new unauth_error('User account not found');
    }

    if (currentUSer.isSuspended) {
      throw new forb_erorr('Account is suspended');
    }

    if ((tokenPLoad.tv ?? 0) !== (currentUSer.tokenVersion ?? 0)) {
      throw new unauth_error('Session has been revoked, please log in again');
    }

    req.user = {
      id: currentUSer.id,
      role: currentUSer.role,
      verificationStatus: currentUSer.verificationStatus,
      isSuspended: currentUSer.isSuspended,
      rollNo: currentUSer.rollNo,
      batch: currentUSer.batch,
    };
    next();
  } catch (error) {
    next(error);
  }
};

export default auth_ka_middlemanware;
