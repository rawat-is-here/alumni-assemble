import { NextFunction, Request, Response } from 'express';
import { fetch_dashstats } from './stat_fetcher';

const getstats = async (
  _req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const stats = await fetch_dashstats();
    res.status(200).json({
      success: true,
      data: stats,
    });
  } catch (error) {
    next(error);
  }
};

export { getstats };
