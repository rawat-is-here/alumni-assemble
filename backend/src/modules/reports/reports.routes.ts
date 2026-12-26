import { Router } from 'express';
import { user_daayitwa } from '@prisma/client';
import auth_ka_middlemanware from '../../middleware/security_wala';
import roleMiddleware from '../../middleware/role';
import validate_middleware from '../../middleware/validate';
import {
  listMyBlocks,
  listMyReports,
  submitReport,
  unblockUser,
} from './reports.caller';
import {
  listMyReportsSchema,
  submitReportSchema,
  unblockUserSchema,
} from './reports.schema';

const reportrouter = Router();

const reportUserGuard = roleMiddleware([
  user_daayitwa.student,
  user_daayitwa.guzrahuastudent,
]);

const reportraaste = {
  submitReport: '/',
  listMyReports: '/mine',
  listMyBlocks: '/blocks',
  unblockUser: '/blocks/:blockedUserId',
};

reportrouter.use(auth_ka_middlemanware);

reportrouter.post(
  reportraaste.submitReport,
  reportUserGuard,
  validate_middleware(submitReportSchema),
  submitReport
);

reportrouter.get(
  reportraaste.listMyReports,
  reportUserGuard,
  validate_middleware(listMyReportsSchema),
  listMyReports
);

reportrouter.get(
  reportraaste.listMyBlocks,
  reportUserGuard,
  listMyBlocks
);

reportrouter.delete(
  reportraaste.unblockUser,
  reportUserGuard,
  validate_middleware(unblockUserSchema),
  unblockUser
);

export default reportrouter;
