import { requeststatus } from '@prisma/client';
import { z } from 'zod';
import { validation_schemes } from '../../middleware/validate';
import { topicSchema } from '../../utils/topics';

const reqtypeblue = topicSchema;

const reqstatusblue = z.nativeEnum(requeststatus);

const precheckSchema: validation_schemes = {
  body: z.object({
    toAlumnusId: z.string().uuid().optional(),
    type: reqtypeblue,
    note: z.string().trim().min(5).max(300),
    tar_comp: z.string().trim().max(100).optional(),
    tar_role: z.string().trim().max(100).optional(),
  }),
};

const createreqSchema: validation_schemes = {
  body: z.object({
    toAlumnusId: z.string().uuid(),
    type: reqtypeblue,
    note: z.string().trim().min(20).max(300),
    tar_comp: z.string().trim().max(100).optional(),
    tar_role: z.string().trim().max(100).optional(),
    resumeUrl: z.string().trim().url().optional(),
  }),
};

const listsentSchema: validation_schemes = {
  query: z.object({
    status: reqstatusblue.optional(),
  }),
};

const listrecSchema: validation_schemes = {
  query: z.object({
    status: reqstatusblue.optional(),
  }),
};

const acceptSchema: validation_schemes = {
  params: z.object({
    id: z.string().uuid(),
  }),
};

const declineSchema: validation_schemes = {
  params: z.object({
    id: z.string().uuid(),
  }),
};

export {
  reqtypeblue,
  reqstatusblue,
  precheckSchema,
  createreqSchema,
  listsentSchema,
  listrecSchema,
  acceptSchema,
  declineSchema,
};
