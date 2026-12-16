import { NextFunction, Response } from 'express';
import { achi_wali_request } from '../../middleware/security_wala';
import { unauth_error } from '../../utils/errors';
import * as alumniService from './alumni.khalnaayak';

const listdir = async (
  req: achi_wali_request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const result = await alumniService.listdir(req.query);
    res.status(200).json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
};

const getprofileid = async (
  req: achi_wali_request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const result = await alumniService.getprofileid(String(req.params.id));
    res.status(200).json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
};

const updateprofile = async (
  req: achi_wali_request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    if (!req.user) {
      throw new unauth_error('Authentication required');
    }
    const result = await alumniService.updateprofile(req.user.id, req.body);
    res.status(200).json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
};

const togglereff = async (
  req: achi_wali_request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    if (!req.user) {
      throw new unauth_error('Authentication required');
    }
    const result = await alumniService.togglereff(req.user.id, req.body);
    res.status(200).json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
};

const updateavail = async (
  req: achi_wali_request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    if (!req.user) {
      throw new unauth_error('Authentication required');
    }
    const result = await alumniService.updateavail(req.user.id, req.body);
    res.status(200).json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
};

export { listdir, getprofileid, updateprofile, togglereff, updateavail };
