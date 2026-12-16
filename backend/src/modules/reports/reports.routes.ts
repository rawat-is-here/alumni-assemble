import { Router } from 'express';
import { user_daayitwa } from '@prisma/client';
import auth_ka_middlemanware from '../../middleware/security_wala';
import roleMiddleware from '../../middleware/role';
import validate_middleware from '../../middleware/validate';
import { listMyReports, submitReport } from './reports.caller';
import { listMyReportsSchema, submitReportSchema } from './reports.schema';

const reportrouter = Router();

const alumniguardreport = roleMiddleware([user_daayitwa.guzrahuastudent]);

const reportraaste = {
  submitReport: '/',
  listMyReports: '/mine',
};

reportrouter.use(auth_ka_middlemanware);

reportrouter.post(
  reportraaste.submitReport,
  alumniguardreport,
  validate_middleware(submitReportSchema),
  submitReport
);

reportrouter.get(
  reportraaste.listMyReports,
  alumniguardreport,
  validate_middleware(listMyReportsSchema),
  listMyReports
);

export default reportrouter;
