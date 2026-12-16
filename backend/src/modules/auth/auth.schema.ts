import { z } from 'zod';
import { validation_schemes } from '../../middleware/validate';

const otpschema = z
  .string()
  .trim()
  .regex(/^\d{6}$/, 'OTP must be a 6-digit code');

const prov_schema = z.enum(['google', 'linkedin']);

const studentSendOtpSchema: validation_schemes = {
  body: z.object({
    email: z.string().trim().email(),
  }),
};

const studentVerifyOtpSchema: validation_schemes = {
  body: z.object({
    email: z.string().trim().email(),
    otp: otpschema,
    name: z.string().trim().min(2).max(100).optional(),
  }),
};

const alumniLookupSchema: validation_schemes = {
  body: z
    .object({
      collegeEmail: z.string().trim().email().optional(),
      rollNo: z.string().trim().min(2).max(30).optional(),
      name: z.string().trim().min(2).max(100).optional(),
      batch: z.coerce.number().int().min(2000).max(2100).optional(),
    })
    .refine(
      (data) => Boolean(data.collegeEmail || data.rollNo || (data.name && data.batch)),
      {
        message: 'Provide collegeEmail, rollNo, or both name and batch',
      }
    ),
};

const alumniSendOtpSchema: validation_schemes = {
  body: z.object({
    recordId: z.string().uuid(),
    channel: z.enum(['email', 'phone']),
  }),
};

const alumniVerifyOtpSchema: validation_schemes = {
  body: z.object({
    recordId: z.string().uuid(),
    channel: z.enum(['email', 'phone']),
    otp: otpschema,
  }),
};

const alumniFallbackSchema: validation_schemes = {
  body: z.object({
    linkedinCode: z.string().trim().min(1),
    redirecturl: z.string().trim().url().optional(),
    rollNo: z.string().trim().min(2).max(30).optional(),
    name: z.string().trim().min(2).max(100).optional(),
    batch: z.coerce.number().int().min(2000).max(2100).optional(),
    branch: z.string().trim().min(2).max(20).optional(),
    personalEmail: z.string().trim().email().optional(),
    linkedinUrl: z.string().trim().url().optional(),
  }),
};

const oauthUrlSchema: validation_schemes = {
  params: z.object({
    provider: prov_schema,
  }),
  query: z.object({
    state: z.string().trim().optional(),
    redirecturl: z.string().trim().url().optional(),
  }),
};

const oauthLoginSchema: validation_schemes = {
  body: z.object({
    provider: prov_schema,
    code: z.string().trim().min(1),
    redirecturl: z.string().trim().url().optional(),
  }),
};

const oauthLinkSchema: validation_schemes = {
  body: z.object({
    provider: prov_schema,
    code: z.string().trim().min(1),
    redirecturl: z.string().trim().url().optional(),
    linkedinUrl: z.string().trim().url().optional(),
  }),
};

const gradSendOtpSchema: validation_schemes = {
  body: z.object({
    personalEmail: z.string().trim().email(),
    phone: z.string().trim().min(7).max(20),
  }),
};

const gradCompleteSchema: validation_schemes = {
  body: z.object({
    personalEmail: z.string().trim().email(),
    emailOtp: otpschema,
    phone: z.string().trim().min(7).max(20),
    phoneOtp: otpschema,
    name: z.string().trim().min(2).max(100).optional(),
    company: z.string().trim().min(1).max(100).optional(),
    role: z.string().trim().min(1).max(100).optional(),
    city: z.string().trim().min(1).max(80).optional(),
    higherStudies: z.string().trim().min(1).max(100).optional(),
    linkedinUrl: z.string().trim().url().optional(),
  }),
};

const adminLoginSchema: validation_schemes = {
  body: z.object({
    email: z.string().trim().email(),
    otp: otpschema.optional(),
  }),
};

const refreshTokenSchema: validation_schemes = {
  body: z.object({
    refreshToken: z.string().trim().min(1),
  }),
};

const logoutSchema: validation_schemes = {
  body: z.object({
    jti: z.string().trim().min(1).optional(),
  }),
};

export {
  otpschema,
  prov_schema,
  studentSendOtpSchema,
  studentVerifyOtpSchema,
  alumniLookupSchema,
  alumniSendOtpSchema,
  alumniVerifyOtpSchema,
  alumniFallbackSchema,
  oauthUrlSchema,
  oauthLoginSchema,
  oauthLinkSchema,
  gradSendOtpSchema,
  gradCompleteSchema,
  adminLoginSchema,
  refreshTokenSchema,
  logoutSchema,
};
