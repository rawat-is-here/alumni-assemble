import { Router } from 'express';
import { user_daayitwa } from '@prisma/client';
import auth_ka_middlemanware from '../../middleware/security_wala';
import roleMiddleware from '../../middleware/role';
import validate_middleware from '../../middleware/validate';
import { auth_rate_limit, otp_rate_limit } from '../../middleware/ratelimit';
import { upload_doc_middleware } from '../../middleware/upload';
import {
  adminlogin,
  alumniRegister,
  alumniResubmit,
  alumniSendOtp,
  backupEmailSendOtp,
  backupEmailVerify,
  forgotPassword,
  linkedinAuthUrl,
  login,
  logout,
  me,
  oauthlink,
  refresh,
  resetPassword,
  studentverifyotp,
  studetotp,
  submitGraduation,
} from './auth.payloadcaller';
import {
  adminLoginSchema,
  alumniRegisterSchema,
  alumniResubmitSchema,
  alumniSendOtpSchema,
  backupEmailSendOtpSchema,
  backupEmailVerifySchema,
  forgotPasswordSchema,
  graduationSubmitSchema,
  linkedinUrlQuerySchema,
  loginSchema,
  logoutSchema,
  oauthLinkSchema,
  refreshTokenSchema,
  resetPasswordSchema,
  studentSendOtpSchema,
  studentVerifyOtpSchema,
} from './auth.schema';

const auth_router = Router();

const student_guard = roleMiddleware([user_daayitwa.student]);
const alumni_applicant_guard = roleMiddleware(
  [user_daayitwa.guzrahuastudent],
  false
);
const non_admin_guard = roleMiddleware(
  [user_daayitwa.student, user_daayitwa.guzrahuastudent],
  false
);

const route_raaste = {
  studetotp: '/student/send-otp',
  studentverifyotp: '/student/verify-otp',
  login: '/login',
  forgotPassword: '/forgot-password',
  resetPassword: '/reset-password',
  backupEmailSendOtp: '/backup-email/send-otp',
  backupEmailVerify: '/backup-email/verify',
  linkedinAuthUrl: '/oauth/linkedin/url',
  oauthlink: '/oauth/link',
  submitGraduation: '/student/graduation-submit',
  alumniSendOtp: '/alumni/send-otp',
  alumniRegister: '/alumni/register',
  alumniResubmit: '/alumni/resubmit',
  adminlogin: '/admin/login',
  refresh: '/refresh',
  logout: '/logout',
  me: '/me',
};

auth_router.post(
  route_raaste.studetotp,
  otp_rate_limit,
  validate_middleware(studentSendOtpSchema),
  studetotp
);

auth_router.post(
  route_raaste.studentverifyotp,
  auth_rate_limit,
  validate_middleware(studentVerifyOtpSchema),
  studentverifyotp
);

auth_router.post(
  route_raaste.login,
  auth_rate_limit,
  validate_middleware(loginSchema),
  login
);

auth_router.post(
  route_raaste.forgotPassword,
  otp_rate_limit,
  validate_middleware(forgotPasswordSchema),
  forgotPassword
);

auth_router.post(
  route_raaste.resetPassword,
  auth_rate_limit,
  validate_middleware(resetPasswordSchema),
  resetPassword
);

auth_router.post(
  route_raaste.backupEmailSendOtp,
  auth_ka_middlemanware,
  non_admin_guard,
  otp_rate_limit,
  validate_middleware(backupEmailSendOtpSchema),
  backupEmailSendOtp
);

auth_router.post(
  route_raaste.backupEmailVerify,
  auth_ka_middlemanware,
  non_admin_guard,
  auth_rate_limit,
  validate_middleware(backupEmailVerifySchema),
  backupEmailVerify
);

auth_router.get(
  route_raaste.linkedinAuthUrl,
  auth_ka_middlemanware,
  auth_rate_limit,
  validate_middleware(linkedinUrlQuerySchema),
  linkedinAuthUrl
);

auth_router.post(
  route_raaste.oauthlink,
  auth_ka_middlemanware,
  auth_rate_limit,
  validate_middleware(oauthLinkSchema),
  oauthlink
);

auth_router.post(
  route_raaste.submitGraduation,
  auth_ka_middlemanware,
  student_guard,
  upload_doc_middleware,
  validate_middleware(graduationSubmitSchema),
  submitGraduation
);

auth_router.post(
  route_raaste.alumniSendOtp,
  otp_rate_limit,
  validate_middleware(alumniSendOtpSchema),
  alumniSendOtp
);

auth_router.post(
  route_raaste.alumniRegister,
  auth_rate_limit,
  upload_doc_middleware,
  validate_middleware(alumniRegisterSchema),
  alumniRegister
);

auth_router.post(
  route_raaste.alumniResubmit,
  auth_ka_middlemanware,
  alumni_applicant_guard,
  upload_doc_middleware,
  validate_middleware(alumniResubmitSchema),
  alumniResubmit
);

auth_router.post(
  route_raaste.adminlogin,
  auth_rate_limit,
  validate_middleware(adminLoginSchema),
  adminlogin
);

auth_router.post(
  route_raaste.refresh,
  auth_rate_limit,
  validate_middleware(refreshTokenSchema),
  refresh
);

auth_router.post(
  route_raaste.logout,
  auth_ka_middlemanware,
  validate_middleware(logoutSchema),
  logout
);

auth_router.get(route_raaste.me, auth_ka_middlemanware, me);

export default auth_router;
