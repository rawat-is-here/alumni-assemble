import { Router } from 'express';
import { user_daayitwa } from '@prisma/client';
import auth_ka_middlemanware from '../../middleware/security_wala';
import roleMiddleware from '../../middleware/role';
import validate_middleware from '../../middleware/validate';
import {
  auth_rate_limit,
  otp_rate_limit,
} from '../../middleware/ratelimit';
import { upload_doc_middleware } from '../../middleware/upload';
import {
  adminlogin,
  alumnifallback,
  alumniotp,
  alumnisearch,
  alumniverifyotp,
  authurl,
  graddone,
  gradotp,
  logout,
  me,
  oauthlink,
  oauthlogin,
  refresh,
  studentverifyotp,
  studetotp,
} from './auth.payloadcaller';
import {
  adminLoginSchema,
  alumniFallbackSchema,
  alumniLookupSchema,
  alumniSendOtpSchema,
  alumniVerifyOtpSchema,
  gradCompleteSchema,
  gradSendOtpSchema,
  logoutSchema,
  oauthLinkSchema,
  oauthLoginSchema,
  oauthUrlSchema,
  refreshTokenSchema,
  studentSendOtpSchema,
  studentVerifyOtpSchema,
} from './auth.schema';

const auth_router = Router();

const student_guard = roleMiddleware([user_daayitwa.student]);

const route_raaste = {
  studetotp: '/student/send-otp',
  studentverifyotp: '/student/verify-otp',
  alumnisearch: '/alumni/lookup',
  alumniotp: '/alumni/send-otp',
  alumniverifyotp: '/alumni/verify-otp',
  alumnifallback: '/alumni/fallback-submit',
  authurl: '/oauth/:provider/url',
  oauthlogin: '/oauth/login',
  oauthlink: '/oauth/link',
  gradotp: '/graduation-checkout/send-otp',
  graddone: '/graduation-checkout/complete',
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
  route_raaste.alumnisearch,
  auth_rate_limit,
  validate_middleware(alumniLookupSchema),
  alumnisearch
);

auth_router.post(
  route_raaste.alumniotp,
  otp_rate_limit,
  validate_middleware(alumniSendOtpSchema),
  alumniotp
);

auth_router.post(
  route_raaste.alumniverifyotp,
  auth_rate_limit,
  validate_middleware(alumniVerifyOtpSchema),
  alumniverifyotp
);

auth_router.post(
  route_raaste.alumnifallback,
  auth_rate_limit,
  upload_doc_middleware,
  validate_middleware(alumniFallbackSchema),
  alumnifallback
);

auth_router.get(
  route_raaste.authurl,
  auth_rate_limit,
  validate_middleware(oauthUrlSchema),
  authurl
);

auth_router.post(
  route_raaste.oauthlogin,
  auth_rate_limit,
  validate_middleware(oauthLoginSchema),
  oauthlogin
);

auth_router.post(
  route_raaste.oauthlink,
  auth_ka_middlemanware,
  validate_middleware(oauthLinkSchema),
  oauthlink
);

auth_router.post(
  route_raaste.gradotp,
  auth_ka_middlemanware,
  student_guard,
  otp_rate_limit,
  validate_middleware(gradSendOtpSchema),
  gradotp
);

auth_router.post(
  route_raaste.graddone,
  auth_ka_middlemanware,
  student_guard,
  validate_middleware(gradCompleteSchema),
  graddone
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
