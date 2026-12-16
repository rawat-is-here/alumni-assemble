import cron from 'node-cron';
import prisma from '../config/db';

const resetcron = '0 0 1 * *';

const resetmonthly = async (): Promise<number> => {
  const alum_profile = await prisma.alumni_profile.updateMany({
    where: {
      monthlyAcceptedCount: { gt: 0 },
    },
    data: {
      monthlyAcceptedCount: 0,
    },
  });

  const monthlycount = alum_profile.count;
  return monthlycount;
};

const startmonthly = (): void => {
  cron.schedule(resetcron, () => {
    void resetmonthly().catch((error) => {
      console.error('Monthly cap reset failed:', error);
    });
  });
};

export { resetcron, resetmonthly, startmonthly };
