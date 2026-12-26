import { Router } from 'express';
import { user_daayitwa } from '@prisma/client';
import auth_ka_middlemanware from '../../middleware/security_wala';
import roleMiddleware from '../../middleware/role';
import validate_middleware from '../../middleware/validate';
import { ai_precheck_rate, req_rate } from '../../middleware/ratelimit';
import {
  accept,
  createreq,
  decline,
  listrec,
  listsent,
  precheck,
} from './requests.caller';
import {
  acceptSchema,
  createreqSchema,
  declineSchema,
  listrecSchema,
  listsentSchema,
  precheckSchema,
} from './requests.schema';

const req_router = Router();

const student_guard = roleMiddleware([user_daayitwa.student]);

const almni_guard = roleMiddleware([user_daayitwa.guzrahuastudent]);

const request_raaste = {
  precheck: '/precheck',
  createreq: '/',
  listsent: '/sent',
  listrec: '/received',
  accept: '/:id/accept',
  decline: '/:id/decline',
};

req_router.use(auth_ka_middlemanware);

req_router.post(
  request_raaste.precheck,
  student_guard,
  ai_precheck_rate,
  validate_middleware(precheckSchema),
  precheck
);

req_router.post(
  request_raaste.createreq,
  student_guard,
  req_rate,
  validate_middleware(createreqSchema),
  createreq
);

req_router.get(
  request_raaste.listsent,
  student_guard,
  validate_middleware(listsentSchema),
  listsent
);

req_router.get(
  request_raaste.listrec,
  almni_guard,
  validate_middleware(listrecSchema),
  listrec
);

req_router.patch(
  request_raaste.accept,
  almni_guard,
  validate_middleware(acceptSchema),
  accept
);

req_router.patch(
  request_raaste.decline,
  almni_guard,
  validate_middleware(declineSchema),
  decline
);

export default req_router;
