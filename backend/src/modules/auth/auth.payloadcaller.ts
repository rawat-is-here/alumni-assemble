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
    res.status(201).json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
};

const login = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const result = await authService.login(req.body, req.ip || 'unknown');
    res.status(200).json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
};

const forgotPassword = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const result = await authService.forgotPassword(req.body);
    res.status(200).json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
};

const resetPassword = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const result = await authService.resetPassword(req.body);
    res.status(200).json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
};

const backupEmailSendOtp = async (
  req: achi_wali_request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    if (!req.user) {
      throw new unauth_error('Authentication required');
    }
    const result = await authService.backupEmailSendOtp(
      req.user.id,
      req.body,
      req.ip || 'unknown'
    );
    res.status(200).json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
};

const backupEmailVerify = async (
  req: achi_wali_request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    if (!req.user) {
      throw new unauth_error('Authentication required');
    }
    const result = await authService.backupEmailVerify(req.user.id, req.body);
    res.status(200).json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
};

const linkedinAuthUrl = async (
  req: achi_wali_request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    if (!req.user) {
      throw new unauth_error('Authentication required');
    }
    const redirecturl =
      typeof req.query.redirecturl === 'string'
        ? req.query.redirecturl
        : undefined;
    const result = await authService.linkedinAuthUrl(req.user.id, {
      redirecturl,
    });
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

const submitGraduation = async (
  req: achi_wali_request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    if (!req.user) {
      throw new unauth_error('Authentication required');
    }
    if (!req.file) {
      throw new bad_error('Degree document file is required');
    }
    const result = await authService.submitGraduation(req.user.id, {
      linkedinUrl: req.body?.linkedinUrl,
      file: req.file,
    });
    res.status(201).json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
};

const alumniSendOtp = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const result = await authService.alumniSendOtp(req.body);
    res.status(200).json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
};

const alumniRegister = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    if (!req.file) {
      throw new bad_error('Degree or old ID document file is required');
    }
    const result = await authService.alumniRegister({
      ...req.body,
      file: req.file,
    });
    res.status(201).json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
};

const alumniResubmit = async (
  req: achi_wali_request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    if (!req.user) {
      throw new unauth_error('Authentication required');
    }
    if (!req.file) {
      throw new bad_error('Degree or old ID document file is required');
    }
    const result = await authService.alumniResubmit(req.user.id, {
      rollNo: req.body?.rollNo,
      linkedinUrl: req.body?.linkedinUrl,
      file: req.file,
    });
    res.status(201).json({ success: true, data: result });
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
  login,
  forgotPassword,
  resetPassword,
  backupEmailSendOtp,
  backupEmailVerify,
  linkedinAuthUrl,
  oauthlink,
  submitGraduation,
  alumniSendOtp,
  alumniRegister,
  alumniResubmit,
  adminlogin,
  refresh,
  logout,
  me,
};
