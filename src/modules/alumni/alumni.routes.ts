import { Router } from 'express';
import { user_daayitwa } from '@prisma/client';
import auth_ka_middlemanware from '../../middleware/security_wala';
import roleMiddleware, { verifiedOnly } from '../../middleware/role';
import validate_middleware from '../../middleware/validate';
import {
  getprofileid,
  listdir,
  togglereff,
  updateavail,
  updateprofile,
} from './alumni.caller';
import {
  getprofileidSchema,
  listdirSchema,
  togglereffSchema,
  updateavailSchema,
  updateprofileSchema,
} from './alumni.schema';

const alumnirouter = Router();

const alumniuard = roleMiddleware([user_daayitwa.guzrahuastudent]);

const alumnirouteraaste = {
  listdir: '/',
  updateprofile: '/me/profile',
  togglereff: '/me/referrals-toggle',
  updateavail: '/me/availability',
  getprofileid: '/:id',
};

alumnirouter.use(auth_ka_middlemanware);

alumnirouter.get(
  alumnirouteraaste.listdir,
  verifiedOnly,
  validate_middleware(listdirSchema),
  listdir
);

alumnirouter.patch(
  alumnirouteraaste.updateprofile,
  alumniuard,
  validate_middleware(updateprofileSchema),
  updateprofile
);

alumnirouter.patch(
  alumnirouteraaste.togglereff,
  alumniuard,
  validate_middleware(togglereffSchema),
  togglereff
);

alumnirouter.patch(
  alumnirouteraaste.updateavail,
  alumniuard,
  validate_middleware(updateavailSchema),
  updateavail
);

alumnirouter.get(
  alumnirouteraaste.getprofileid,
  verifiedOnly,
  validate_middleware(getprofileidSchema),
  getprofileid
);

export default alumnirouter;
