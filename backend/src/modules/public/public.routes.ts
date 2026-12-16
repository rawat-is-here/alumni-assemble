import { Router } from 'express';
import { getstats } from './stat_caller';

const router = Router();

const dashpath = '/dashboard';

router.get(dashpath, getstats);

export default router;
