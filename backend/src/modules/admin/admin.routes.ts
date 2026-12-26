import { Router } from 'express';
import { user_daayitwa } from '@prisma/client';
import auth_ka_middlemanware from '../../middleware/security_wala';
import roleMiddleware from '../../middleware/role';
import validate_middleware from '../../middleware/validate';
import { upload_csv_middleware } from '../../middleware/upload';
import {
  getReportChat,
  importBatchCsv,
  listReports,
  listVerifications,
  resolveReport,
  reviewVerification,
  setUserBackupEmail,
  suspendUser,
} from './admin.caller';
import {
  getReportChatSchema,
  importBatchCsvSchema,
  listReportsSchema,
  listVerificationsSchema,
  resolveReportSchema,
  reviewVerificationSchema,
  setUserBackupEmailSchema,
  suspendUserSchema,
} from './admin.schema';

const admin_router = Router();

const adminguard = roleMiddleware([user_daayitwa.admin]);

const admitraaste = {
  importBatchCsv: '/csv-import',
  listVerifications: '/verifications',
  reviewVerification: '/verifications/:id/review',
  listReports: '/reports',
  getReportChat: '/reports/:id/chat',
  resolveReport: '/reports/:id/resolve',
  suspendUser: '/users/:id/suspend',
  setUserBackupEmail: '/users/:id/backup-email',
};

admin_router.use(auth_ka_middlemanware, adminguard);

admin_router.post(
  admitraaste.importBatchCsv,
  upload_csv_middleware,
  validate_middleware(importBatchCsvSchema),
  importBatchCsv
);

admin_router.get(
  admitraaste.listVerifications,
  validate_middleware(listVerificationsSchema),
  listVerifications
);

admin_router.patch(
  admitraaste.reviewVerification,
  validate_middleware(reviewVerificationSchema),
  reviewVerification
);

admin_router.get(
  admitraaste.listReports,
  validate_middleware(listReportsSchema),
  listReports
);

admin_router.get(
  admitraaste.getReportChat,
  validate_middleware(getReportChatSchema),
  getReportChat
);

admin_router.patch(
  admitraaste.resolveReport,
  validate_middleware(resolveReportSchema),
  resolveReport
);

admin_router.patch(
  admitraaste.suspendUser,
  validate_middleware(suspendUserSchema),
  suspendUser
);

admin_router.patch(
  admitraaste.setUserBackupEmail,
  validate_middleware(setUserBackupEmailSchema),
  setUserBackupEmail
);

export default admin_router;
