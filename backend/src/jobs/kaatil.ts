import cron from 'node-cron';
import { requeststatus } from '@prisma/client';
import prisma from '../config/db';
import redis from '../config/redis_ke_listeners';
import { coolkey, coolsec } from '../modules/requests/requests.khalnaayak';

const cron_expiry = '0 * * * *';

const run_sweep = async (): Promise<number> => {
  const now = new Date();

  const expiredRequests = await prisma.request.findMany({
    where: {
      status: requeststatus.pending,
      expiresAt: { lte: now },
    },
    select: {
      id: true,
      fromStudentId: true,
      toAlumnusId: true,
    },
  });

  if (expiredRequests.length === 0) {
    return 0;
  }

  await prisma.$transaction(async (tx) => {
    await tx.request.updateMany({
      where: {
        id: { in: expiredRequests.map((r) => r.id) },
        status: requeststatus.pending,
      },
      data: {
        status: requeststatus.expired,
        respondedAt: now,
      },
    });

    await tx.activity.createMany({
      data: expiredRequests.map((r) => ({
        userId: r.toAlumnusId,
        eventType: 'request_expired',
        metadataJson: {
          requestId: r.id,
          fromStudentId: r.fromStudentId,
        },
      })),
    });
  });

  await Promise.all(
    expiredRequests.map((r) =>
      redis.set(coolkey(r.fromStudentId, r.toAlumnusId), '1', 'EX', coolsec)
    )
  );

  return expiredRequests.length;
};

const start_exp = (): void => {
  cron.schedule(cron_expiry, () => {
    void run_sweep().catch((error) => {
      console.error('Request expiry sweep failed:', error);
    });
  });
};

export { cron_expiry, run_sweep, start_exp };
