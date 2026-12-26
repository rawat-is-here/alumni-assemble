import { verify } from '@prisma/client';
import { z } from 'zod';
import { validation_schemes } from '../../middleware/validate';
import { report_enum } from '../reports/reports.schema';

const verify_haal_enum = z.nativeEnum(verify);

const importBatchCsvSchema: validation_schemes = {
  body: z
    .object({
      batchImportId: z.string().trim().min(1).max(80).optional(),
    })
    .optional(),
};

const listVerificationsSchema: validation_schemes = {
  query: z.object({
    status: verify_haal_enum.optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(50).default(20),
  }),
};

const reviewVerificationSchema: validation_schemes = {
  params: z.object({
    id: z.string().uuid(),
  }),
  body: z
    .object({
      decision: z.enum([verify.verified, verify.rejected]),
      rejectionReason: z.string().trim().min(3).max(500).optional(),
    })
    .refine(
      (data) => data.decision !== verify.rejected || Boolean(data.rejectionReason),
      {
        message: 'rejectionReason is required when rejecting a submission',
      }
    ),
};

const listReportsSchema: validation_schemes = {
  query: z.object({
    status: report_enum.optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(50).default(20),
  }),
};

const resolveReportSchema: validation_schemes = {
  params: z.object({
    id: z.string().uuid(),
  }),
  body: z.object({
    status: report_enum,
    suspendReportedUser: z.boolean().optional(),
  }),
};

const getReportChatSchema: validation_schemes = {
  params: z.object({
    id: z.string().uuid(),
  }),
};

const suspendUserSchema: validation_schemes = {
  params: z.object({
    id: z.string().uuid(),
  }),
  body: z.object({
    isSuspended: z.boolean(),
    reason: z.string().trim().max(500).optional(),
  }),
};

const setUserBackupEmailSchema: validation_schemes = {
  params: z.object({
    id: z.string().uuid(),
  }),
  body: z.object({
    backupEmail: z.string().trim().email(),
    reason: z.string().trim().max(500).optional(),
  }),
};

export {
  verify_haal_enum,
  importBatchCsvSchema,
  listVerificationsSchema,
  reviewVerificationSchema,
  listReportsSchema,
  resolveReportSchema,
  getReportChatSchema,
  suspendUserSchema,
  setUserBackupEmailSchema,
};
