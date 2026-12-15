import { NextFunction, Response } from 'express';
import { achi_wali_request } from '../../middleware/security_wala';
import { unauth_error } from '../../utils/errors';
import * as requestsService from './requests.khalnaayak';

const precheck = async (
  req: achi_wali_request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    if (!req.user) {
      throw new unauth_error('Authentication required');
    }
    const result = await requestsService.precheck(req.body);
    res.status(200).json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
};

const createreq = async (
  req: achi_wali_request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    if (!req.user) {
      throw new unauth_error('Authentication required');
    }
    const result = await requestsService.createreq(req.user.id, req.body);
    res.status(201).json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
};

const listsent = async (
  req: achi_wali_request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    if (!req.user) {
      throw new unauth_error('Authentication required');
    }
    const result = await requestsService.listsent(req.user.id, req.query);
    res.status(200).json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
};

const listrec = async (
  req: achi_wali_request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    if (!req.user) {
      throw new unauth_error('Authentication required');
    }
    const result = await requestsService.listrec(req.user.id, req.query);
    res.status(200).json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
};

const accept = async (
  req: achi_wali_request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    if (!req.user) {
      throw new unauth_error('Authentication required');
    }
    const result = await requestsService.accept(
      req.user.id,
      String(req.params.id)
    );
    res.status(200).json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
};

const decline = async (
  req: achi_wali_request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    if (!req.user) {
      throw new unauth_error('Authentication required');
    }
    const result = await requestsService.decline(
      req.user.id,
      String(req.params.id)
    );
    res.status(200).json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
};

export { precheck, createreq, listsent, listrec, accept, decline };
