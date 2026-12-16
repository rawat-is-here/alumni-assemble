import { reportkahaal } from '@prisma/client';
import { z } from 'zod';
import { validation_schemes } from '../../middleware/validate';

const report_enum = z.nativeEnum(reportkahaal);

const submitReportSchema: validation_schemes = {
  body: z.object({
    reportedUserId: z.string().uuid(),
    requestId: z.string().uuid().optional(),
    reason: z.string().trim().min(5).max(1000),
  }),
};

const listMyReportsSchema: validation_schemes = {
  query: z.object({
    status: report_enum.optional(),
  }),
};

export { report_enum, submitReportSchema, listMyReportsSchema };
