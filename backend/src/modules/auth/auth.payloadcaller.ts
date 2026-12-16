import { NextFunction, Request, Response } from 'express';
import { achi_wali_request } from '../../middleware/security_wala';
import { bad_error, unauth_error } from '../../utils/errors';
import * as authService from './auth.khalnaayak';

const studetotp = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const result = await authService.studetotp(req.body);
    res.status(200).json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
};

const studentverifyotp = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const result = await authService.studentverifyotp(req.body);
    res.status(200).json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
};

const alumnisearch = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const result = await authService.alumnisearch(req.body);
    res.status(200).json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
};

const alumniotp = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const result = await authService.alumniotp(req.body);
    res.status(200).json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
};

const alumniverifyotp = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const result = await authService.alumniverifyotp(req.body);
    res.status(200).json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
};

const alumnifallback = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    if (!req.file) {
      throw new bad_error('Verification document file is required');
    }
    const result = await authService.alumnifallback({
      ...req.body,
      file: req.file,
    });
    res.status(201).json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
};

const authurl = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const provider = req.params.provider as 'google' | 'linkedin';
    const redirecturl =
      typeof req.query.redirecturl === 'string'
        ? req.query.redirecturl
        : undefined;
    const state = typeof req.query.state === 'string' ? req.query.state : '';
    const result = await authService.authurl({
      provider,
      state,
      redirecturl,
    });
    res.status(200).json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
};

const oauthlogin = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const result = await authService.oauthlogin(req.body);
    res.status(200).json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
};

const oauthlink = async (
  req: achi_wali_request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    if (!req.user) {
      throw new unauth_error('Authentication required');
    }
    const result = await authService.oauthlink(req.user.id, req.body);
    res.status(200).json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
};

const gradotp = async (
  req: achi_wali_request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    if (!req.user) {
      throw new unauth_error('Authentication required');
    }
    const result = await authService.gradotp(req.user.id, req.body);
    res.status(200).json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
};

const graddone = async (
  req: achi_wali_request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    if (!req.user) {
      throw new unauth_error('Authentication required');
    }
    const result = await authService.graddone(req.user.id, req.body);
    res.status(200).json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
};

const adminlogin = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const result = await authService.adminlogin(req.body);
    res.status(200).json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
};

const refresh = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const result = await authService.refresh(req.body);
    res.status(200).json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
};

const logout = async (
  req: achi_wali_request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    if (!req.user) {
      throw new unauth_error('Authentication required');
    }
    await authService.logout(req.user.id, req.body);
    res.status(200).json({ success: true, message: 'Logged out successfully' });
  } catch (error) {
    next(error);
  }
};

const me = async (
  req: achi_wali_request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    if (!req.user) {
      throw new unauth_error('Authentication required');
    }
    const result = await authService.me(req.user.id);
    res.status(200).json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
};

export {
  studetotp,
  studentverifyotp,
  alumnisearch,
  alumniotp,
  alumniverifyotp,
  alumnifallback,
  authurl,
  oauthlogin,
  oauthlink,
  gradotp,
  graddone,
  adminlogin,
  refresh,
  logout,
  me,
};
