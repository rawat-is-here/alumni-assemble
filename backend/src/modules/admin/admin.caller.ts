import { NextFunction, Response } from 'express';
import { achi_wali_request } from '../../middleware/security_wala';
import { bad_error, unauth_error } from '../../utils/errors';
import * as adminService from './admin.khalnaayak';

const importBatchCsv = async (
  req: achi_wali_request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    if (!req.user) {
      throw new unauth_error('Authentication required');
    }
    if (!req.file) {
      throw new bad_error('CSV file is required');
    }
    const result = await adminService.importBatchCsv(
      req.user.id,
      req.file,
      req.body?.batchImportId
    );
    res.status(200).json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
};

const listVerifications = async (
  req: achi_wali_request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const result = await adminService.listVerifications(req.query);
    res.status(200).json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
};

const reviewVerification = async (
  req: achi_wali_request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    if (!req.user) {
      throw new unauth_error('Authentication required');
    }
    const result = await adminService.reviewVerification(
      req.user.id,
      String(req.params.id),
      req.body
    );
    res.status(200).json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
};

const listReports = async (
  req: achi_wali_request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const result = await adminService.listReports(req.query);
    res.status(200).json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
};

const getReportChat = async (
  req: achi_wali_request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    if (!req.user) {
      throw new unauth_error('Authentication required');
    }
    const result = await adminService.getReportChat(
      req.user.id,
      String(req.params.id)
    );
    res.status(200).json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
};

const resolveReport = async (
  req: achi_wali_request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    if (!req.user) {
      throw new unauth_error('Authentication required');
    }
    const result = await adminService.resolveReport(
      req.user.id,
      String(req.params.id),
      req.body
    );
    res.status(200).json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
};

const suspendUser = async (
  req: achi_wali_request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    if (!req.user) {
      throw new unauth_error('Authentication required');
    }
    const result = await adminService.suspendUser(
      req.user.id,
      String(req.params.id),
      req.body
    );
    res.status(200).json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
};

const setUserBackupEmail = async (
  req: achi_wali_request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    if (!req.user) {
      throw new unauth_error('Authentication required');
    }
    const result = await adminService.setUserBackupEmail(
      req.user.id,
      String(req.params.id),
      req.body
    );
    res.status(200).json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
};

export {
  importBatchCsv,
  listVerifications,
  reviewVerification,
  listReports,
  getReportChat,
  resolveReport,
  suspendUser,
  setUserBackupEmail,
};
