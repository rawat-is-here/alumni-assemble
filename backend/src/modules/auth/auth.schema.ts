import { z } from 'zod';
import { validation_schemes } from '../../middleware/validate';
import { linkedinUrlSchema } from '../../utils/validators';

const otpschema = z
  .string()
  .trim()
  .regex(/^\d{6}$/, 'OTP must be a 6-digit code');

const passwordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters long')
  .max(128, 'Password must be at most 128 characters long');

const studentSendOtpSchema: validation_schemes = {
  body: z.object({
    email: z.string().trim().email(),
  }),
};

const studentVerifyOtpSchema: validation_schemes = {
  body: z
    .object({
      email: z.string().trim().email(),
      otp: otpschema,
      name: z.string().trim().min(2).max(100),
      password: passwordSchema,
    })
    .strict(),
};

const loginSchema: validation_schemes = {
  body: z.object({
    identifier: z.string().trim().min(2).max(150),
    password: z.string().min(1).max(128),
  }),
};

const forgotPasswordSchema: validation_schemes = {
  body: z.object({
    identifier: z.string().trim().min(2).max(150),
    channel: z.enum(['college', 'backup']).optional(),
  }),
};

const resetPasswordSchema: validation_schemes = {
  body: z.object({
    identifier: z.string().trim().min(2).max(150),
    otp: otpschema,
    newPassword: passwordSchema,
  }),
};

const backupEmailSendOtpSchema: validation_schemes = {
  body: z.object({
    email: z.string().trim().email(),
    currentPassword: z.string().min(1).max(128),
  }),
};

const backupEmailVerifySchema: validation_schemes = {
  body: z.object({
    email: z.string().trim().email(),
    otp: otpschema,
  }),
};

const graduationSubmitSchema: validation_schemes = {
  body: z
    .object({
      linkedinUrl: linkedinUrlSchema.optional(),
    })
    .optional(),
};

const alumniSendOtpSchema: validation_schemes = {
  body: z.object({
    email: z.string().trim().email(),
  }),
};

const alumniRegisterSchema: validation_schemes = {
  body: z.object({
    email: z.string().trim().email(),
    otp: otpschema,
    password: passwordSchema,
    name: z.string().trim().min(2).max(100),
    rollNo: z.string().trim().min(2).max(30),
    batch: z.coerce.number().int().min(2000).max(2100),
    branch: z.string().trim().min(2).max(20),
    linkedinUrl: linkedinUrlSchema.optional(),
  }),
};

const alumniResubmitSchema: validation_schemes = {
  body: z
    .object({
      rollNo: z.string().trim().min(2).max(30).optional(),
      linkedinUrl: linkedinUrlSchema.optional(),
    })
    .optional(),
};

const linkedinUrlQuerySchema: validation_schemes = {
  query: z
    .object({
      redirecturl: z.string().trim().url().optional(),
    })
    .optional(),
};

const oauthLinkSchema: validation_schemes = {
  body: z.object({
    code: z.string().trim().min(1),
    state: z.string().trim().min(16),
    redirecturl: z.string().trim().url().optional(),
    linkedinUrl: linkedinUrlSchema.optional(),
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
  body: z
    .object({
      jti: z.string().trim().min(1).optional(),
    })
    .optional(),
};

export {
  otpschema,
  passwordSchema,
  studentSendOtpSchema,
  studentVerifyOtpSchema,
  loginSchema,
  forgotPasswordSchema,
  resetPasswordSchema,
  backupEmailSendOtpSchema,
  backupEmailVerifySchema,
  graduationSubmitSchema,
  alumniSendOtpSchema,
  alumniRegisterSchema,
  alumniResubmitSchema,
  linkedinUrlQuerySchema,
  oauthLinkSchema,
  adminLoginSchema,
  refreshTokenSchema,
  logoutSchema,
};
