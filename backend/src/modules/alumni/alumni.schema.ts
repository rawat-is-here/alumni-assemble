import { available_yesorno } from '@prisma/client';
import { z } from 'zod';
import { validation_schemes } from '../../middleware/validate';
import { HELP_TOPICS, topicSchema } from '../../utils/topics';
import { linkedinUrlSchema } from '../../utils/validators';

const validate_zod = z.nativeEnum(available_yesorno);

const listdirSchema: validation_schemes = {
  query: z.object({
    q: z.string().trim().max(100).optional(),
    company: z.string().trim().max(100).optional(),
    role: z.string().trim().max(100).optional(),
    city: z.string().trim().max(80).optional(),
    batch: z.coerce.number().int().min(2000).max(2100).optional(),
    branch: z.string().trim().max(20).optional(),
    helpTag: topicSchema.optional(),
    openToReferrals: z.enum(['true', 'false']).optional(),
    availability: validate_zod.optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(50).default(20),
  }),
};

const getprofileidSchema: validation_schemes = {
  params: z.object({
    id: z.string().uuid(),
  }),
};

const updateprofileSchema: validation_schemes = {
  body: z.object({
    name: z.string().trim().min(2).max(100).optional(),
    company: z.string().trim().min(1).max(100).optional(),
    role: z.string().trim().min(1).max(100).optional(),
    city: z.string().trim().min(1).max(80).optional(),
    higherStudies: z.string().trim().min(1).max(100).nullable().optional(),
    linkedinUrl: linkedinUrlSchema.nullable().optional(),
    helpTags: z.array(topicSchema).max(HELP_TOPICS.length).optional(),
    monthlyCap: z.coerce.number().int().min(1).max(50).optional(),
    availability: validate_zod.optional(),
    openToReferrals: z.boolean().optional(),
  }),
};

const togglereffSchema: validation_schemes = {
  body: z.object({
    openToReferrals: z.boolean(),
    company: z.string().trim().min(1).max(100).optional(),
  }),
};

const updateavailSchema: validation_schemes = {
  body: z.object({
    availability: validate_zod,
    monthlyCap: z.coerce.number().int().min(1).max(50).optional(),
  }),
};

export {
  validate_zod,
  listdirSchema,
  getprofileidSchema,
  updateprofileSchema,
  togglereffSchema,
  updateavailSchema,
};
