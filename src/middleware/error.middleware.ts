import { NextFunction, Request, Response } from 'express';
import { Prisma } from '@prisma/client';
import { MulterError } from 'multer';
import { ZodError } from 'zod';
import env from '../config/env';
import { app_ka_error as app_error_class } from '../utils/errors';

const midd_ka_error = (
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction
): void => {
  let statuscode = 500;
  let message = 'Internal server error';
  let details: unknown;

  if (err instanceof app_error_class) {
    const app_ka_error = err;
    statuscode = app_ka_error.statusCode;
    message = app_ka_error.message;
    details = app_ka_error.details;
  } else if (err instanceof ZodError) {
    const zod_ka_error = err;
    statuscode = 400;
    message = 'Validation failed';
    details = zod_ka_error.flatten().fieldErrors;
  } else if (err instanceof MulterError) {
    const multer_ka_error = err;
    statuscode = 400;
    message = multer_ka_error.message;
  } else if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === 'P2002') {
      statuscode = 409;
      message = 'Duplicate record already exists';
    } else if (err.code === 'P2025') {
      statuscode = 404;
      message = 'Record not found';
    } else {
      statuscode = 400;
      message = 'Database request error';
    }
  } else if (
    err instanceof Error &&
    (err.name === 'JsonWebTokenError' || err.name === 'TokenExpiredError')
  ) {
    statuscode = 401;
    message = 'Invalid or expired token';
  } else if (err instanceof Error) {
    console.error('Unhandled error:', err);
    if (env.nodeenv !== 'production') {
      message = err.message;
    }
  } else {
    console.error('Unknown error:', err);
  }

  res.status(statuscode).json({
    success: false,
    message,
    ...(details !== undefined ? { details } : {}),
  });
};

export default midd_ka_error;
