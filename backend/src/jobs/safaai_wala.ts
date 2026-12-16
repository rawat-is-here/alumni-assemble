import cron from 'node-cron';
import { verify } from '@prisma/client';
import prisma from '../config/db';
import { deletedoc } from '../services/storage.service';

const cleancron = '0 3 * * *';

const docdays = 30;

const runclean = async (): Promise<number> => {
  const review_at = new Date(Date.now() - docdays * 24 * 60 * 60 * 1000);

  const expiredDocs = await prisma.submission_onboard.findMany({
    where: {
      status: {
        in: [verify.verified, verify.rejected],
      },
      reviewedAt: { lte: review_at },
      dockey: { not: 'purged' },
    },
    select: {
      id: true,
      dockey: true,
    },
  });

  let purgedCount = 0;

  for (const doc of expiredDocs) {
    try {
      await deletedoc(doc.dockey);
      await prisma.submission_onboard.update({
        where: { id: doc.id },
        data: { dockey: 'purged' },
      });
      purgedCount += 1;
    } catch (error) {
      console.error(`Failed to purge doc ${doc.id}:`, error);
    }
  }

  return purgedCount;
};

const start_clean = (): void => {
  cron.schedule(cleancron, () => {
    void runclean().catch((error) => {
      console.error('Document cleanup job failed:', error);
    });
  });
};

export { cleancron, docdays, runclean, start_clean };
