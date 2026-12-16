import express, { Application, NextFunction, Request, Response } from 'express';
import cors, { CorsOptions } from 'cors';
import helmet from 'helmet';
import env from './config/env';
import errorMiddleware from './middleware/error.middleware';
import { app_ka_error } from './utils/errors';
import publicRoutes from './modules/public/public.routes';
import authRoutes from './modules/auth/auth.routes';
import alumniRoutes from './modules/alumni/alumni.routes';
import requestsRoutes from './modules/requests/requests.routes';
import chatRoutes from './modules/chat/chat.routes';
import reportsRoutes from './modules/reports/reports.routes';
import adminRoutes from './modules/admin/admin.routes';

const rawat_variable: Application = express();

const mai_kisko_dekhu: CorsOptions = {
  origin:
    env.corsorigin === '*'
      ? true
      : env.corsorigin.split(',').map((origin) => origin.trim()),
  credentials: true,
};

const api_prefix = '/api';

const health = (_req: Request, res: Response): void => {
  res.status(200).json({
    status: 'ok',
    uptime: process.uptime(),
    timestamp: new Date().toISOString(),
  });
};

const nothing_found = (
  req: Request,
  _res: Response,
  next: NextFunction
): void => {
  next(new app_ka_error(`Route ${req.method} ${req.originalUrl} not found`, 404));
};

rawat_variable.set('trust proxy', 1);
rawat_variable.use(helmet());
rawat_variable.use(cors(mai_kisko_dekhu));
rawat_variable.use(express.json({ limit: '1mb' }));
rawat_variable.use(express.urlencoded({ extended: true }));

rawat_variable.get('/health', health);

rawat_variable.use(`${api_prefix}/public`, publicRoutes);
rawat_variable.use(`${api_prefix}/auth`, authRoutes);
rawat_variable.use(`${api_prefix}/alumni`, alumniRoutes);
rawat_variable.use(`${api_prefix}/requests`, requestsRoutes);
rawat_variable.use(`${api_prefix}/chat`, chatRoutes);
rawat_variable.use(`${api_prefix}/reports`, reportsRoutes);
rawat_variable.use(`${api_prefix}/admin`, adminRoutes);

rawat_variable.use(nothing_found);
rawat_variable.use(errorMiddleware);

export default rawat_variable;
