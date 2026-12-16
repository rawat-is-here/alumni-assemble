import { NextFunction, Request, Response } from 'express';
import { ZodTypeAny } from 'zod';

export interface validation_schemes {
  body?: ZodTypeAny;
  query?: ZodTypeAny;
  params?: ZodTypeAny;
}

const validate_middleware = (schemas: validation_schemes) => {
  return async (
    req: Request,
    _res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      if (schemas.body) {
        const validation_result = await schemas.body.safeParseAsync(req.body);
        if (!validation_result.success) {
          next(validation_result.error);
          return;
        }
        req.body = validation_result.data;
      }

      if (schemas.query) {
        const validation_result = await schemas.query.safeParseAsync(req.query);
        if (!validation_result.success) {
          next(validation_result.error);
          return;
        }
        Object.defineProperty(req, 'query', {
          value: validation_result.data,
          writable: true,
          configurable: true,
        });
      }

      if (schemas.params) {
        const validation_result = await schemas.params.safeParseAsync(
          req.params
        );
        if (!validation_result.success) {
          next(validation_result.error);
          return;
        }
        Object.defineProperty(req, 'params', {
          value: validation_result.data,
          writable: true,
          configurable: true,
        });
      }

      next();
    } catch (error) {
      next(error);
    }
  };
};

export default validate_middleware;
