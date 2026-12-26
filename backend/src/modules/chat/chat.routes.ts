import { Router } from 'express';
import { user_daayitwa } from '@prisma/client';
import { z } from 'zod';
import auth_ka_middlemanware from '../../middleware/security_wala';
import roleMiddleware from '../../middleware/role';
import validate_middleware from '../../middleware/validate';
import { msg_rate } from '../../middleware/ratelimit';
import { getmess, listconv, sendmess } from './chat.caller';

const chatrouter = Router();

const participant_rakshaa = roleMiddleware([
  user_daayitwa.student,
  user_daayitwa.guzrahuastudent,
]);

const chatraaste = {
  listconv: '/',
  getmess: '/:requestId/messages',
  sendmess: '/:requestId/messages',
};

chatrouter.use(auth_ka_middlemanware);

chatrouter.get(chatraaste.listconv, participant_rakshaa, listconv);

chatrouter.get(
  chatraaste.getmess,
  participant_rakshaa,
  validate_middleware({
    params: z.object({
      requestId: z.string().uuid(),
    }),
    query: z.object({
      limit: z.coerce.number().int().min(1).max(100).default(30),
      before: z.string().datetime().optional(),
    }),
  }),
  getmess
);

chatrouter.post(
  chatraaste.sendmess,
  participant_rakshaa,
  msg_rate,
  validate_middleware({
    params: z.object({
      requestId: z.string().uuid(),
    }),
    body: z.object({
      body: z.string().trim().min(1).max(2000),
    }),
  }),
  sendmess
);

export default chatrouter;
