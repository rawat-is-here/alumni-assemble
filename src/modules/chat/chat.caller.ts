import { NextFunction, Response } from 'express';
import { achi_wali_request } from '../../middleware/security_wala';
import { unauth_error } from '../../utils/errors';
import * as chatService from './chat.khalnaayak';

const listconv = async (
  req: achi_wali_request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    if (!req.user) {
      throw new unauth_error('Authentication required');
    }
    const result = await chatService.listconv(req.user.id);
    res.status(200).json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
};

const getmess = async (
  req: achi_wali_request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    if (!req.user) {
      throw new unauth_error('Authentication required');
    }
    const result = await chatService.getmess(
      req.user.id,
      String(req.params.requestId),
      req.query
    );
    res.status(200).json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
};

const sendmess = async (
  req: achi_wali_request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    if (!req.user) {
      throw new unauth_error('Authentication required');
    }
    const result = await chatService.sendmess(
      req.user.id,
      String(req.params.requestId),
      req.body.body
    );
    res.status(201).json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
};

export { listconv, getmess, sendmess };
