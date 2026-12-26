import { NextFunction, Response } from 'express';
import { achi_wali_request } from '../../middleware/security_wala';
import { unauth_error } from '../../utils/errors';
import * as reportsService from './reports.khalnaayak';

const submitReport = async (
  req: achi_wali_request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    if (!req.user) {
      throw new unauth_error('Authentication required');
    }
    const result = await reportsService.submitReport(
      req.user.id,
      req.user.role,
      req.body
    );
    res.status(201).json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
};

const listMyReports = async (
  req: achi_wali_request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    if (!req.user) {
      throw new unauth_error('Authentication required');
    }
    const result = await reportsService.listMyReports(req.user.id, req.query);
    res.status(200).json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
};

const listMyBlocks = async (
  req: achi_wali_request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    if (!req.user) {
      throw new unauth_error('Authentication required');
    }
    const result = await reportsService.listMyBlocks(req.user.id);
    res.status(200).json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
};

const unblockUser = async (
  req: achi_wali_request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    if (!req.user) {
      throw new unauth_error('Authentication required');
    }
    const result = await reportsService.unblockUser(
      req.user.id,
      String(req.params.blockedUserId)
    );
    res.status(200).json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
};

export { submitReport, listMyReports, listMyBlocks, unblockUser };
